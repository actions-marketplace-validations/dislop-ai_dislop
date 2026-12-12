import assert from "node:assert/strict";
import test from "node:test";
import { parseDocumentBuffer, parseDocumentText } from "../src/kernel/document-model.mjs";
import { buildZipArchive } from "../src/kernel/ooxml-binary.mjs";
import { loadSinglePack, runDeterministicPackChecks } from "../src/kernel/pack-loader.mjs";

async function rules(doc, packId = "common/modality/web-ui") {
  const findings = await runDeterministicPackChecks(doc, [await loadSinglePack(packId)]);
  return findings.map((finding) => finding.ruleId.split("/").at(-1));
}

const page = (source, format = "html") => parseDocumentText(source, "example." + format, format);
const badges = (wrap = (s) => s, attrs = "") =>
  ["Travel", "Ceramics", "Print", "Drawing"].map((label) =>
    wrap('<span class="rounded-full" ' + attrs + '>' + label + '</span>')
  ).join("\n");

test("one group of adjacent labels can be reviewed even when wrapped in list items", async () => {
  for (const source of [badges(), '<ul>' + badges((s) => '<li>' + s + '</li>') + '</ul>']) {
    assert.deepEqual(await rules(page(source)), ["pill-badge-soup"]);
  }
});

test("local and inline radii work without utility classes, with status and scoped-style controls", async () => {
  const group = badges().replaceAll("rounded-full", "label");
  const css = '<style>body {margin:0} .label { color:red; border-radius:999px }</style>';
  const inline = badges().replaceAll('class="rounded-full"', 'style="border-radius:9999px"');
  for (const html of [css + group, inline]) assert.deepEqual(await rules(page(html)), ["pill-badge-soup"]);
  for (const html of [
    css.replace("999px", "4px") + group, css.replace(".label", "nav .label") + group,
    css + group.replaceAll("<span", '<span role="status"'),
    css + group.replaceAll("<span", '<span style="border-radius:0"'),
    group,
  ]) assert.deepEqual(await rules(page(html)), []);
});

test("separate rows, controls and status cells are not a decorative badge group", async () => {
  for (const source of [
    badges((s) => '<article>' + s + '<h2>Schedule</h2></article>'),
    badges((s) => '<button>' + s + '</button>'),
    badges((s) => '<a href="/book">' + s + '</a>'),
    badges((s) => '<label><input type="checkbox">' + s + '</label>'),
    badges((s) => '<td>' + s + '</td>'),
    badges(undefined, 'role="status"'),
    badges(undefined, 'role="radio" aria-checked="false"'),
    badges(undefined, 'aria-pressed="true"'),
    badges(undefined, 'onClick={pick}'),
  ]) assert.ok(!(await rules(page(source))).includes("pill-badge-soup"), source);
  const jsx = badges((s) => '<label>' + s + '</label>').replaceAll('class=', 'className=');
  assert.deepEqual(await rules(page('export const Form = () => <div>' + jsx + '</div>', 'tsx')), []);
});

test("a referenced SVG blur differs from a shadow, an unused filter or a different reference", async () => {
  function graphic(ref, input = "") {
    return page('<svg viewBox="0 0 400 200"><defs><filter id="b"><feGaussianBlur ' + input +
      ' stdDeviation="24"/></filter></defs>\n<circle r="40" ' + ref + '/></svg>', "svg");
  }
  for (const ref of ['filter="url(#b)"', 'style="filter: url(#b)"']) {
    assert.deepEqual(await rules(graphic(ref)), ["glow-blob-backdrop"]);
    assert.deepEqual(await rules(graphic(ref, 'in="SourceAlpha"')), []);
  }
  assert.deepEqual(await rules(graphic("")), []);
  assert.deepEqual(await rules(graphic('filter="url(#background)"')), []);
});

test("status glyphs and decorative emoji prefixes in both UI packs", async () => {
  for (const [language, label] of [["en", "Ready"], ["zh", "就绪"]]) {
    const prefixes = (symbols) => page(symbols.map((s) => '<p>' + s + ' ' + label + '</p>').join("\n"));
    const pack = language + "/modality/web-ui";
    assert.deepEqual(await rules(prefixes(["🟢", "🔴", "🟡", "⚠️", "✅", "❌", "❎"]), pack), []);
    assert.deepEqual(await rules(prefixes(["🚀", "🎉", "🔥"]), pack), ["emoji-feature-grid"]);
  }
});

const paragraph = (s) => '<a:p><a:r><a:t>' + s + '</a:t></a:r></a:p>';
function deck(body, rows = [], fit = "") {
  const table = rows.map((row) => '<a:tr>' + row.map((cell) =>
    '<a:tc><a:txBody>' + paragraph(cell) + '</a:txBody></a:tc>'
  ).join("") + '</a:tr>').join("");
  const xml = '<p:sld><p:sp><p:txBody>' + fit + paragraph(body) + '</p:txBody></p:sp>' +
    (table ? '<a:tbl>' + table + '</a:tbl>' : '') + '</p:sld>';
  return parseDocumentBuffer(buildZipArchive({ "ppt/slides/slide1.xml": xml }), "sample.pptx", "pptx");
}
const slideRules = (doc) => rules(doc, "common/modality/slide-deck");

test("133 words in a 7 by 5 table retain their text without a prose split suggestion", async () => {
  const row = ["June total cost", ...Array(4).fill("EUR 120 per unit")];
  const table = Array(7).fill(row);
  const doc = deck("Costs", table);
  const slide = doc.artifacts.deckSignals.slides[0];
  assert.equal(slide.wordCount, 134);
  assert.equal(slide.tableWordCount, 133);
  assert.ok(doc.segments.some((seg) => seg.text.includes("EUR 120")));
  assert.deepEqual(await slideRules(doc), []);
  assert.deepEqual(await slideRules(deck(table.flat().join(" "))), ["slide-word-wall"]);
  assert.deepEqual(await slideRules(deck("cost ".repeat(121), table)), ["slide-word-wall"]);
  const small = deck("Costs", table, '<a:normAutofit fontScale="65000"/>');
  assert.deepEqual(await slideRules(small), ["slide-autofit-shrink"]);
});

test("CJK text outside a table still counts toward slide density", async () => {
  const cells = [Array(10).fill("合计".repeat(20))];
  assert.deepEqual(await slideRules(deck("清单", cells)), []);
  assert.deepEqual(await slideRules(deck("预算".repeat(200), cells)), ["slide-word-wall"]);
});
