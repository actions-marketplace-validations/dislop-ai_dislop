import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { runCli } from "../src/cli-main.mjs";
import { DislopConfigError } from "../src/kernel/config.mjs";
import {
  decodeXmlEntities,
  parseDocumentBuffer,
  parseDocumentText,
} from "../src/kernel/document-model.mjs";
import { verifyBaselineFacts, verifyDocumentRevision } from "../src/kernel/fact-gate.mjs";
import {
  buildZipArchive,
  inspectPdfBuffer,
  normalizePdfGlyphSpacing,
  readZipArchive,
} from "../src/kernel/ooxml-binary.mjs";
import { resolveActivePacks, runDeterministicPackChecks } from "../src/kernel/pack-loader.mjs";
import { applyPatchesToOoxmlBufferDetailed } from "../src/kernel/patcher.mjs";
import {
  extractInlineSuppressionDirectives,
  finalizeReportItems,
  runDocumentPipeline,
} from "../src/kernel/pipeline.mjs";
import { scanRecentBashDeliverables } from "../src/commands/hook.mjs";
import { handleMcpJsonRpcRequest } from "../src/mcp/stdio-server.mjs";
import { formatSarifReports } from "../src/runners/reporters.mjs";

function makeIo({ cwd, cfgDir, stdinText = null } = {}) {
  let out = "";
  let err = "";
  return {
    cwd,
    env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir, DISLOP_TEST_MODE: "1" },
    stdinText,
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (c) => { out += String(c); } },
    stderr: { isTTY: false, write: (c) => { err += String(c); } },
    getStdout: () => out,
    getStderr: () => err,
  };
}

test("P0-01/02/03: PPTX sldNum ordinal safety + quote verification, EN chatbot-artifact, and ZH hollow-transition safe-delete guards", async () => {
  // P0-01: PPTX notesSlide with <p:ph type="sldNum"/> before speaker note text
  const pptxBuf = buildZipArchive({
    "ppt/presentation.xml":
      '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
    "ppt/slides/slide1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Q4 Latency</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    "ppt/notesSlides/notesSlide1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>' +
      '<p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>1234567</a:t></a:r></a:p></p:txBody></p:sp>' +
      '<p:sp><p:txBody><a:p><a:r><a:t>Sure!</a:t></a:r></a:p></p:txBody></p:sp>' +
      "</p:spTree></p:cSld></p:notes>",
  });

  const doc = parseDocumentBuffer(pptxBuf, "deck.pptx", "pptx");
  const noteSeg = doc.segments.find((s) => s.meta?.isSpeakerNote);
  assert.ok(noteSeg);
  assert.equal(noteSeg.text, "Sure!");
  assert.equal(noteSeg.locator.paragraphOrd, 1);

  const patched = applyPatchesToOoxmlBufferDetailed(pptxBuf, doc, [
    { targetId: noteSeg.id, originalQuote: "Sure!", replacement: "" },
  ]);
  assert.equal(patched.appliedIndices.size, 1);
  const { xmlEntries } = readZipArchive(patched.buffer);
  assert.ok(xmlEntries["ppt/notesSlides/notesSlide1.xml"].includes("1234567"), "Slide number must stay untouched");
  assert.equal(xmlEntries["ppt/notesSlides/notesSlide1.xml"].includes("Sure!"), false, "Speaker note wrapper deleted");

  // Quote-mismatch guard declines patching wrong text
  const mismatch = applyPatchesToOoxmlBufferDetailed(pptxBuf, doc, [
    { targetId: noteSeg.id, originalQuote: "Different text", replacement: "" },
  ]);
  assert.equal(mismatch.appliedIndices.size, 0);

  // P0-02: EN chatbot-artifact never auto-deletes operational work instructions
  const enWork = parseDocumentText("Let me know if you need anything else from procurement.", "mail.md", "md");
  const enPacks = await resolveActivePacks(enWork);
  const enWorkItems = await runDeterministicPackChecks(enWork, enPacks);
  assert.equal(enWorkItems.some((i) => i.ruleId === "en/core/artifact-qa/chatbot-artifact"), false);

  const enCloser = parseDocumentText("Let me know if you need anything else!", "mail2.md", "md");
  const enCloserItems = await runDeterministicPackChecks(enCloser, await resolveActivePacks(enCloser));
  assert.ok(enCloserItems.some((i) => i.ruleId === "en/core/artifact-qa/chatbot-artifact" && i.fixSafety === "safe"));

  // P0-03: ZH hollow-transition never auto-deletes substantive claims
  const zhSubstantive = parseDocumentText("在全球供应链重组浪潮下，确保急救药品稳定供应至关重要。", "ops.md", "md");
  const zhSubItems = await runDeterministicPackChecks(zhSubstantive, await resolveActivePacks(zhSubstantive));
  assert.equal(zhSubItems.some((i) => i.fixSafety === "safe" && i.actionType === "delete"), false);
});

