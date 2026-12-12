import assert from "node:assert/strict";
import test from "node:test";
import zlib from "node:zlib";
import { parseDocumentBuffer, parseDocumentText } from "../src/kernel/document-model.mjs";
import { buildZipArchive, normalizePdfGlyphSpacing } from "../src/kernel/ooxml-binary.mjs";
import { loadSinglePack, runDeterministicPackChecks } from "../src/kernel/pack-loader.mjs";

function buildPdfBuffer(objs, { infoObjNum = null } = {}) {
  const parts = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let cur = parts[0].length;
  for (let i = 0; i < objs.length; i += 1) {
    offsets.push(cur);
    const hdr = Buffer.from(`${i + 1} 0 obj\n`, "ascii");
    const o = objs[i];
    const body =
      typeof o === "string"
        ? Buffer.from(`${o}\nendobj\n`, "ascii")
        : Buffer.concat([
            Buffer.from(`${o.dict}\nstream\n`, "ascii"),
            Buffer.isBuffer(o.stream) ? o.stream : Buffer.from(o.stream, "latin1"),
            Buffer.from("\nendstream\nendobj\n", "ascii"),
          ]);
    parts.push(hdr, body);
    cur += hdr.length + body.length;
  }
  const xrefPos = cur;
  const infoEntry = infoObjNum ? ` /Info ${infoObjNum} 0 R` : "";
  const xref = [
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`,
    ...offsets.slice(1).map((off) => `${String(off).padStart(10, "0")} 00000 n \n`),
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R${infoEntry} >>\nstartxref\n${xrefPos}\n%%EOF\n`,
  ].join("");
  parts.push(Buffer.from(xref, "ascii"));
  return Buffer.concat(parts);
}

