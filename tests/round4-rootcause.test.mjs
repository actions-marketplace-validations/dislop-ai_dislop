import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { runCli } from "../src/cli-main.mjs";
import {
  decodeXmlEntities,
  parseDocumentBuffer,
  parseDocumentText,
} from "../src/kernel/document-model.mjs";
import { verifyBaselineFacts, verifyDocumentRevision } from "../src/kernel/fact-gate.mjs";
import {
  buildZipArchive,
  inspectPdfBuffer,
  readZipArchive,
} from "../src/kernel/ooxml-binary.mjs";
import { resolveActivePacks, runDeterministicPackChecks } from "../src/kernel/pack-loader.mjs";
import { applyPatchesToOoxmlBufferDetailed } from "../src/kernel/patcher.mjs";
import { finalizeReportItems } from "../src/kernel/pipeline.mjs";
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

test("P0-R4-01/02/03: EN & ZH safe-delete root-cause bounds + DOCX bookmark preservation", async () => {
  // P0-R4-01: EN operational work sentences must NEVER be auto-deleted
  const enSafeKeep = [
    "Sure! I have the signed invoice.",
    "Here's the updated deployment schedule.",
    "As an AI researcher, I reviewed the protocol.",
    "Would you like me to adjust the insulin dose?",
    "Let me know if you need anything else from procurement.",
  ];
  for (const text of enSafeKeep) {
    const doc = parseDocumentText(text, "work.md", "md");
    const items = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.equal(
      items.some((i) => i.fixSafety === "safe" && i.actionType === "delete"),
      false,
      `Must NOT safe-delete EN work sentence: ${text} -> ${JSON.stringify(items)}`,
    );
  }

  // Genuine context-free AI wrappers still caught as safe delete
  const enTrueSlop = [
    "Certainly! Here is a polished draft of your Q3 database migration postmortem.",
    "Certainly! Here is your Q4 engineering update.",
    "As an AI language model, I cannot access live telemetry.",
    "I hope this helps!",
    "Let me know if you'd like any further adjustments.",
    "Would you like me to refine the tone of this draft?",
  ];
  for (const text of enTrueSlop) {
    const doc = parseDocumentText(text, "slop.md", "md");
    const items = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.ok(
      items.some((i) => i.ruleId === "en/core/artifact-qa/chatbot-artifact" && i.fixSafety === "safe"),
      `Expected safe chatbot-artifact on: ${text}`,
    );
  }

  // P0-R4-02: ZH substantive sentences must NEVER be safe-deleted
  const zhSafeKeep = [
    "展望未来，我们将继续为急救中心提供药品。",
    "在当今医药改革的背景下，这一举措具有明确的法律依据。",
    "随着远程诊疗的日益普及，保护患者隐私已成为必然趋势。",
    "在全球供应链重组浪潮下，确保急救药品稳定供应至关重要。",
  ];
  for (const text of zhSafeKeep) {
    const doc = parseDocumentText(text, "ops.md", "md");
    const items = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.equal(
      items.some((i) => i.fixSafety === "safe" && i.actionType === "delete"),
      false,
      `Must NOT safe-delete ZH substantive sentence: ${text} -> ${JSON.stringify(items)}`,
    );
  }

  // Pure empty ZH platitudes still caught as safe delete
  const zhPurePlatitudes = [
    "在当今数字化转型加速推进的时代浪潮下，这一举措无疑具有举足轻重的战略意义。",
    "展望未来，我们将继续砥砺前行，构筑更加稳健的数字底座！",
  ];
  for (const text of zhPurePlatitudes) {
    const doc = parseDocumentText(text, "plat.md", "md");
    const items = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.ok(
      items.some((i) => i.ruleId === "zh/core/prose/hollow-transition" && i.fixSafety === "safe"),
      `Expected safe hollow-transition on pure platitude: ${text}`,
    );
  }

  // P0-R4-03: DOCX safe edit preserves <w:bookmarkStart> / <w:bookmarkEnd>
  const docxBuf = buildZipArchive({
    "word/document.xml":
      '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      '<w:p><w:bookmarkStart w:id="0" w:name="sec_summary"/><w:r><w:t>Certainly! </w:t></w:r><w:r><w:t>Latency stayed at 18ms.</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>' +
      "</w:body></w:document>",
  });
  const docxDoc = parseDocumentBuffer(docxBuf, "bookmarks.docx", "docx");
  const patched = applyPatchesToOoxmlBufferDetailed(docxBuf, docxDoc, [
    { targetId: "B1-S1", originalQuote: "Certainly!", replacement: "" },
  ]);
  assert.equal(patched.appliedIndices.size, 1);
  const { xmlEntries } = readZipArchive(patched.buffer);
  assert.ok(xmlEntries["word/document.xml"].includes('w:bookmarkStart w:id="0" w:name="sec_summary"'));
  assert.ok(xmlEntries["word/document.xml"].includes('w:bookmarkEnd w:id="0"'));
  assert.ok(xmlEntries["word/document.xml"].includes("Latency stayed at 18ms."));
});

