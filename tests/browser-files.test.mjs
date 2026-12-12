import test from "node:test";
import assert from "node:assert/strict";
import { parseBrowserPdfBuffer } from "../site/engine/binary-browser.mjs";
import { auditOoxmlEntries, auditPdfDocument, auditText, defaultPackForModality, resolveFilePack } from "../site/engine/core.mjs";
import { PACKS_BY_ID } from "../site/engine/packs-data.mjs";

function pack(modality, config) {
  return resolveFilePack(defaultPackForModality(modality), PACKS_BY_ID, modality, config);
}

// A one-page document with explicit object numbers so each case can change just one part.
const stream = (data, filter = "") => `<< /Length ${data.length} ${filter} >>\nstream\n${data}\nendstream`;
async function readPdf({ body = stream("BT /F1 12 Tf (Policy) Tj ET"), page = "", font, extra = [], parts = "4 0 R" } = {}) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 600 780] >>",
    `<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents ${parts} ${page} >>`,
    body,
    font || "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...extra,
  ];
  const file = "%PDF-1.5\n" + objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("") + "%%EOF";
  const pdf = await parseBrowserPdfBuffer(Buffer.from(file, "latin1"));
  return { page: pdf.pages[0], ...auditPdfDocument(pdf, { filename: "report.pdf", pack: pack("pdf") }) };
}

test("a stock opening survives the trip from text to HTML, a slide and its PDF export", async () => {
  const sentence = "It is worth noting that sales rose 5%.";
  const expected = "en-throat-clearing-opener";
  for (const modality of ["text", "html"]) {
    const raw = modality === "html" ? `<h2>Sales</h2><p>  <b>${sentence}</b></p>` : sentence;
    const { findings } = auditText(raw, { modality, pack: pack(modality) });
    assert.deepEqual(findings.map((f) => f.ruleId), [expected]);
    const { start, end } = findings[0].span;
    assert.equal(raw.slice(start, end), "It is worth noting that");
  }
  const slides = auditOoxmlEntries({
    "ppt/slides/slide1.xml": `<p:sp><a:p><a:t>${sentence}</a:t></a:p></p:sp>`,
  }, { filename: "pitch.pptx", modality: "pptx", pack: pack("pptx") });
  assert.deepEqual(slides.findings.map((f) => f.ruleId), [expected]);

  // ASCII85-encoded Flate stream containing the same sentence, as used in ReportLab exports.
  const encoded = "Gao5[bmH^4&:i/0q)4*>7V&\\Nqg!b)\\Gj>s1Ze;oS3a,$5m1I)lCZG1oJLrWcd$F@l1'`pq0oOB(*!]p1nJ6?/h7>%@+5_Q>no9~>";
  const result = await readPdf({ body: stream(encoded, "/Filter [/ASCII85Decode /FlateDecode]") });
  assert.equal(result.page.text, sentence);
  assert.deepEqual(result.findings.map((f) => [f.ruleId, f.location]), [[expected, "page 1"]]);
  assert.deepEqual(result.coverageWarnings, []);
});

test("short-form checks respect overrides, code boundaries and actual corrections", () => {
  const html = "<p>It is worth noting that sales rose 5%.</p>";
  const off = pack("html", { rules: { "en-throat-clearing-opener": "off" } });
  assert.deepEqual(auditText(html, { modality: "html", pack: off }).findings, []);
  const clean = `<script>${html}</script><pre>${html}</pre><p>Sales rose 5%.</p>`;
  assert.deepEqual(auditText(clean, { modality: "html", pack: pack("html") }).findings, []);
  const rules = pack("pdf").rules.map((r) => r.id);
  assert.equal(new Set(rules).size, rules.length);
  assert.ok(!rules.includes("unsourced-attribution") && !rules.includes("unsourced-statistic"));
});

test("PDF text in named Unicode fonts works without a ToUnicode stream", async () => {
  const text = "改价最多 30 秒生效。这不是一次简单的提速，而是运营节奏的重塑。";
  const hex = Buffer.from(text, "utf16le").swap16().toString("hex");
  const result = await readPdf({
    font: "<< /Type /Font /Subtype /Type0 /Encoding /UniGB-UTF16-H >>",
    body: stream(`BT /F1 13 Tf [<${hex}>] TJ ET`),
  });
  assert.equal(result.page.text, text);
  assert.deepEqual(result.coverageWarnings, []);
  assert.deepEqual(result.findings.map((f) => f.ruleId), ["negation-pivot-frame"]);
});