test("PDF glyph-spacing normalization collapses Chrome/Playwright ASCII & CJK runs without merging real word boundaries (Specimen 1)", () => {
  const spacedEn =
    "A s  a n  A I  l a n g u a g e  m o d e l ,  [ T O D O :  a d d  m e t r i c s ]  I t  i s  w o r t h  n o t i n g  t h a t  t h i s  i s  n o t  j u s t  a  t o o l  \u2014  i t ' s  a  p a r a d i g m  s h i f t .";
  const normEn = normalizePdfGlyphSpacing(spacedEn);
  assert.equal(
    normEn,
    "As an AI language model, [TODO: add metrics] It is worth noting that this is not just a tool \u2014 it's a paradigm shift.",
  );

  assert.equal(normalizePdfGlyphSpacing("P le a s e  d o n ' t  f o r w a r d ."), "Please don't forward.");
  assert.equal(normalizePdfGlyphSpacing("C u r r e n t  t e c h n ic a l"), "Current technical");
  assert.equal(normalizePdfGlyphSpacing("P le a s e"), "Please");
  assert.equal(normalizePdfGlyphSpacing("A G E N TI C  C O M M E R CE"), "AGENTIC COMMERCE");

  const spacedZh =
    "\u5728 \u5f53 \u4eca \u6570 \u5b57 \u5316 \u6d6a \u6f6e \u4e0b \uff0c [ T O D O ] \u672c \u65b9 \u6848 \u65e8 \u5728 \u5168 \u9762 \u8d4b \u80fd \u4e1a \u52a1 \u95ed \u73af \u3002";
  const normZh = normalizePdfGlyphSpacing(spacedZh);
  assert.equal(
    normZh,
    "\u5728\u5f53\u4eca\u6570\u5b57\u5316\u6d6a\u6f6e\u4e0b\uff0c[TODO] \u672c\u65b9\u6848\u65e8\u5728\u5168\u9762\u8d4b\u80fd\u4e1a\u52a1\u95ed\u73af\u3002",
  );
  assert.equal(
    normalizePdfGlyphSpacing("\u7dda \u4e0a \u958b \u6236 2 0 2 6"),
    "\u7dda\u4e0a\u958b\u6236 2026",
  );

  // Clean specimens must preserve real word boundaries untouched
  const cleanEn = "Q3 API latency dropped from 420 ms to 180 ms after adding Redis read replicas.";
  assert.equal(normalizePdfGlyphSpacing(cleanEn), cleanEn);
  const cleanZh = "2026 \u5e74\u7b2c\u4e09\u5b63\u5ea6\u63a5\u53e3 P95 \u5ef6\u8fdf\u4ece 420 ms \u964d\u81f3 180 ms\u3002";
  assert.equal(normalizePdfGlyphSpacing(cleanZh), cleanZh);
  const cleanSingleLetters = "I saw a cat in a box and measured 1 to 2 ms.";
  assert.equal(normalizePdfGlyphSpacing(cleanSingleLetters), cleanSingleLetters);

  // End-to-end Chrome-style PDF with TJ kerning + Td per-glyph positioning + CJK ToUnicode
  const cjkWord = Array.from("\u7dda\u4e0a\u958b\u6236");
  const cmapEntries = cjkWord
    .map((ch, idx) => `<000${idx + 1}> <${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}>`)
    .join("\n");
  const cmapStream = zlib.deflateSync(
    Buffer.from(
      `1 begincodespacerange\n<0001> <FFFF>\nendcodespacerange\n${cjkWord.length} beginbfchar\n${cmapEntries}\nendbfchar`,
      "utf8",
    ),
  );
  const pageStream = zlib.deflateSync(
    Buffer.from(
      [
        "BT",
        "/F1 12 Tf",
        "1 0 0 1 54 700 Tm",
        "[(P) -180 (le) -190 (a) -180 (s) -180 (e) -320 ([) -120 (T) -120 (O) -120 (D) -120 (O) -120 (])] TJ",
        "1 0 0 1 54 660 Tm",
        "/F2 12 Tf",
        "<0001> Tj 12 0 Td <0002> Tj 12 0 Td <0003> Tj 12 0 Td <0004> Tj",
        "ET",
      ].join("\n"),
      "latin1",
    ),
  );
  const pdfBuf = buildPdfBuffer([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 7 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type0 /BaseFont /PingFangTC-Regular /Encoding /Identity-H /ToUnicode 6 0 R >>",
    { dict: `<< /Filter /FlateDecode /Length ${cmapStream.length} >>`, stream: cmapStream },
    { dict: `<< /Filter /FlateDecode /Length ${pageStream.length} >>`, stream: pageStream },
  ]);

  const doc = parseDocumentBuffer(pdfBuf, "chrome-export.pdf", "pdf");
  assert.equal(doc.modality, "document");
  assert.equal(doc.paragraphs.length, 2, "Vertical jump > 1.45*lineHeight should split into P1 and P2");
  assert.equal(doc.paragraphs[0].text, "Please [TODO]");
  assert.equal(doc.paragraphs[1].text, "\u7dda\u4e0a\u958b\u6236");
});

test("PDF Type 3 warnings locate unmapped glyphs on the affected page", async () => {
  const stream = (text) => ({ dict: `<< /Length ${text.length} >>`, stream: text });
  const page = (id) => `<< /Type /Page /Parent 2 0 R /Contents ${id} 0 R >>`;
  const pdf = buildPdfBuffer([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    page(8), page(9),
    "<< /Type /Font /Subtype /Type3 /BaseFont /Mapped /ToUnicode 7 0 R >>",
    "<< /Type /Font /Subtype /Type3 /BaseFont /Unused >>",
    stream("1 begincodespacerange\n<00> <FF>\nendcodespacerange\n1 beginbfchar\n<01> <4E2D>\nendbfchar"),
    stream("BT /F1 12 Tf <01> Tj ET"),
    stream("BT /F1 12 Tf [<0102>] TJ ET"),
  ]);
  const doc = parseDocumentBuffer(pdf, "report.pdf");
  assert.equal(doc.segments[0].text, "\u4E2D");
  const pack = await loadSinglePack("common/core/artifact-qa");
  const findings = await runDeterministicPackChecks(doc, [pack]);
  const warnings = findings.filter((f) => f.ruleId.endsWith("/pdf-type3-font"));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].line, 2);
  assert.equal(warnings[0].severity, "warning");
  assert.match(warnings[0].originalQuote, /Mapped/);
  assert.doesNotMatch(warnings[0].originalQuote, /Unused/);
});

