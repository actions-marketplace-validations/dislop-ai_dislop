import test from "node:test";
import assert from "node:assert/strict";
import { buildZipArchive } from "../src/kernel/ooxml-binary.mjs";
import { readBrowserZipXmlEntries } from "../site/engine/binary-browser.mjs";
import { auditOoxmlEntries, resolveEffectivePack } from "../site/engine/core.mjs";
import { PACKS_BY_ID } from "../site/engine/packs-data.mjs";

const pack = resolveEffectivePack("deck-and-ui", PACKS_BY_ID);
const audit = (entries) => auditOoxmlEntries(entries, { filename: "report.pptx", modality: "pptx", pack });
const slide = "ppt/slides/slide1.xml";
const rels = "ppt/slides/_rels/slide1.xml.rels";
const presentation = "ppt/presentation.xml";
const para = (...runs) => `<a:p>${runs.map((text) => `<a:r><a:t>${text}</a:t></a:r>`).join("")}</a:p>`;
const table = (...cells) => `<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr>${
  cells.map((p) => `<a:tc><a:txBody>${p}</a:txBody></a:tc>`).join("")
}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;

test("native PowerPoint table cells preserve styled runs and report actual slide text", async () => {
  const xml = table(
    para("Quarterly revenue"), para("Certainly, here is your draft."),
    para("&#91;Company ", "Name]"), para("**Net ", "income**")
  );
  const entries = await readBrowserZipXmlEntries(buildZipArchive({ [slide]: xml }));
  const { findings, coverageWarnings } = audit(entries);
  assert.deepEqual(coverageWarnings, []);
  assert.deepEqual(findings.map((f) => [f.ruleId, f.match, f.location]), [
    ["chatbot-artifact", "Certainly, here is your draft.", "slide 1"],
    ["unfilled-placeholder", "[Company Name]", "slide 1"],
    ["markdown-leak", "**Net income**", "slide 1"],
  ]);
});

test("table cells are separate paragraphs and do not inflate slide prose or bullet counts", () => {
  const row = para("12 ".repeat(20)).replace("<a:p>", '<a:p><a:pPr><a:buChar char="*"/></a:pPr>');
  const clean = table(para("[insert"), para("value]"), para("Certainly,"), para("here is your draft."), ...Array(8).fill(row));
  const result = audit({ [slide]: clean, "ppt/slides/slide2.xml": table("<a:p/>") });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.coverageWarnings.map((w) => [w.code, w.pages]), [["no-pptx-body-text", [2]]]);
});

const chart = '<p:graphicFrame><a:graphic><a:graphicData><c:chart r:id="c2"/></a:graphicData></a:graphic></p:graphicFrame>';
const title = `<p:sp><p:txBody>${para("Orders")}</p:txBody></p:sp>`;
const link = `<Relationship Target='../charts/chart2.xml' Id='c2' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart'/>`;

test("an active chart with a missing local part reports the presentation page, once", async () => {
  const entries = await readBrowserZipXmlEntries(buildZipArchive({
    [presentation]: '<p:sldIdLst><p:sldId r:id="s2"/><p:sldId r:id="s1"/></p:sldIdLst>',
    "ppt/_rels/presentation.xml.rels": '<Relationship Id="s1" Target="slides/slide1.xml"/><Relationship Id="s2" Target="slides/slide2.xml"/>',
    "ppt/slides/slide2.xml": title,
    [slide]: title + chart + chart,
    [rels]: `<Relationships>${link}</Relationships>`,
    "ppt/charts/chart1.xml": "<c:chartSpace/>",
  }));
  const { coverageWarnings } = audit(entries);
  assert.deepEqual(coverageWarnings.map((w) => [w.code, w.pages]), [["missing-pptx-chart", [2]]]);
  assert.match(coverageWarnings[0].message, /slide 2/i);
  entries["ppt/charts/chart2.xml"] = "<c:chartSpace/>";
  assert.deepEqual(audit(entries).coverageWarnings, []);
});