test("empty PDF links are tied to the page and ignore working links and unused annotations", async () => {
  const uri = (s) => `<< /S /URI /URI ${s} >>`;
  const link = (target) => `<< /Subtype /Link /A ${target} >>`;
  const broken = link(uri("(#)"));
  for (const doc of [
    { page: "/Annots [6 0 R]", extra: [broken] },
    { page: "/Annots 6 0 R", extra: ["[7 0 R]", link("8 0 R"), uri("( )")] },
    { page: `/Annots [${link(uri("<23>"))}]` },
  ]) {
    const result = await readPdf(doc);
    assert.deepEqual(result.findings.map((f) => [f.ruleId, f.line]), [["ui-dead-control", 1]]);
  }
  const result = await readPdf({ page: "/Annots [6 0 R 7 0 R]", extra: [
    link(uri("(https://example.org/stream#intro)")), "<< /Subtype /Link /Dest /Chapter1 >>", broken,
  ] });
  assert.deepEqual(result.findings, []);
});

test("a missing or corrupt PDF stream cannot turn a partial read into a clean check", async () => {
  const contents = Buffer.from("BT /F1 14 Tf (Readable) Tj ET").toString("hex") + ">";
  for (const extra of [[], [stream("abc", "/Filter /FlateDecode")], [stream("x", "/Filter /Unknown")]]) {
    const result = await readPdf({ parts: "[4 0 R 6 0 R]", body: stream(contents, "/Filter /ASCIIHexDecode"), extra });
    assert.equal(result.page.text, "Readable");
    assert.deepEqual(result.coverageWarnings.map((w) => [w.code, w.pages]), [["partial-pdf-stream", [1]]]);
  }
  const lost = await readPdf({ body: stream("bad", "/Filter /FlateDecode") });
  assert.equal(lost.coverageWarnings[0].code, "unreadable-pdf-text");
});

test("PDF layout hints use the actual media box and skip complex page transforms", async () => {
  const at = (params) => stream(`BT /F1 12 Tf ${params} Tm (Balance) Tj ET`);
  const off = await readPdf({ body: at("1 0 0 1 630 144") });
  assert.deepEqual(off.coverageWarnings.map((w) => [w.kind, w.code, w.pages]), [["review", "pdf-text-outside-page", [1]]]);
  for (const input of [
    { body: at("1 0 0 1 630 144"), page: "/MediaBox [100 100 700 880]" },
    { body: at("0 1 -1 0 630 144") },
    { body: at("3 Tr 1 0 0 1 630 144") },
    { body: stream("0.5 0 0 0.5 0 0 cm BT /F1 12 Tf 1 0 0 1 630 144 Tm (Balance) Tj ET") },
  ]) assert.deepEqual((await readPdf(input)).coverageWarnings, []);
});


test("blank separator pages do not inherit text from a shared font dictionary", async () => {
  for (const content of ["", "BT /F1 12 Tf ET", "q 1 0 0 1 0 0 cm Q"]) {
    const result = await readPdf({ body: stream(content) });
    assert.deepEqual(result.coverageWarnings, [], content);
  }
  const scan = await readPdf({
    page: "/XObject 6 0 R", body: stream("/Scan Do"),
    extra: ["<< /Scan 7 0 R >>", stream("data", "/Subtype /Image")],
  });
  assert.equal(scan.page.imageCount, 1);
  assert.equal(scan.coverageWarnings[0].code, "unreadable-pdf-text");
});

test("PDF checks follow painted forms once per page, ignoring dormant resources and form-local positions", async () => {
  const form = stream("BT /F1 12 Tf 1 0 0 1 700 60 Tm (Contact: [TODO]) Tj ET /Nested Do", "/Subtype /Form");
  const nested = stream("BT (Address) Tj ET /Footer Do", "/Subtype /Form");
  const page = "/XObject << /Footer 6 0 R /Nested 7 0 R >>";
  const extra = [form, nested];
  const active = await readPdf({ page, extra, body: stream("BT (Report) Tj ET /Footer Do /Footer Do") });
  assert.deepEqual(active.findings.map((f) => f.ruleId), ["unfilled-placeholder"]);
  assert.equal(active.page.text, "Report\nContact: [TODO]\nAddress");
  assert.deepEqual(active.coverageWarnings, []);
  const unused = await readPdf({ page, extra, body: stream("BT (/Footer Do) Tj ET % /Footer Do") });
  assert.deepEqual(unused.findings, []);
  const missing = await readPdf({ page, body: stream("BT (Report) Tj ET /Footer Do") });
  assert.equal(missing.coverageWarnings[0].code, "partial-pdf-stream");
});