test("NEW-P1-01/02/03/04/05: PDF incremental stream overwrite, UTF-16 emoji mask safety, CJK commas, code-escaped waivers, and Bash 1>/--output hook safety", async () => {
  // NEW-P1-01: Incremental update replacing indirect-length stream `4 0 obj` with direct-length `4 0 obj`
  const oldStream = deflateSync(Buffer.from("BT /F1 12 Tf 72 720 Td (Earlier page) Tj ET", "latin1"));
  const newStream = deflateSync(Buffer.from("BT /F1 12 Tf 72 720 Td (Current page) Tj ET", "latin1"));
  const pdfIncStream = Buffer.concat([
    Buffer.from(
      "%PDF-1.4\n" +
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n" +
        `7 0 obj ${oldStream.length} endobj\n` +
        "4 0 obj << /Filter /FlateDecode /Length 7 0 R >> stream\n",
      "latin1",
    ),
    oldStream,
    Buffer.from(
      "\nendstream endobj\ntrailer << /Root 1 0 R >>\n" +
        `4 0 obj << /Filter /FlateDecode /Length ${newStream.length} >> stream\n`,
      "latin1",
    ),
    newStream,
    Buffer.from("\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1"),
  ]);
  const incRes = inspectPdfBuffer(pdfIncStream);
  assert.match(incRes.extractedText, /Current page/);
  assert.equal(incRes.extractedText.includes("Earlier page"), false);

  // NEW-P1-02: Emoji surrogate pairs must NOT shift UTF-16 masks or corrupt prose after <script>
  const emojiHtml = parseDocumentText(
    "<div>\u{1F642}<script>const x=1;</script>Complete.</div>",
    "emoji.html",
    "html",
  );
  const emojiJoined = emojiHtml.segments.map((s) => s.text).join(" ");
  assert.ok(emojiJoined.includes("Complete."), `Corrupted emoji HTML extraction: ${emojiJoined}`);
  assert.equal(emojiJoined.includes("omplete.") && !emojiJoined.includes("Complete."), false);

  // NEW-P1-03: Benign CJK comma formatting passes Fact Gate (`1000 万` -> `1,000 万`)
  assert.equal(verifyBaselineFacts("预算 1000 万。", "预算 1,000 万。").ok, true);

  // NEW-P1-04: Unscoped waivers inside Markdown inline code or HTML <script> do NOT hide real defects; `-- comment` next-line waiver DOES suppress
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-r4-waiver-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  try {
    const mdCode = path.join(root, "code-waiver.md");
    fs.writeFileSync(mdCode, "[TODO] `<!-- dislop-ignore -->`\n", "utf8");
    const ioMdCode = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", mdCode, "--no-llm", "--json"], ioMdCode), 1);
    assert.ok(JSON.parse(ioMdCode.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

    const htmlScript = path.join(root, "script-bare.html");
    fs.writeFileSync(htmlScript, '<p>[TODO]</p><script>const x="<!-- dislop-ignore -->";</script>\n', "utf8");
    const ioHtmlScript = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", htmlScript, "--no-llm", "--json"], ioHtmlScript), 1);
    assert.ok(JSON.parse(ioHtmlScript.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

    const mdCommentWaiver = path.join(root, "comment-waiver.md");
    fs.writeFileSync(mdCommentWaiver, "<!-- dislop-disable-next-line -- temp waiver -->\n[TODO]\n", "utf8");
    const ioCW = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", mdCommentWaiver, "--no-llm", "--json"], ioCW), 0);
    assert.equal(JSON.parse(ioCW.getStdout()).items.length, 0);

    // NEW-P1-05: Bash `echo "[TODO]" 1> bad.md` and `git diff --output=dirty.md` are NOT skipped as read-only
    const badMd = path.join(root, "bad.md");
    fs.writeFileSync(badMd, "[TODO]\n", "utf8");
    const ioRedir = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: 'echo "[TODO]" 1> bad.md' } }),
    });
    assert.equal(await runCli(["hook"], ioRedir), 2);

    const ioGitOut = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git diff --output=bad.md" } }),
    });
    assert.equal(await runCli(["hook"], ioGitOut), 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("P1-R4-06..10 & P2 Hygiene: Severity dedup, semver/path boundaries, hybrid PDF /Root, base64 SVG & attr tokenizer, ZIP bounds, and hygiene checks", async () => {
  // P1-R4-06: Genre Defect(warning) must NOT displace Core Defect(error)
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
        originalQuote: "same quote",
        reason: "core error",
      },
      {
        kind: "defect",
        severity: "warning",
        pack: "en/genre/essay",
        ruleId: "en/genre/essay/shared-rule",
        targetId: "P1-S1",
        line: 1,
        originalQuote: "same quote",
        reason: "genre warning",
      },
    ],
    dummyDoc,
  );
  assert.ok(finalized.some((i) => i.ruleId === "en/core/artifact-qa/shared-rule" && i.severity === "error"));

  // P1-R4-07: Semver `+build`, `^` prefix, `.9` suffix, and sentence-final file path `src/app.js.`
  assert.equal(verifyBaselineFacts("Pin v1.2.0 now.", "Pin v1.2.0+build.1 now.").ok, false);
  assert.equal(verifyBaselineFacts("Pin 1.2.0 now.", "Pin ^1.2.0 now.").ok, false);
  assert.equal(verifyBaselineFacts("Pin 1.2.0 now.", "Pin 1.2.0.9 now.").ok, false);
  assert.equal(verifyBaselineFacts("Use src/app.js.", "Use a file.").ok, false);

  // P1-R4-08: Hybrid PDF where classic `trailer` precedes a newer `/Type /XRef` stream `/Root`
  const hybridPdf = Buffer.from(
    "%PDF-1.5\n" +
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n" +
      "4 0 obj << /Length 42 >> stream\nBT /F1 12 Tf 72 720 Td (Older Page) Tj ET\nendstream endobj\n" +
      "trailer << /Root 1 0 R >>\n" +
      "10 0 obj << /Type /Catalog /Pages 11 0 R >> endobj\n" +
      "11 0 obj << /Type /Pages /Kids [12 0 R] /Count 1 >> endobj\n" +
      "12 0 obj << /Type /Page /Parent 11 0 R /MediaBox [0 0 612 792] /Contents 13 0 R >> endobj\n" +
      "13 0 obj << /Length 42 >> stream\nBT /F1 12 Tf 72 720 Td (Newer XRef) Tj ET\nendstream endobj\n" +
      "14 0 obj << /Type /XRef /Root 10 0 R /Length 0 >> stream\n\nendstream endobj\n" +
      "%%EOF\n",
    "latin1",
  );
  const hybridInfo = inspectPdfBuffer(hybridPdf);
  assert.match(hybridInfo.extractedText, /Newer XRef/);
  assert.equal(hybridInfo.extractedText.includes("Older Page"), false);

  // P1-R4-09: Base64 SVG icon, `alt="Example src='' demo"`, `title="data-dislop-ignore"`, and `data-onclick="noop"`
  const validSvgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10"/></svg>').toString("base64");
  const attrHtml = parseDocumentText(
    [
      `<img src="data:image/svg+xml;base64,${validSvgB64}" alt="icon" />`,
      '<img alt="Example src=\'\' demo" src="/real.png" />',
      '<p title="data-dislop-ignore">Visible [TODO] prose.</p>',
      '<a href="#" data-onclick="noop">Dead link</a>',
    ].join("\n"),
    "attrs.html",
    "html",
  );
  const attrFindings = await runDeterministicPackChecks(attrHtml, await resolveActivePacks(attrHtml));
  assert.equal(attrFindings.some((f) => f.ruleId === "common/modality/web-ui/placeholder-media-src"), false);
  assert.ok(attrFindings.some((f) => f.ruleId === "common/core/artifact-qa/unfilled-placeholder"));
  assert.ok(attrFindings.some((f) => f.ruleId === "common/core/artifact-qa/placeholder-dead-link"));

  // P1-R4-10: ZIP totalEntries === 0 over non-empty CD rejected; extraLen overflowing CD rejected
  const goodZip = buildZipArchive({ "word/document.xml": "<w:document/>" });
  const zeroCountZip = Buffer.from(goodZip);
  const eocdIdx = zeroCountZip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  zeroCountZip.writeUInt16LE(0, eocdIdx + 10);
  assert.throws(() => readZipArchive(zeroCountZip), /zero entries/);

  const overflowCdZip = Buffer.from(goodZip);
  const cdIdx = overflowCdZip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  overflowCdZip.writeUInt16LE(9999, cdIdx + 30);
  assert.throws(() => readZipArchive(overflowCdZip), /Truncated ZIP central directory entry/);

  // P2 hygiene: XML lone surrogates/NUL, UNC SARIF URI, ZH `未来` non-negation, wechat-im `周三下午～周五上午`
  assert.equal(decodeXmlEntities("A&#xD800;B&#0;C"), "A\uFFFDB\uFFFDC");
  const uncSarif = JSON.parse(
    formatSarifReports([
      {
        report: {
          file: "\\\\fileserver\\docs\\spec.md",
          items: [{ kind: "defect", severity: "error", ruleId: "r", line: 1, originalQuote: "x", reason: "y" }],
        },
      },
    ]),
  );
  assert.equal(
    uncSarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri,
    "file://fileserver/docs/spec.md",
  );
  assert.equal(verifyDocumentRevision("未来规划已经落地。", "原来规划已经落地。").ok, true);

  const wcRange2 = parseDocumentText("周三下午～周五上午都可以。", "chat.md", "md");
  assert.equal(
    (await runDeterministicPackChecks(wcRange2, await resolveActivePacks(wcRange2, { languages: ["zh"], genres: ["wechat-im"] }))).length,
    0,
  );
});

