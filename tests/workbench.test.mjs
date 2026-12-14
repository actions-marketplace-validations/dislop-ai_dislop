import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { auditOoxmlEntries, auditPdfDocument, auditText, draftComparisonSpans, resolveEffectivePack } from "../site/engine/core.mjs";
import { PACKS_BY_ID } from "../site/engine/packs-data.mjs";

function controls(text, modality = "markdown") {
  const pack = resolveEffectivePack(modality === "html" ? "deck-and-ui" : "business-brief", PACKS_BY_ID);
  return auditText(text, { modality, pack }).findings.filter((f) => f.ruleId === "ui-dead-control");
}

test("workbench catches pasted placeholder links and highlights the original text", () => {
  const draft = '📎 [Report]()\n[Notes]( # ) and <a href="#">Open</a>';
  const hits = controls(draft);
  assert.deepEqual(hits.map((h) => [h.line, h.kind, h.severity, h.match]), [
    [1, "defect", "error", "[Report]()"],
    [2, "defect", "warning", "[Notes]( # )"],
    [2, "defect", "error", '<a href="#">'],
  ]);
  for (const h of hits) assert.equal([...draft].slice(h.span.start, h.span.end).join(""), h.match);
  assert.equal(controls("[Notes](#)", "text").length, 1);
  assert.equal(controls('A &amp; B <a href="">Open</a>', "html")[0].match, '<a href="">');
});

test("workbench leaves working links, handlers and examples alone", () => {
  const draft = [
    "[Report](#report) [Help](./help.html) [Status](https://example.org)",
    "[Report](`target`) [Help](<!--title-->)",
    "\\[Escaped]() > `[Example]()`",
    "> [Quoted](#)",
    "```html", '<a href="#">Example</a> [Demo]()', "```",
    '<!-- [Draft]() --> <code><a href="#">Example</a></code>',
    '<a href="#" onclick="show()">Open</a> <a data-href="#">Label</a>',
    '<a href="#" aria-controls="details">Expand</a>',
    '<a href="#" @click="show">Open</a>',
  ].join("\n");
  assert.deepEqual(controls(draft), []);
  assert.deepEqual(controls('<a href="#" onClick={open}>Open</a>', "jsx"), []);
});

test("placeholder examples from both READMEs work in the browser without flagging labels or code", () => {
  const pack = resolveEffectivePack("business-brief", PACKS_BY_ID);
  const audit = (text) => auditText(text, { modality: "markdown", pack }).findings.map((f) => f.match);
  for (const marker of ["[Company Name]", "[公司名称]", "[TODO: confirm incident owner]", "[TODO: 确认姓名]"]) {
    assert.deepEqual(audit(marker), [marker]);
    assert.deepEqual(audit(`${marker}(https://example.org) and \`${marker}\``), []);
  }
  assert.deepEqual(audit("【公司名称】 [Date]: https://example.org"), []);
});

test("workbench leaves punctuation, promises and concrete corrections alone", () => {
  const audit = (text, preset) => auditText(text, {
    modality: "markdown",
    pack: resolveEffectivePack(preset, PACKS_BY_ID),
  }).findings;
  for (const text of [
    "合同约定月度可用性至少 99.95%。新备份架构保证绝对安全、零风险。",
    "未达标不是延期抵扣，而是退还 100% 当月服务费。",
    "No system is 100% secure. The agreement covers a zero-risk migration.",
    "This is not just a target, but a binding remedy.",
    "冬至那天下了初雪,院子里的腊梅开了三朵;香气一直飘到走廊里。",
    "孩子们今天终于赶上了最后一班车！我们都已经在站台旁边等了两个小时了！",
    "The clock — the one above the ticket window — stopped at 4:10 — before the rain — and two passengers — coats over their heads — ran for the ferry.",
  ]) {
    for (const preset of Object.keys(PACKS_BY_ID)) assert.deepEqual(audit(text, preset), [], preset + " " + text);
  }
  for (const [lead, claim] of [
    ["值得注意的是，", "系统并不绝对安全。"],
    ["It is worth noting that", " no system is 100% secure."],
  ]) {
    assert.deepEqual(audit(lead + claim, "regulated-comms").map((f) => f.match), [lead]);
  }
});