test("P1-01 & P1-02 & P2-13: Genre dedup kind-safety, inline waivers (leading comment, <script>, same-line, -- comments, --level)", async () => {
  // P1-01: Genre Suggestion must NOT suppress core Defect
  const dummyDoc = parseDocumentText("Sample text.", "a.md", "md");
  const finalized = finalizeReportItems(
    [
      {
        kind: "defect",
        severity: "error",
        pack: "en/core/artifact-qa",
        ruleId: "en/core/artifact-qa/shared-rule",
        targetId: "P1-S1",
        line: 1,
        originalQuote: "first",
        reason: "core error",
      },
      {
        kind: "suggestion",
        priority: "hint",
        pack: "en/genre/essay",
        ruleId: "en/genre/essay/shared-rule",
        targetId: "P1-S1",
        line: 1,
        originalQuote: "second",
        reason: "genre hint",
      },
    ],
    dummyDoc,
  );
  assert.equal(finalized.filter((i) => i.kind === "defect").length, 1);

  // P1-02a: Leading comment only masks comment chars, NOT trailing [TODO]
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-r3-waiver-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  try {
    const mdLeading = path.join(root, "leading.md");
    fs.writeFileSync(mdLeading, "<!-- dislop-ignore raw-markdown-leak --> Read [TODO].\n", "utf8");
    const ioLead = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", mdLeading, "--no-llm", "--json"], ioLead), 1);
    const leadRep = JSON.parse(ioLead.getStdout());
    assert.ok(leadRep.items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

    // P1-02b: HTML <script> string must NOT act as suppression directive
    const htmlScript = path.join(root, "script-waiver.html");
    fs.writeFileSync(
      htmlScript,
      '<p>[TODO]</p><script>const x = "<!-- dislop-ignore-next-line unfilled-placeholder -->";</script>\n',
      "utf8",
    );
    const ioHtml = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", htmlScript, "--no-llm", "--json"], ioHtml), 1);
    assert.ok(JSON.parse(ioHtml.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

    // P1-02c: Same-line unscoped waiver suppresses current line and reports 0 unused ignores
    const mdSame = path.join(root, "same.md");
    fs.writeFileSync(mdSame, "Certainly! Here is your draft. <!-- dislop-ignore -->\n", "utf8");
    const ioSame = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", mdSame, "--no-llm", "--report-unused-ignores", "--json"], ioSame), 0);
    const sameRep = JSON.parse(ioSame.getStdout());
    assert.equal(sameRep.items.length, 0);

    // P2-13: `-- reason` comment ignored in rule list AND `--report-unused-ignores` survives `--level moderate`
    const dirs = extractInlineSuppressionDirectives("<!-- dislop-disable-next-line -- temp waiver -->\nClean line.\n", "md");
    assert.deepEqual(dirs[0].targetRules, []);

    const mdStale = path.join(root, "stale.md");
    fs.writeFileSync(mdStale, "<!-- dislop-disable-next-line -- temp waiver -->\nLatency stayed at 12ms.\n", "utf8");
    const ioStale = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", mdStale, "--no-llm", "--level", "moderate", "--report-unused-ignores", "--json"], ioStale),
      0,
    );
    assert.ok(JSON.parse(ioStale.getStdout()).items.some((i) => i.ruleId === "dislop/unused-ignore-directive"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("P1-03 & P1-04 & Verify: Fact Gate token boundaries, prerelease dots, CJK paths, signed pairs, href/mailto, ZH polarity/negation/bounds", () => {
  // P1-03 substring bypasses closed
  assert.equal(verifyBaselineFacts("Pin v1.2.0 now.", "Pin v1.2.0-beta.1 now.").ok, false);
  assert.equal(verifyBaselineFacts("Edit src/app.js today.", "Edit src/app.json today.").ok, false);
  assert.equal(verifyBaselineFacts("Read docs/readme.md now.", "Read docs/readme.md.old now.").ok, false);
  assert.equal(verifyBaselineFacts("Call parseDoc safely.", "Call parseDocument safely.").ok, false);
  assert.equal(verifyBaselineFacts("Tune max_retries to 3.", "Tune max_retries_new to 3.").ok, false);
  assert.equal(verifyBaselineFacts("Use ^1.2.3-rc.1 here.", "Use ~1.2.3-rc.1 here.").ok, false);
  assert.equal(verifyBaselineFacts("Pass --dry-run first.", "Pass --force first.").ok, false);

  // Prerelease trailing-dot FP fixed
  assert.equal(verifyBaselineFacts("Upgrade to v1.2.3-rc.1.", "We upgraded to v1.2.3-rc.1 yesterday.").ok, true);

  // Semver bump does not emit noisy `dropped number(s): 2.0`
  const bump = verifyBaselineFacts("Release v1.2.0.", "Release v1.2.1.");
  assert.equal(bump.ok, false);
  assert.ok(bump.reasons.some((r) => r.includes("dropped semver(s): v1.2.0")));
  assert.equal(bump.reasons.some((r) => r.includes("dropped number(s): 2.0")), false);

  // CJK path boundaries
  assert.equal(verifyBaselineFacts("修改src/kernel/fact-gate.mjs，然后运行测试。", "修改了文件，然后运行测试。").ok, false);

  // P1-04 signed pairs, negative numbers, HTML href, mailto:
  assert.equal(verifyBaselineFacts("Set 10 ms and 20 MB.", "Set 20 ms and 10 MB.").ok, false);
  assert.equal(verifyBaselineFacts("Use -4 C.", "Use 4 C.").ok, false);
  assert.equal(
    verifyBaselineFacts('<a href="https://example.com/a">Link</a>', '<a href="https://example.com/b">Link</a>').ok,
    false,
  );
  assert.equal(verifyBaselineFacts("Contact mailto:ops@example.com", "Contact mailto:evil@example.com").ok, false);

  // ZH polarity (`升高`), ZH negation (`未中断`), ZH bound qualifier (`最多` / `至少`)
  const zhFlip = verifyDocumentRevision("耗时降低了 64%，且未中断。", "耗时升高了 64%，且中断了。");
  assert.equal(zhFlip.ok, false);
  assert.ok(zhFlip.regressions.some((r) => r.id === "polarity-zh-trend-flipped"));
  assert.ok(zhFlip.regressions.some((r) => r.id === "polarity-zh-negation-dropped"));

  const zhBound = verifyDocumentRevision("最多降低 64%，至少缩短 3 倍。", "降低 64%，缩短 3 倍。");
  assert.equal(zhBound.ok, false);
  assert.ok(zhBound.regressions.some((r) => r.id === "bound-zh-qualifier-dropped"));
});

test("P1-05/06/07 & P2-01/02: PDF indirect /Length, incremental /Root, /Encrypt metadata FP, glyph-spacing precision, and strict ZIP CRC/truncation", () => {
  // P1-05: Indirect /Length N 0 R stream containing literal "endstream" inside compressed payload + decode error warning
  const streamPayload = deflateSync(Buffer.from("BT /F1 12 Tf 72 720 Td (Hello Indirect Length) Tj ET", "latin1"));
  const pdfIndirect = Buffer.concat([
    Buffer.from(
      "%PDF-1.4\n" +
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n" +
        "5 0 obj << /Producer (Example /Encrypt metadata) >> endobj\n" +
        `6 0 obj ${streamPayload.length} endobj\n` +
        "4 0 obj << /Filter /FlateDecode /Length 6 0 R >> stream\n",
      "latin1",
    ),
    streamPayload,
    Buffer.from("\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1"),
  ]);
  const parsedPdf = inspectPdfBuffer(pdfIndirect);
  assert.equal(parsedPdf.encrypted, false, "Producer metadata mentioning /Encrypt must not mark PDF as encrypted");
  assert.match(parsedPdf.extractedText, /Hello Indirect Length/);

  // Corrupted FlateDecode surfaces lowCoverageWarning
  const corruptPdf = Buffer.from(
    "%PDF-1.4\n" +
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n" +
      "4 0 obj << /Filter /FlateDecode /Length 8 >> stream\nnotflate\nendstream endobj\n" +
      "trailer << /Root 1 0 R >>\n%%EOF\n",
    "latin1",
  );
  const corruptDoc = parseDocumentBuffer(corruptPdf, "bad.pdf", "pdf");
  assert.ok(corruptDoc.lowCoverageWarning && corruptDoc.lowCoverageWarning.includes("PDF stream decode warning"));

  // P1-06: Incremental PDF prefers final trailer /Root
  const incPdf = Buffer.from(
    "%PDF-1.4\n" +
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n" +
      "4 0 obj << /Length 42 >> stream\nBT /F1 12 Tf 72 720 Td (Stale Page) Tj ET\nendstream endobj\n" +
      "trailer << /Root 1 0 R >>\n" +
      "10 0 obj << /Type /Catalog /Pages 11 0 R >> endobj\n" +
      "11 0 obj << /Type /Pages /Kids [12 0 R] /Count 1 >> endobj\n" +
      "12 0 obj << /Type /Page /Parent 11 0 R /MediaBox [0 0 612 792] /Contents 13 0 R >> endobj\n" +
      "13 0 obj << /Length 43 >> stream\nBT /F1 12 Tf 72 720 Td (Latest Page) Tj ET\nendstream endobj\n" +
      "trailer << /Root 10 0 R >>\n%%EOF\n",
    "latin1",
  );
  const incInfo = inspectPdfBuffer(incPdf);
  assert.match(incInfo.extractedText, /Latest Page/);
  assert.equal(incInfo.extractedText.includes("Stale Page"), false);

  // P1-07: ZIP CRC32 tamper rejected
  const validZip = buildZipArchive({ "word/document.xml": "<w:document/>" });
  const badCrcZip = Buffer.from(validZip);
  const cdSigIdx = badCrcZip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  badCrcZip[cdSigIdx + 16] ^= 0xff;
  assert.throws(() => readZipArchive(badCrcZip), /CRC32 checksum mismatch/);

  // P2-01: PDF glyph-spacing preserves real short English words & sequences while fixing Chrome splits
  assert.equal(normalizePdfGlyphSpacing("x in a or b"), "x in a or b");
  assert.equal(normalizePdfGlyphSpacing("I am a B C student"), "I am a B C student");
  assert.equal(normalizePdfGlyphSpacing("Step 1: a b c d"), "Step 1: a b c d");
  assert.equal(normalizePdfGlyphSpacing("Row values: 1 2 3 4 5"), "Row values: 1 2 3 4 5");
  assert.equal(normalizePdfGlyphSpacing("P le a s e  d o n ' t  f o r w a r d ."), "Please don't forward.");
});

test("P1-08/09/10/11/15 & Wild-OSS / Real-Deliverable fixes: HTML/TSX scanner, data-src/SVG, DOCX Code/quotes, BOM, bilingual HTML, eyebrow, local-path-leak, Bootstrap links, wechat-im ranges, PPTX nested groups", async () => {
  // P1-15: Out-of-range numeric entity never throws RangeError
  assert.equal(decodeXmlEntities("Hello &#99999999; &#x110000;"), "Hello \uFFFD \uFFFD");

  // UTF-8 BOM frontmatter stripped cleanly
  const bomDoc = parseDocumentText("\uFEFF---\r\ntitle: Spec\r\n---\r\nLatency dropped to 18ms.\r\n", "bom.md", "md");
  assert.equal(bomDoc.segments.length, 1);
  assert.equal(bomDoc.segments[0].text, "Latency dropped to 18ms.");

  // P1-08: Mixed direct text, commented nested tag, and inline <script> exclusion
  const mixedDoc = parseDocumentText(
    '<section>Direct [TODO]<div>Child.</div>Trailing [FIXME]</section><section>Keep [TBD]. <!-- <div>example</div> --></section><div>Public text.<script>const hidden = "[TODO]";</script></div>',
    "mix.html",
    "html",
  );
  const mixedFindings = await runDeterministicPackChecks(mixedDoc, await resolveActivePacks(mixedDoc));
  const placeholders = mixedFindings
    .filter((f) => f.ruleId === "common/core/artifact-qa/unfilled-placeholder")
    .map((f) => f.originalQuote);
  assert.ok(placeholders.includes("[TODO]"));
  assert.ok(placeholders.includes("[FIXME]"));
  assert.ok(placeholders.includes("[TBD]"));
  assert.equal(placeholders.filter((q) => q === "[TODO]").length, 1, "Script [TODO] must not be flagged");

  // P1-09 & P1-10: TSX arrow props, template literals, data-src="", SVG <rect>
  const tsxCode = [
    "export function Demo() {",
    "  const tpl = `<p>[TODO]</p>`;",
    '  return (<div>',
    '    <form onSubmit={(e) => { e.preventDefault(); setMsg("Thank you!"); }} action="/api/subscribe"><button type="submit">Go</button></form>',
    '    <p onClick={() => log(1)} data-dislop-ignore>Certainly! Here is your draft.</p>',
    '    <a onClick={(e) => track(e)} href="file:///Users/jchen/secret.html">Docs</a>',
    '    <img data-src="" src="/actual.png" alt="ok" />',
    '    <img src="data:image/svg+xml,%3Csvg%3E%3Crect width=\'10\' height=\'10\'/%3E%3C/svg%3E" alt="badge" />',
    "  </div>);",
    "}",
  ].join("\n");
  const tsxDoc = parseDocumentText(tsxCode, "Demo.tsx", "tsx");
  const tsxFindings = await runDeterministicPackChecks(tsxDoc, await resolveActivePacks(tsxDoc));
  assert.equal(tsxFindings.some((f) => f.ruleId === "common/modality/web-ui/fake-form-submit"), false);
  assert.equal(tsxFindings.some((f) => f.ruleId === "common/modality/web-ui/placeholder-media-src"), false);
  assert.equal(tsxFindings.some((f) => f.ruleId === "en/core/artifact-qa/chatbot-artifact"), false);
  assert.equal(tsxFindings.some((f) => f.ruleId === "common/core/artifact-qa/unfilled-placeholder"), false);
  assert.ok(tsxFindings.some((f) => f.ruleId === "common/core/artifact-qa/local-path-leak"));

  // P1-11: DOCX Code style & quoted Error! prose exempt
  const cleanDocxBuf = buildZipArchive({
    "word/document.xml":
      '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>| --- | --- |</w:t></w:r></w:p>' +
      '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>```js</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>If Word prints “Error! Reference source not found.”, update the field.</w:t></w:r></w:p>' +
      "</w:body></w:document>",
  });
  const cleanDocx = parseDocumentBuffer(cleanDocxBuf, "guide.docx", "docx");
  const cleanDocxFindings = await runDeterministicPackChecks(cleanDocx, await resolveActivePacks(cleanDocx));
  assert.equal(cleanDocxFindings.length, 0, JSON.stringify(cleanDocxFindings));

  // Wild-OSS FPs: local-path-leak on https://.../home/ + inline code + placeholder usernames; Bootstrap interactive href="#"
  const ossMd = parseDocumentText(
    "See https://github.com/tinted-theming/home/blob/main/styling.md and `/home/alice/.local/share` and C:\\Users\\username\\AppData\\Local.\n",
    "oss.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(ossMd, await resolveActivePacks(ossMd))).length, 0);

  const bsHtml = parseDocumentText(
    '<a href="#" role="button" data-bs-toggle="dropdown">Theme</a><a href="#" onclick="setTheme(\'light\')">Light</a>',
    "nav.html",
    "html",
  );
  assert.equal(
    (await runDeterministicPackChecks(bsHtml, await resolveActivePacks(bsHtml))).some(
      (f) => f.ruleId === "common/core/artifact-qa/placeholder-dead-link",
    ),
    false,
  );

  // Eyebrow ZH & hidden exemption
  const zhAdminHtml = parseDocumentText(
    [
      '<section class="view"><p class="eyebrow">系统设置</p><h1>配置</h1></section>',
      '<section class="view" hidden><p class="eyebrow">ARCHITECTURE</p><h2>架构</h2></section>',
      '<section class="view" hidden><p class="eyebrow">BENCHMARKS</p><h2>基准</h2></section>',
      '<section class="view" hidden><p class="eyebrow">SECURITY</p><h2>安全</h2></section>',
    ].join("\n"),
    "admin.html",
    "html",
  );
  assert.equal(
    (await runDeterministicPackChecks(zhAdminHtml, await resolveActivePacks(zhAdminHtml))).some(
      (f) => f.ruleId === "common/modality/web-ui/eyebrow-kicker-spam",
    ),
    false,
  );

  // Bilingual HTML auto-lang mounts BOTH zh and en
  const biHtml =
    '<!doctype html><html lang="zh-CN"><body>' +
    '<h1 data-en="It is worth noting that this is not just a tool — it is a revolution.">项目概览</h1>' +
    "<p>本周系统运行稳定，平均响应时间降至 180 毫秒。</p>" +
    "</body></html>";
  const biRes = await runDocumentPipeline({
    filePath: "page.html",
    textContent: biHtml,
    config: { noLlm: true, routing: "local", rules: {}, overrides: [], extraPacks: [], extraPackSpecs: [] },
    route: null,
  });
  assert.deepEqual(biRes.report.languages, ["zh", "en"]);
  assert.ok(biRes.report.items.some((i) => i.ruleId === "en/core/prose/throat-clearing"));

  // P2: wechat-im Chinese ranges exempt; zh/genre/essay ordered tricolon caught
  const wcRange = parseDocumentText("周三～周五我们把样本发过去，下午2点～4点可以对齐一下。", "chat.md", "md");
  const wcPacks = await resolveActivePacks(wcRange, { languages: ["zh"], genres: ["wechat-im"] });
  assert.equal((await runDeterministicPackChecks(wcRange, wcPacks)).length, 0);

  const orderedTri = parseDocumentText(
    "首先，我们要构建统一的底座；其次，我们要打通全链路闭环；最后，我们要实现降维打击式的体验跃升。",
    "mp.md",
    "md",
  );
  const essayPacks = await resolveActivePacks(orderedTri, { languages: ["zh"], genres: ["essay"] });
  assert.ok(
    (await runDeterministicPackChecks(orderedTri, essayPacks)).some(
      (i) => i.ruleId === "zh/genre/essay/semicolon-tricolon",
    ),
  );

  // P2: PPTX nested <p:grpSp> and 90°-rotated shape do not emit false overflow
  const pptxRotBuf = buildZipArchive({
    "ppt/presentation.xml":
      '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldSz cx="1000" cy="1600"/></p:presentation>',
    "ppt/slides/slide1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>' +
      '<p:grpSp><p:grpSp><p:sp><p:txBody><a:p><a:r><a:t>Inner</a:t></a:r></a:p></p:txBody></p:sp></p:grpSp>' +
      '<p:sp><p:spPr><a:xfrm><a:off x="99999" y="0"/><a:ext cx="500" cy="500"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>Grouped Child</a:t></a:r></a:p></p:txBody></p:sp></p:grpSp>' +
      '<p:sp><p:spPr><a:xfrm rot="5400000"><a:off x="-100" y="700"/><a:ext cx="1200" cy="200"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>Rotated</a:t></a:r></a:p></p:txBody></p:sp>' +
      "</p:spTree></p:cSld></p:sld>",
  });
  const pptxRotDoc = parseDocumentBuffer(pptxRotBuf, "rot.pptx", "pptx");
  assert.equal(pptxRotDoc.ooxmlSignals.shapeOverflows.length, 0);
});

test("P1-12/13/14 & init --hooks: macOS /var symlink ignore safety, read-only Bash skip, init validation/sync Claude hook, SARIF URI encoding, and MCP ignored file guard", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-r3-ops-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  try {
    // P1-12a: scanRecentBashDeliverables respects .private/** even under macOS /var symlink
    const privDir = path.join(root, ".private");
    fs.mkdirSync(privDir, { recursive: true });
    fs.writeFileSync(path.join(privDir, "secret.md"), "Secret [TODO] note.\n", "utf8");
    const scanned = scanRecentBashDeliverables(root, {
      ignorePatterns: [".private/**"],
      projectRoot: root,
    });
    assert.equal(scanned.length, 0, `Expected .private/** ignored, got ${JSON.stringify(scanned)}`);

    // P1-12b: Read-only Bash command (`git status` / `ls`) does not block on recently touched dirty file
    fs.writeFileSync(path.join(root, "dirty.md"), "Draft [TODO] item.\n", "utf8");
    const ioRoBash = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git status" } }),
    });
    assert.equal(await runCli(["hook"], ioRoBash), 0);

    // P2-08 & P2-09: `init --hooks` rejects invalid `--fail-on` / `--mode`, defaults to synchronous Stop hook, and emits synchronous Claude Bash hook under `--mode post-tool`
    const ioBadInit = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--fail-on", "bogus; echo pwned", "--dry-run"], ioBadInit), 2);
    const ioBadMode = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--mode", "bogus", "--dry-run"], ioBadMode), 2);
    const ioGoodStop = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--dry-run"], ioGoodStop), 0);
    const claudeStopTpl = JSON.parse(ioGoodStop.getStdout());
    assert.equal(claudeStopTpl.hooks.Stop.length, 1);
    assert.equal(claudeStopTpl.hooks.PostToolUse, undefined);
    assert.equal(claudeStopTpl.hooks.Stop[0].hooks[0].async, undefined);
    const ioGoodPostTool = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--mode", "post-tool", "--dry-run"], ioGoodPostTool), 0);
    const claudeTpl = JSON.parse(ioGoodPostTool.getStdout());
    const bashHook = claudeTpl.hooks.PostToolUse.find((e) => e.matcher === "Bash");
    assert.equal(bashHook.hooks[0].async, undefined);

    // P1-13: SARIF percent-encodes URIs and clamps negative startLine
    const sarif = JSON.parse(
      formatSarifReports([
        {
          report: {
            file: "docs/release notes #1%.md",
            items: [
              {
                kind: "defect",
                severity: "error",
                ruleId: "common/core/artifact-qa/unfilled-placeholder",
                line: -2,
                originalQuote: "[TODO]",
                reason: "Placeholder",
              },
            ],
          },
        },
      ]),
    );
    const loc = sarif.runs[0].results[0].locations[0].physicalLocation;
    assert.equal(loc.artifactLocation.uri, "docs/release%20notes%20%231%25.md");
    assert.equal(loc.region.startLine, 1);

    // P1-14: MCP dislop_check & dislop_fix_safe do not crash on overrides[].ignore
    fs.mkdirSync(path.join(root, "ignored"), { recursive: true });
    fs.writeFileSync(path.join(root, "ignored", "a.md"), "Draft [TODO].\n", "utf8");
    fs.writeFileSync(
      path.join(root, ".dislop.json"),
      JSON.stringify({ overrides: [{ files: ["ignored/**"], ignore: ["ignored/**"] }] }),
      "utf8",
    );
    const mcpCheck = await handleMcpJsonRpcRequest(
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "dislop_check", arguments: { filePath: "ignored/a.md" } } },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(mcpCheck.result.isError, undefined);
    assert.equal(mcpCheck.result.structuredContent.skippedByIgnore, true);

    const mcpFix = await handleMcpJsonRpcRequest(
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "dislop_fix_safe", arguments: { filePath: "ignored/a.md", dryRun: true } } },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(mcpFix.result.isError, undefined);
    assert.equal(mcpFix.result.structuredContent.skippedByIgnore, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