test("Round 5 Final 6 Surgical Fixes: EN/ZH safe-delete, unquoted HTML5 URLs, package=v1.2.3, empty/title onclick, cat node.md/node --version, attr-escaped waivers & Form XObject decode errors", async () => {
  // 1. P0: Substantive EN & ZH sentences never auto-deleted
  for (const enKeep of [
    "Sure! Here is the signed invoice.",
    "Absolutely! Below is the evacuation schedule.",
  ]) {
    const d = parseDocumentText(enKeep, "en.md", "md");
    const items = await runDeterministicPackChecks(d, await resolveActivePacks(d));
    assert.equal(items.some((i) => i.fixSafety === "safe" && i.actionType === "delete"), false, enKeep);
  }
  const zhLong = parseDocumentText(
    "展望未来，我们将继续为急救中心稳定供应药品，携手共进并完善全区医疗应急物资配送机制。",
    "zh.md",
    "md",
  );
  const zhLongItems = await runDeterministicPackChecks(zhLong, await resolveActivePacks(zhLong));
  assert.equal(zhLongItems.some((i) => i.fixSafety === "safe" && i.actionType === "delete"), false);

  // 2. P1: Unquoted HTML5 URLs work cleanly (no empty-link-target / placeholder-media-src FP)
  const unquotedHtml = parseDocumentText(
    "<img src=/real.png alt=Icon><a href=/guide>Guide</a><a href=https://example.com/guide>Docs</a>",
    "unquoted.html",
    "html",
  );
  assert.deepEqual(
    unquotedHtml.links.map((l) => l.url),
    ["/guide", "https://example.com/guide"],
  );
  const unqFindings = await runDeterministicPackChecks(unquotedHtml, await resolveActivePacks(unquotedHtml));
  assert.equal(unqFindings.some((f) => f.ruleId === "common/core/artifact-qa/empty-link-target"), false);
  assert.equal(unqFindings.some((f) => f.ruleId === "common/modality/web-ui/placeholder-media-src"), false);

  // 3. P1: Fact Gate catches major version bump after `=` (`package=v1.2.3` -> `package=v2.2.3`)
  assert.equal(verifyBaselineFacts("Set package=v1.2.3 now.", "Set package=v2.2.3 now.").ok, false);
  assert.equal(verifyBaselineFacts("Require >=1.2.3.", "Require <=1.2.3.").ok, false);

  // 4. P1: Empty boolean `onclick` and `title="Example onclick=sample"` still flag dead `href="#"`
  const deadClickHtml = parseDocumentText(
    '<a href="#" onclick>Dead link</a><a href="#" title="Example onclick=sample">Dead link 2</a>',
    "deadclick.html",
    "html",
  );
  const deadClickItems = await runDeterministicPackChecks(deadClickHtml, await resolveActivePacks(deadClickHtml));
  assert.equal(
    deadClickItems.filter((f) => f.ruleId === "common/core/artifact-qa/placeholder-dead-link").length,
    2,
  );

  // 5 & 6. P1: Bash `cat node.md` / `node --version` exit 0, attr-escaped `<!-- dislop-ignore -->` & multi-backtick code do NOT hide [TODO]
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-r5-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  try {
    fs.writeFileSync(path.join(root, "dirty.md"), "[TODO]\n", "utf8");
    const ioCatNode = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "cat node.md" } }),
    });
    assert.equal(await runCli(["hook"], ioCatNode), 0);

    const ioNodeVer = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "node --version" } }),
    });
    assert.equal(await runCli(["hook"], ioNodeVer), 0);

    const attrWaiverHtml = path.join(root, "attr-waiver.html");
    fs.writeFileSync(
      attrWaiverHtml,
      '<p title="Example <!-- dislop-ignore -- sample note -->">[TODO]</p>\n',
      "utf8",
    );
    const ioAttrW = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", attrWaiverHtml, "--no-llm", "--json"], ioAttrW), 1);
    assert.ok(JSON.parse(ioAttrW.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

    const dblTickMd = path.join(root, "dbltick.md");
    fs.writeFileSync(dblTickMd, "[TODO] `` ` <!-- dislop-ignore -- note --> ``\n", "utf8");
    const ioDbl = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", dblTickMd, "--no-llm", "--json"], ioDbl), 1);
    assert.ok(JSON.parse(ioDbl.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

  // 6b. P1-R4-08 polish: Corrupt Form XObject Flate stream propagates streamDecodeErrors -> lowCoverageWarning
  const corruptFormPdf = Buffer.from(
    "%PDF-1.4\n" +
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Fm1 5 0 R >> >> /Contents 4 0 R >> endobj\n" +
      "4 0 obj << /Length 7 >> stream\n/Fm1 Do\nendstream endobj\n" +
      "5 0 obj << /Type /XObject /Subtype /Form /Filter /FlateDecode /Length 8 >> stream\nnotflate\nendstream endobj\n" +
      "trailer << /Root 1 0 R >>\n%%EOF\n",
    "latin1",
  );
  const corruptFormDoc = parseDocumentBuffer(corruptFormPdf, "form.pdf", "pdf");
  assert.ok(corruptFormDoc.pdfSignals.streamDecodeErrors >= 1);
  assert.ok(corruptFormDoc.lowCoverageWarning && corruptFormDoc.lowCoverageWarning.includes("PDF stream decode warning"));
});

test("Round 5b Final 5 Edge Closures: signed report safe-delete, env/multiline bash hook, comment-aware tag mask, exact backtick runs, and src=/", async () => {
  // 1. EN safe-delete requires AI-revision adjective or pure draft/note/update noun
  const signedRep = parseDocumentText("Sure! Here is the signed report for Batch 17.", "batch.md", "md");
  const signedRepItems = await runDeterministicPackChecks(signedRep, await resolveActivePacks(signedRep));
  assert.equal(signedRepItems.some((i) => i.fixSafety === "safe" && i.actionType === "delete"), false);

  // 2. Bash hook: `env node build.mjs` and multiline `"node --version\nnode build.mjs"` exit 2; bare `env` exits 0
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-r5b-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  try {
    fs.writeFileSync(path.join(root, "dirty.md"), "[TODO]\n", "utf8");
    const ioEnvExec = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "env node build.mjs" } }),
    });
    assert.equal(await runCli(["hook"], ioEnvExec), 2);

    const ioMultiline = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "node --version\nnode build.mjs" } }),
    });
    assert.equal(await runCli(["hook"], ioMultiline), 2);

    const ioBareEnv = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "env" } }),
    });
    assert.equal(await runCli(["hook"], ioBareEnv), 0);

    // 3. Comment containing `<p title="` does NOT swallow real subsequent `<!-- dislop-ignore ... -->`
    const commentTagHtml = path.join(root, "comment-tag.html");
    fs.writeFileSync(
      commentTagHtml,
      '<!-- Example <p title=" -->\n<!-- dislop-ignore unfilled-placeholder -->\n<p>[TODO] "</p>\n',
      "utf8",
    );
    const ioCT = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", commentTagHtml, "--no-llm", "--json"], ioCT), 0);
    assert.equal(JSON.parse(ioCT.getStdout()).items.length, 0);

    // 4. Exact CommonMark backtick run boundaries: `[TODO] `` ``` ` <!-- dislop-ignore -- sample note --> `` ` does NOT hide [TODO]
    const nestedTicks = path.join(root, "nested-ticks.md");
    fs.writeFileSync(
      nestedTicks,
      "[TODO] `` ``` ` <!-- dislop-ignore -- sample note --> ``\n",
      "utf8",
    );
    const ioNT = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", nestedTicks, "--no-llm", "--json"], ioNT), 1);
    assert.ok(JSON.parse(ioNT.getStdout()).items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

  // 5. Unquoted `src=/` in `<img alt=Cover src=/>` keeps `src="/"` (0 placeholder-media-src FP)
  const rootSlashImg = parseDocumentText("<img alt=Cover src=/>", "cover.html", "html");
  const rootSlashFindings = await runDeterministicPackChecks(rootSlashImg, await resolveActivePacks(rootSlashImg));
  assert.equal(rootSlashFindings.some((f) => f.ruleId === "common/modality/web-ui/placeholder-media-src"), false);
});