test("the workbench suggests cutting just the stock opener, even without a defect", () => {
  const pack = resolveEffectivePack("business-brief", PACKS_BY_ID);
  const check = (text) => auditText(text, { modality: "markdown", pack }).findings;
  for (const [opener, policy] of [
    ["值得注意的是，", "改价和上下架最多 30 秒生效。类目调整仍在夜间更新。"],
    ["It is worth noting that", " unpinned recordings expire 90 days after the meeting. Only the host can pin a recording."],
  ]) {
    const draft = opener + policy;
    const findings = check(draft);
    assert.deepEqual(findings.map((f) => [f.kind, f.match]), [["suggestion", opener]]);
    const { start, end } = findings[0].span;
    assert.equal(draft.slice(0, start) + draft.slice(end), policy);
    assert.deepEqual(check(policy.trimStart()), []);
  }
});

test("workbench selects a complete chat introduction without touching adjacent facts", () => {
  const pack = resolveEffectivePack("business-brief", PACKS_BY_ID);
  const greetings = (text) => auditText(text, { modality: "markdown", pack }).findings
    .filter((f) => f.ruleId === "chatbot-artifact").map((f) => f.match);
  for (const [intro, fact] of [
    ["Certainly, here is your draft.", "The deadline is Friday at 6 PM."],
    ["Sure! Here are the revised notes:", "Active contracts are exempt."],
    ["Sure, here’s a revised version of your announcement.", "The pilot starts on March 4."],
    ["Here's a polished version of the release note:", "Current users keep access."],
    ["Of course, here’s your announcement.", "New teams can apply on April 10."],
    ["好的，以下是为您整理的通知。", "本周五 18:00 停止接单。"],
    ["以下是为您修改后的上线说明：", "已付款订单仍可查询。"],
  ]) {
    assert.deepEqual(greetings(intro + fact), [intro]);
    assert.deepEqual(greetings("> " + intro + fact), []);
  }
  for (const fact of [
    "Certainly, here is how the invoice is calculated.",
    "以下是本周五的调整。",
    "Here is the report from July.",
    "Here’s a revised version of the agreement signed on Friday.",
    "Here’s your announcement.",
    "Here is the revised version of the announcement from March 4.",
  ]) {
    assert.deepEqual(greetings(fact), []);
  }
});

function marks(before, after) {
  return draftComparisonSpans(before, after)
    .map((spans, i) => spans.map(({ start, end }) => [before, after][i].slice(start, end)));
}

test("draft comparison preserves offsets and compares qualifiers and URLs only where they occur", () => {
  assert.deepEqual(marks("📎 最多 30 秒，本周五 18:00。", "📎 30 秒，本周五 19:00。"), [
    ["最多 30 秒", "18:00"], ["30 秒", "19:00"],
  ]);
  assert.deepEqual(marks("March 4. April 10.", "March 3. April 10."), [["4"], ["3"]]);
  assert.deepEqual(marks(
    "Up to 30 days. [FAQ](https://example.org/q1) `10`",
    "At most 30 days. [FAQ](https://example.org/q2) `20`"
  ), [["https://example.org/q1"], ["https://example.org/q2"]]);
  // A visual prompt cannot determine who a deadline applies to.
  assert.deepEqual(marks("Existing teams only on March 4.", "All teams on March 4."), [[], []]);
});

test("draft comparison keeps the time of day with the hour", () => {
  for (const [a, b] of [
    ["6 PM", "6 AM"], ["12 a.m.", "12 p.m."], ["6:15am", "6:15pm"],
    ["上午六点", "下午六点"], ["明早 6 点", "明晚 6 点"], ["下午两点半", "下午两点"],
    ["晚上12点", "中午12点"], ["中午十一点", "23:00"],
  ]) {
    assert.deepEqual(marks("📎 " + a, "📎 " + b), [[a], [b]]);
  }
  for (const [a, b] of [
    ["6 PM", "18:00"], ["12:07 a.m.", "00:07"], ["12:07 PM", "12:07"],
    ["上午 6 点 00 分", "06:00"], ["下午三点三十分", "15:30"], ["下午 3 点半", "下午3:30"],
    ["`6 AM`", "`6 PM`"], ["6 PMs", "6 AMs"], ["6\nPM update", "6\nAM update"],
  ]) {
    assert.deepEqual(marks(a, b), [[], []]);
  }
});