test("PDF parser resolves indirect /Contents & /Annots arrays, anchors stream after >>, and populates pdfSignals (Specimen 7)", () => {
  const s1 = zlib.deflateSync(
    Buffer.from("BT\n/F1 12 Tf\n1 0 0 1 54 720 Tm\n(First stream paragraph with concrete metrics.) Tj\nET", "latin1"),
  );
  const s2 = zlib.deflateSync(
    Buffer.from("BT\n/F1 12 Tf\n1 0 0 1 54 660 Tm\n(Second stream paragraph with 18ms p95 latency and tofu \uFFFD? wait) Tj\nET", "latin1"),
  );
  // Real UTF-16BE mojibake U+FFFD via ToUnicode on page 1
  const mojibakeCmap = zlib.deflateSync(
    Buffer.from("1 begincodespacerange\n<0001> <FFFF>\nendcodespacerange\n1 beginbfchar\n<0001> <FFFD>\nendbfchar", "utf8"),
  );
  const s2Real = zlib.deflateSync(
    Buffer.from(
      "BT\n/F1 12 Tf\n1 0 0 1 54 660 Tm\n(Second stream paragraph with 18ms latency.) Tj\n/F3 12 Tf\n1 0 0 1 54 620 Tm\n<0001> Tj\nET",
      "latin1",
    ),
  );
  const orphanStream = zlib.deflateSync(
    Buffer.from("BT\n/F1 12 Tf\n1 0 0 1 54 700 Tm\n(Page 3) Tj\nET", "latin1"),
  );

  // Pages: 1 = two indirect content streams + indirect annots (/URI, /GoToR, /Launch) + Type3 font + U+FFFD
  //        2 = empty page
  //        3 = trailing orphan page (< 15 words)
  // Info dict has /Title (Mainstream Architecture Report) containing the word "stream" inside a string!
  const pdfBuf = buildPdfBuffer(
    [
      "<< /Type /Catalog /Pages 2 0 R >>", // 1
      "<< /Type /Pages /Count 3 /Kids [3 0 R 4 0 R 5 0 R] >>", // 2
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R /F2 7 0 R /F3 8 0 R >> >> /Contents 10 0 R /Annots 13 0 R >>", // 3
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R >> >> >>", // 4 (empty)
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R >> >> /Contents 17 0 R >>", // 5 (trailing orphan)
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", // 6
      "<< /Type /Font /Subtype /Type3 /BaseFont /CustomBitmapFont >>", // 7
      "<< /Type /Font /Subtype /Type0 /BaseFont /BrokenCJK /Encoding /Identity-H /ToUnicode 9 0 R >>", // 8
      { dict: `<< /Filter /FlateDecode /Length ${mojibakeCmap.length} >>`, stream: mojibakeCmap }, // 9
      "[11 0 R 12 0 R]", // 10 indirect /Contents array
      { dict: `<< /Filter /FlateDecode /Length ${s1.length} >>`, stream: s1 }, // 11
      { dict: `<< /Filter /FlateDecode /Length ${s2Real.length} >>`, stream: s2Real }, // 12
      "[14 0 R 15 0 R 16 0 R]", // 13 indirect /Annots array
      "<< /Type /Annot /Subtype /Link /A << /S /URI /URI (file:///Users/demo/project/guide.html) >> >>", // 14
      "<< /Type /Annot /Subtype /Link /A << /S /GoToR /F (appendix.pdf) >> >>", // 15
      "<< /Type /Annot /Subtype /Link /A << /S /Launch /F (run-local.sh) >> >>", // 16
      { dict: `<< /Filter /FlateDecode /Length ${orphanStream.length} >>`, stream: orphanStream }, // 17
      "<< /Title (Mainstream Architecture Report) /Producer (HeadlessChrome) >>", // 18 /Info with "stream" in string
    ],
    { infoObjNum: 18 },
  );

  // Verify s2 isn't unused lint warning
  assert.ok(s2.length > 0);

  const doc = parseDocumentBuffer(pdfBuf, "report.pdf", "pdf");
  assert.equal(doc.modality, "document");
  assert.equal(doc.pdfSignals, doc.artifacts.pdfSignals);
  assert.equal(doc.pdfSignals.pageCount, 3);
  assert.equal(doc.pdfSignals.isSlideDeck, false);
  assert.equal(doc.pdfSignals.titleMetadata, "Mainstream Architecture Report");

  const joined = doc.segments.map((s) => s.text).join("\n");
  assert.ok(joined.includes("First stream paragraph with concrete metrics."));
  assert.ok(joined.includes("Second stream paragraph with 18ms latency."));

  assert.ok(doc.links.some((l) => l.url === "file:///Users/demo/project/guide.html" && l.line === 1));
  assert.deepEqual(doc.pdfSignals.externalActions, [
    { type: "GoToR", target: "appendix.pdf", page: 1 },
    { type: "Launch", target: "run-local.sh", page: 1 },
  ]);
  assert.equal(doc.pdfSignals.type3Fonts.length, 1);
  assert.equal(doc.pdfSignals.type3Fonts[0].name, "CustomBitmapFont");
  assert.equal(doc.pdfSignals.type3Fonts[0].page, 1);
  assert.equal(doc.pdfSignals.mojibakePages.length, 1);
  assert.equal(doc.pdfSignals.mojibakePages[0].page, 1);
  assert.equal(doc.pdfSignals.mojibakePages[0].count, 1);
  assert.deepEqual(doc.pdfSignals.emptyPages, [2]);
  assert.deepEqual(doc.pdfSignals.trailingOrphanPage, { page: 3, wordCount: 2, sample: "Page 3" });

  // Clean PDF (Specimen 7 clean): https URI + Type0/CIDFontType2 -> 0 pdfSignals issues
  const cleanStream = zlib.deflateSync(
    Buffer.from("BT\n/F1 12 Tf\n1 0 0 1 54 700 Tm\n(Clean documentation page with verified metrics.) Tj\nET", "latin1"),
  );
  const cleanPdf = buildPdfBuffer([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>",
    "<< /Type /Font /Subtype /Type0 /BaseFont /Inter-Regular /DescendantFonts [7 0 R] >>",
    { dict: `<< /Filter /FlateDecode /Length ${cleanStream.length} >>`, stream: cleanStream },
    "<< /Type /Annot /Subtype /Link /A << /S /URI /URI (https://example.com/docs) >> >>",
    "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Inter-Regular >>",
  ]);
  const cleanDoc = parseDocumentBuffer(cleanPdf, "clean.pdf", "pdf");
  assert.equal(cleanDoc.modality, "document");
  assert.equal(cleanDoc.pdfSignals.externalActions.length, 0);
  assert.equal(cleanDoc.pdfSignals.type3Fonts.length, 0);
  assert.equal(cleanDoc.pdfSignals.mojibakePages.length, 0);
  assert.equal(cleanDoc.pdfSignals.emptyPages.length, 0);
  assert.equal(cleanDoc.pdfSignals.trailingOrphanPage, null);
});