test("external, unused, hidden or ambiguous chart references do not prove a missing part", () => {
  for (const [xml, relationships] of [
    [chart, undefined],
    [chart, link.replace("../charts/", "../unknown/")],
    [chart, link.replace("Id='c2'", "Id='other'")],
    [chart, link.replace("/relationships/chart", "/relationships/image")],
    [chart, link.replace("schemas.openxmlformats.org", "example.invalid")],
    [chart, link.replace("/>", " TargetMode='External'/>")],
    [chart, link + link.replace("chart2.xml", "chart3.xml")],
    [`<!--${chart}-->`, link],
    [`<mc:AlternateContent>${chart}</mc:AlternateContent>`, link],
    [`<p:sld show='0'>${chart}</p:sld>`, link],
  ]) {
    assert.deepEqual(audit({ [slide]: title + xml, [rels]: relationships }).coverageWarnings, []);
  }
});

test("the browser distinguishes an unreadable archive member from a missing chart", async () => {
  const part = "ppt/charts/chart2.xml";
  const zip = buildZipArchive({ [slide]: title + chart, [rels]: link, [part]: "<c:chartSpace/>" });
  const header = zip.lastIndexOf(part) - 46;
  assert.equal(zip.readUInt32LE(header), 0x02014b50);
  zip.writeUInt16LE(12, header + 10); // Unsupported ZIP compression method.
  const entries = await readBrowserZipXmlEntries(zip);
  assert.deepEqual(audit(entries).coverageWarnings, []);
  zip.writeUInt32LE(0, header);
  await assert.rejects(readBrowserZipXmlEntries(zip), /central directory/);
});

const size = '<p:sldSz cy="600" cx="1000"/>';
const box = `<p:sp><p:nvSpPr><p:cNvSpPr txBox="1"/></p:nvSpPr><p:spPr><a:xfrm>
  <a:off y="30" x="900"/><a:ext cx="150" cy="100"/>
</a:xfrm></p:spPr><p:txBody><a:bodyPr><a:noAutofit/></a:bodyPr>${para("Orders")}</p:txBody></p:sp>`;

test("only partly off-slide text boxes with reliable page coordinates get a bounds warning", () => {
  const { coverageWarnings } = audit({
    [presentation]: size, [slide]: box + box,
    "ppt/slides/slide2.xml": box.replace('x="900"', 'x="-25"'),
    "ppt/slides/slide3.xml": box.replace('x="900"', 'x="50"').replace('y="30"', 'y="540"'),
  });
  assert.deepEqual(coverageWarnings.map((w) => [w.code, w.pages]), [["pptx-textbox-overflow", [1, 2, 3]]]);
  assert.deepEqual(audit({ [slide]: box }).coverageWarnings, []);
  for (const xml of [
    box.replace('x="900"', 'x="870"'), box.replace('x="900"', 'x="1100"'),
    box.replace('x="900"', 'x="unknown"'), box.replace('cy="100"', ""),
    box.replace("<a:xfrm>", '<a:xfrm rot="5400000">'),
    box.replace("<a:bodyPr>", '<a:bodyPr vert="vert">'),
    box.replace("noAutofit", "spAutoFit"), box.replace('txBox="1"', ""),
    box.replace("Orders", " "), box.replace("<p:nvSpPr>", '<p:nvSpPr><p:cNvPr hidden="1"/>'),
    `<p:sld show="0">${box}</p:sld>`, `<p:grpSp><p:grpSp>${box}</p:grpSp>${box}</p:grpSp>`,
  ]) {
    assert.deepEqual(audit({ [presentation]: size, [slide]: xml }).coverageWarnings, [], xml);
  }
});

test("only coincident static boxes with distinct text trigger an overlap review", () => {
  const first = box.replace('x="900"', 'x="10"');
  const next = first.replace("Orders", "Returns");
  const warnings = (xml) => audit({ [presentation]: size, [slide]: xml }).coverageWarnings;
  assert.deepEqual(warnings(first + next + first).map((w) => [w.kind, w.code, w.pages]),
    [["review", "pptx-stacked-boxes", [1]]]);
  for (const xml of [
    first + first, first + next.replace('x="10"', 'x="210"'), `${first}${next}<p:timing/>`,
    first + next.replace("<a:xfrm>", '<a:xfrm rot="90000">'),
    first + next.replace("<p:nvSpPr>", '<p:nvSpPr><p:cNvPr hidden="1"/>'),
    `${first}<p:grpSp>${next}</p:grpSp>`,
  ]) assert.deepEqual(warnings(xml), [], xml);
});