test("workbench distinguishes unread text from a clean document", () => {
  const pack = resolveEffectivePack("deck-and-ui", PACKS_BY_ID);
  const word = (para) => auditOoxmlEntries({ "word/document.xml": `<w:p>${para}</w:p>` }, {
    filename: "scan.docx", modality: "docx", pack,
  });
  assert.equal(word("<w:drawing/>").coverageWarnings[0].code, "no-docx-body-text");
  assert.equal(word("<w:t>Agenda</w:t>").coverageWarnings.length, 0);
  const slides = auditOoxmlEntries({
    "ppt/slides/slide1.xml": "<p:sp><a:p><a:t>Agenda</a:t></a:p></p:sp>",
    "ppt/slides/slide2.xml": "<p:pic><a:blip/></p:pic>",
    "ppt/slides/slide3.xml": '<p:sld show="0"><p:pic/></p:sld>',
    "ppt/slides/slide4.xml": "<p:sld/>",
    "ppt/slides/slide5.xml": "<p:graphicFrame><a:tbl/></p:graphicFrame>",
  }, { filename: "slides.pptx", modality: "pptx", pack });
  assert.deepEqual(slides.coverageWarnings[0].pages, [2, 5]);
  assert.equal(slides.findings.length, 0);
  assert.equal(slides.skipped.length, 1);
  assert.match(slides.skipped[0].reason, /hidden slide 3/);
  const scan = auditPdfDocument({ pages: [
    { pageNum: 1, text: "Page one" },
    { pageNum: 2, isLandscape: true, imageCount: 1, textOpCount: 0, text: "" },
    { pageNum: 3, isLandscape: false, imageCount: 1, textOpCount: 0, text: "" },
  ] }, { filename: "scan.pdf", pack });
  assert.deepEqual(scan.coverageWarnings[0].pages, [2, 3]);
});

test("a missing slide keeps its place in the deck and unused slide parts do not count", () => {
  const pack = resolveEffectivePack("deck-and-ui", PACKS_BY_ID);
  const slide = (text) => `<p:sp><a:p><a:t>${text}</a:t></a:p></p:sp>`;
  const entries = {
    "ppt/presentation.xml": '<p:sldIdLst><p:sldId r:id="r3"/><p:sldId r:id="r2"/><p:sldId r:id="r1"/></p:sldIdLst>',
    "ppt/_rels/presentation.xml.rels": [1, 2, 3].map((i) =>
      `<Relationship Id="r${i}" Target="./slides/slide${i}.xml"/>`).join(""),
    "ppt/slides/slide1.xml": slide("**Revenue**"),
    "ppt/slides/slide3.xml": slide("Overview"),
    "ppt/slides/slide4.xml": slide("**Removed**"),
    "ppt/slides/slide5.xml": slide("**Unused**"),
  };
  const result = auditOoxmlEntries(entries, { filename: "report.pptx", modality: "pptx", pack });
  assert.deepEqual(result.findings.map((f) => f.location), ["slide 3"]);
  assert.equal(result.slideCount, 3);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0].reason, /slide 2/i);
});

test("published discovery files refer to the same resources and exact bytes", () => {
  const read = (path) => readFileSync(new URL("../site" + path, import.meta.url));
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const catalog = JSON.parse(read("/catalog.json"));
  const ai = JSON.parse(read("/.well-known/ai-catalog.json"));
  const urls = new Map(ai.resources.map((r) => [r.id, r.url]));
  assert.equal(urls.size, catalog.resources.length);
  for (const entry of catalog.resources) {
    const bytes = read(entry.path);
    assert.equal(urls.get(entry.id), catalog.baseUrl + entry.path, entry.id);
    assert.equal(entry.bytes, bytes.length, entry.path);
    assert.equal(entry.sha256, sha(bytes), entry.path);
  }
  for (const entry of Object.values(catalog.entryPoints)) {
    if (entry.bytes !== undefined) assert.equal(entry.bytes, read(entry.path).length, entry.path);
  }
  const { skills } = JSON.parse(read("/.well-known/agent-skills/index.json"));
  for (const entry of skills.flatMap((skill) => [skill, ...(skill.references ?? [])])) {
    assert.equal(entry.digest, "sha256:" + sha(read(new URL(entry.url).pathname)), entry.url);
  }
});

test("the static site uses the CLI sampler and visual rules verbatim", () => {
  for (const [source, file] of [
    ["src/runtime", "web-snapshot.mjs"],
    ["packs/common/modality/web-ui/scripts", "visual.mjs"],
  ]) {
    const contents = filePath => readFileSync(new URL("../" + filePath, import.meta.url), "utf8");
    assert.ok(contents(source + "/" + file) === contents("site/web/" + file), "Sync " + file);
  }
});