test("Landscape PDF slide deck skips repeated running headers when choosing deckSignals.slides[i].title (Specimen 8)", () => {
  const makePageStream = (headline) =>
    zlib.deflateSync(
      Buffer.from(
        `BT\n/F1 10 Tf\n1 0 0 1 40 510 Tm\n(ACME DESIGN SYSTEM | CONFIDENTIAL) Tj\n/F1 20 Tf\n1 0 0 1 40 440 Tm\n(${headline}) Tj\nET`,
        "latin1",
      ),
    );
  const st1 = makePageStream("Q3 Latency Architecture");
  const st2 = makePageStream("Cache Tier Topology");
  const st3 = makePageStream("Rollout Checklist");
  const pdfBuf = buildPdfBuffer([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 3 /Kids [3 0 R 4 0 R 5 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 6 0 R >> >> /Contents 7 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 6 0 R >> >> /Contents 8 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 6 0 R >> >> /Contents 9 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    { dict: `<< /Filter /FlateDecode /Length ${st1.length} >>`, stream: st1 },
    { dict: `<< /Filter /FlateDecode /Length ${st2.length} >>`, stream: st2 },
    { dict: `<< /Filter /FlateDecode /Length ${st3.length} >>`, stream: st3 },
  ]);

  const doc = parseDocumentBuffer(pdfBuf, "deck.pdf", "pdf");
  assert.equal(doc.modality, "slide-deck");
  assert.equal(doc.pdfSignals.isSlideDeck, true);
  assert.equal(doc.pdfSignals.trailingOrphanPage, null);
  assert.deepEqual(
    doc.artifacts.deckSignals.slides.map((s) => s.title),
    ["Q3 Latency Architecture", "Cache Tier Topology", "Rollout Checklist"],
  );
});

test("DOCX parser extracts headers/footers/footnotes, tags Code styles, preserves br/tab, and populates ooxmlSignals", () => {
  const docxBuf = buildZipArchive({
    "word/document.xml": [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>`,
      `<w:p><w:r><w:t>Line one</w:t><w:br/><w:t>Line two</w:t><w:tab/><w:t>Col B</w:t></w:r></w:p>`,
      `<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr><w:r><w:t>const latency = 18;</w:t></w:r></w:p>`,
      `<w:p><w:r><w:t>See Error! Reference source not found. for details.</w:t></w:r></w:p>`,
      `<w:p><w:r><w:t>| Metric | Value |</w:t><w:br/><w:t>| --- | --- |</w:t></w:r></w:p>`,
      `</w:body></w:document>`,
    ].join(""),
    "word/header1.xml": [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`,
      `<w:p><w:r><w:t>[Company Name] - Internal Draft</w:t></w:r></w:p>`,
      `</w:hdr>`,
    ].join(""),
    "word/footer1.xml": [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`,
      `<w:p><w:r><w:t>Document Title</w:t></w:r></w:p>`,
      `</w:ftr>`,
    ].join(""),
    "word/footnotes.xml": [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`,
      `<w:footnote w:id="1"><w:p><w:r><w:t>Measured on Node 22.</w:t></w:r></w:p></w:footnote>`,
      `</w:footnotes>`,
    ].join(""),
  });

  const doc = parseDocumentBuffer(docxBuf, "spec.docx", "docx");
  assert.equal(doc.ooxmlSignals, doc.artifacts.ooxmlSignals);
  assert.equal(doc.paragraphs[0].text, "Line one\nLine two Col B");

  const codeSeg = doc.segments.find((s) => s.text.includes("const latency = 18;"));
  assert.equal(codeSeg?.meta?.isCodeStyle, true);

  const headerSeg = doc.segments.find((s) => s.meta?.zone === "header");
  assert.ok(headerSeg && headerSeg.text.includes("[Company Name]"));
  const footerSeg = doc.segments.find((s) => s.meta?.zone === "footer");
  assert.equal(footerSeg?.text, "Document Title");
  const footnoteSeg = doc.segments.find((s) => s.meta?.zone === "footnote");
  assert.equal(footnoteSeg?.text, "Measured on Node 22.");

  assert.equal(doc.ooxmlSignals.brokenFieldRefs.length, 1);
  assert.match(doc.ooxmlSignals.brokenFieldRefs[0].text, /Error! Reference source not found\./);
  assert.equal(doc.ooxmlSignals.brokenFieldRefs[0].location, "word/document.xml");

  assert.equal(doc.ooxmlSignals.headerFooterPlaceholders.length, 2);
  assert.equal(doc.ooxmlSignals.headerFooterPlaceholders[0].text, "[Company Name]");
  assert.equal(doc.ooxmlSignals.headerFooterPlaceholders[0].location, "word/header1.xml");
  assert.equal(doc.ooxmlSignals.headerFooterPlaceholders[1].text, "Document Title");
  assert.equal(doc.ooxmlSignals.headerFooterPlaceholders[1].location, "word/footer1.xml");

  assert.ok(doc.artifacts.rawFormattingLeaks.some((l) => l.pattern === "markdown-table-sep"));
});

test("PPTX parser extracts speaker notes [S{n}-N{i}], preserves <a:br/>, detects stock placeholders & EMU shape overflows", () => {
  const pptxBuf = buildZipArchive({
    "ppt/presentation.xml": [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`,
      `<p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst>`,
      `<p:sldSz cx="9144000" cy="6858000"/>`,
      `</p:presentation>`,
    ].join(""),
    "ppt/_rels/presentation.xml.rels":
      `<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>`,
    "ppt/slides/_rels/slide1.xml.rels":
      `<Relationships><Relationship Id="rIdN1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>`,
    "ppt/slides/slide1.xml": [
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>`,
      `<p:sp><p:spPr><a:xfrm><a:off x="457200" y="457200"/><a:ext cx="8000000" cy="1000000"/></a:xfrm></p:spPr>`,
      `<p:txBody><a:p><a:r><a:t>Click to add title</a:t></a:r></a:p><a:p><a:r><a:t>Line A</a:t><a:br/><a:t>Line B</a:t></a:r></a:p></p:txBody></p:sp>`,
      `<p:sp><p:spPr><a:xfrm><a:off x="8000000" y="500000"/><a:ext cx="2500000" cy="1000000"/></a:xfrm></p:spPr>`,
      `<p:txBody><a:p><a:r><a:t>Overflowing box beyond right edge</a:t></a:r></a:p></p:txBody></p:sp>`,
      `</p:spTree></p:cSld></p:sld>`,
    ].join(""),
    "ppt/notesSlides/notesSlide1.xml": [
      `<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>`,
      `<p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>1</a:t></a:r></a:p></p:txBody></p:sp>`,
      `<p:sp><p:txBody><a:p><a:r><a:t>Here are the speaker notes: pause for questions.</a:t></a:r></a:p></p:txBody></p:sp>`,
      `</p:spTree></p:cSld></p:notes>`,
    ].join(""),
    "ppt/slides/slide2.xml": [
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>`,
      `<p:sp><p:spPr><a:xfrm><a:off x="-200000" y="457200"/><a:ext cx="4000000" cy="1000000"/></a:xfrm></p:spPr>`,
      `<p:txBody><a:p><a:r><a:t>\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u6807\u9898</a:t></a:r></a:p></p:txBody></p:sp>`,
      `</p:spTree></p:cSld></p:sld>`,
    ].join(""),
  });

  const doc = parseDocumentBuffer(pptxBuf, "deck.pptx", "pptx");
  assert.equal(doc.ooxmlSignals, doc.artifacts.ooxmlSignals);

  const noteSegs = doc.segments.filter((s) => s.meta?.isSpeakerNote === true);
  assert.equal(noteSegs.length, 1);
  assert.equal(noteSegs[0].id, "S1-N1");
  assert.equal(noteSegs[0].meta.slideIndex, 1);
  assert.equal(noteSegs[0].locator.display, "[S1-N1]");
  assert.match(noteSegs[0].text, /Here are the speaker notes/);

  assert.ok(doc.paragraphs.some((p) => p.text === "Line A\nLine B"));

  assert.equal(doc.ooxmlSignals.unreplacedPlaceholders.length, 2);
  assert.equal(doc.ooxmlSignals.unreplacedPlaceholders[0].slideIndex, 1);
  assert.equal(doc.ooxmlSignals.unreplacedPlaceholders[0].text, "Click to add title");
  assert.equal(doc.ooxmlSignals.unreplacedPlaceholders[1].slideIndex, 2);
  assert.equal(doc.ooxmlSignals.unreplacedPlaceholders[1].text, "\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u6807\u9898");

  assert.equal(doc.ooxmlSignals.shapeOverflows.length, 2);
  assert.equal(doc.ooxmlSignals.shapeOverflows[0].slideIndex, 1);
  assert.match(doc.ooxmlSignals.shapeOverflows[0].reason, /right edge overflow/);
  assert.equal(doc.ooxmlSignals.shapeOverflows[1].slideIndex, 2);
  assert.match(doc.ooxmlSignals.shapeOverflows[1].reason, /left edge overflow/);
});

test("HTML parser extracts leaf <section>, mixed inline <div>, JSON payloads, data-en/data-zh attrs, lowCoverageWarning, and rawSource (Specimen 2)", () => {
  const wechatHtml =
    "<html><body><section>\u503c\u5f97\u6ce8\u610f\u7684\u662f\uff0c\u672c\u9879\u76ee\u5c1a\u672a\u5b8c\u6210[\u5f85\u8865\u5145]\u3002</section><div>Click <a href=\"https://example.com\">here</a> for [TODO] details.</div></body></html>";
  const wDoc = parseDocumentText(wechatHtml, "wechat.html", "html");
  assert.equal(wDoc.rawSource, wechatHtml);
  const wTexts = wDoc.segments.map((s) => s.text);
  assert.ok(wTexts.some((t) => t.includes("[\u5f85\u8865\u5145]")));
  assert.ok(wTexts.some((t) => t === "Click here for [TODO] details."));
  assert.equal(
    wTexts.filter((t) => t === "here").length,
    0,
    "Inline <a> child inside emitted <div> must not be double-emitted",
  );

  // Specimen 2: Embedded application/json + data-en / data-zh
  const dashHtml = [
    "<!doctype html><html lang=\"zh-CN\"><body>",
    "<h1 data-en=\"It is worth noting that this is not just a dashboard \u2014 it is a revolution.\" data-zh=\"\u5468\u5ea6\u8fd0\u884c\u6458\u8981\u62a5\u544a\">\u9879\u76ee\u770b\u677f</h1>",
    "<script type=\"application/json\" id=\"page-data\">",
    JSON.stringify({
      id: "page-data",
      color: "#8b5cf6",
      url: "https://example.com/api",
      summary: "[TODO: replace metrics] \u4e8c\u671f\u5c06\u5168\u9762\u8d4b\u80fd\u4e09\u5927\u6293\u624b\uff0c\u6253\u9020\u6838\u5fc3\u5e95\u5ea7\u4e0e\u95ed\u73af\u52bf\u80fd\u3002",
    }),
    "</script>",
    "</body></html>",
  ].join("\n");
  const dDoc = parseDocumentText(dashHtml, "dashboard.html", "html");
  const jsonSeg = dDoc.segments.find((s) => s.meta?.source === "json");
  assert.ok(jsonSeg, "Should extract prose from <script type=\"application/json\">");
  assert.ok(jsonSeg.text.includes("[TODO: replace metrics]"));
  assert.equal(
    dDoc.segments.some((s) => s.text === "page-data" || s.text === "#8b5cf6" || s.text === "https://example.com/api"),
    false,
    "Must skip IDs, hex colors, and URLs in JSON payloads",
  );

  const attrEn = dDoc.segments.find((s) => s.meta?.source === "attr" && s.meta?.langHint === "en");
  assert.ok(attrEn && attrEn.text.includes("not just a dashboard"));
  const attrZh = dDoc.segments.find((s) => s.meta?.source === "attr" && s.meta?.langHint === "zh");
  assert.ok(attrZh && attrZh.text.includes("\u5468\u5ea6\u8fd0\u884c\u6458\u8981"));
  assert.equal(dDoc.lowCoverageWarning, undefined);

  // Low-coverage JS-hydrated SPA (> 20KB raw, < 200 extracted prose chars)
  const spaHtml = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script>${"const x=1;\n".repeat(2200)}</script></body></html>`;
  const spaDoc = parseDocumentText(spaHtml, "spa.html", "html");
  assert.ok(spaDoc.lowCoverageWarning && spaDoc.lowCoverageWarning.includes("Low prose coverage"));

  // rawSource on Markdown & CSS
  const md = "# Title\n\nPlain body.\n";
  assert.equal(parseDocumentText(md, "note.md", "md").rawSource, md);
  const css = ".card { color: #111; }\n";
  assert.equal(parseDocumentText(css, "app.css", "css").rawSource, css);
});

test("HTML links and uiSignals provide 1-based line numbers, hydrated anchor flags, disabled button metadata, and new UI signals (Specimen 3)", () => {
  const html = [
    "<!doctype html><html><body>", // 1
    "<a href=\"#\">Read the full security report</a>", // 2
    "<a class=\"mono\" id=\"release-version-link\" href=\"#\"></a>", // 3
    "<a data-bind=\"doc\" href=\"#\"></a>", // 4
    "<button type=\"button\" class=\"btn-primary\" disabled>Create repair ticket</button>", // 5
    "<button type=\"button\" id=\"modal-submit\" hidden disabled>Submit hidden</button>", // 6
    "<button type=\"button\" data-allow-disabled=\"in-flight\" disabled>Saving...</button>", // 7
    "<button type=\"button\" aria-disabled=\"true\" title=\"Attach a photo first\">Submit</button>", // 8
    "<h1 class=\"bg-gradient-to-r from-indigo-500 to-pink-500 bg-clip-text text-transparent\">Hero Title</h1>", // 9
    "<span class=\"uppercase tracking-wider text-xs\">FEATURES</span><h2>Fast Engine</h2>", // 10
    "<time class=\"uppercase tracking-wider text-xs\">2026-12-01</time><h2>Release Date</h2>", // 11
    "<span class=\"uppercase tracking-wider text-xs\">Section 2.1</span><h3>Architecture</h3>", // 12
    "<figcaption class=\"uppercase tracking-wider text-xs\">CAPTION</figcaption><h3>Figure</h3>", // 13
    "<img src=\"https://placehold.co/600x400\" alt=\"demo\" />", // 14
    "<img src=\"\" alt=\"empty\" />", // 15
    "<img src=\"/assets/real-photo.webp\" alt=\"real\" />", // 16
    "<form onsubmit=\"event.preventDefault(); alert('Thank you for subscribing!');\"><input type=\"email\" /><button type=\"submit\">Join</button></form>", // 17
    "</body></html>", // 18
  ].join("\n");

  const doc = parseDocumentText(html, "ui.html", "html");
  assert.equal(doc.links, doc.artifacts.links);
  assert.equal(doc.uiSignals, doc.artifacts.uiSignals);

  // Links: isEmptyHydratedAnchor
  assert.equal(doc.links.length, 3);
  assert.equal(Boolean(doc.links[0].isEmptyHydratedAnchor), false);
  assert.equal(doc.links[1].isEmptyHydratedAnchor, true);
  assert.equal(doc.links[2].isEmptyHydratedAnchor, true);

  // Disabled buttons + line numbers + flags
  const ui = doc.uiSignals;
  assert.equal(ui.disabledButtonsWithoutTitle.length, 1);
  assert.equal(ui.disabledButtonsWithoutTitle[0].line, 5);
  assert.match(ui.disabledButtonsWithoutTitle[0].text, /Create repair ticket/);

  assert.equal(ui.disabledButtons.length, 4);
  assert.equal(ui.disabledButtons[0].line, 5);
  assert.equal(ui.disabledButtons[0].isHidden, false);
  assert.equal(ui.disabledButtons[0].allowDisabled, false);
  assert.equal(ui.disabledButtons[0].hasAriaDisabledWithTitle, false);

  assert.equal(ui.disabledButtons[1].line, 6);
  assert.equal(ui.disabledButtons[1].isHidden, true);

  assert.equal(ui.disabledButtons[2].line, 7);
  assert.equal(ui.disabledButtons[2].allowDisabled, true);

  assert.equal(ui.disabledButtons[3].line, 8);
  assert.equal(ui.disabledButtons[3].hasAriaDisabledWithTitle, true);

  // Gradient headlines + neon gradient line numbers
  assert.equal(ui.gradientHeadlines.length, 1);
  assert.equal(ui.gradientHeadlines[0].line, 9);
  assert.equal(ui.purplePinkGradients[0].line, 9);

  // Eyebrow kickers with exemptions (<time>, <figcaption>, Section 2.1 exempted)
  assert.equal(ui.eyebrowKickers.length, 1);
  assert.equal(ui.eyebrowKickers[0].text, "FEATURES");
  assert.equal(ui.eyebrowKickers[0].line, 10);

  // Placeholder media
  assert.equal(ui.placeholderMedia.length, 2);
  assert.equal(ui.placeholderMedia[0].line, 14);
  assert.equal(ui.placeholderMedia[0].reason, "placeholder-service");
  assert.equal(ui.placeholderMedia[1].line, 15);
  assert.equal(ui.placeholderMedia[1].reason, "empty-src");

  // Fake form submit
  assert.equal(ui.fakeFormSubmits.length, 1);
  assert.equal(ui.fakeFormSubmits[0].line, 17);

  // Real form with fetch() must NOT trigger fakeFormSubmits
  const realFormHtml =
    "<html><body><form onsubmit=\"event.preventDefault(); fetch('/api/join').then(() => alert('Thank you'));\"><button type=\"submit\">Join</button></form></body></html>";
  assert.equal(parseDocumentText(realFormHtml, "real.html", "html").uiSignals.fakeFormSubmits.length, 0);
});
