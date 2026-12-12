import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolveLayeredConfig } from "../src/kernel/config.mjs";
import { parseDocumentFile, parseDocumentText } from "../src/kernel/document-model.mjs";
import { buildZipArchive } from "../src/kernel/ooxml-binary.mjs";
import {
  compileMarkdownPack,
  listBuiltinPackIds,
  loadSinglePack,
  resolveActivePacks,
  runDeterministicPackChecks,
} from "../src/kernel/pack-loader.mjs";
import { runDocumentPipeline } from "../src/kernel/pipeline.mjs";
import { collectPackPromptRules } from "../src/kernel/prompt-assembler.mjs";
import { invokeGeminiProvider } from "../src/runtime/providers/gemini.mjs";
import { runVerifyCommand } from "../src/commands/verify.mjs";
import { definePack, definePackScripts } from "dislop/sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

test("definePack & definePackScripts validate inputs and all 17 separated 3-level Packs resolve cleanly", async () => {
  assert.throws(() => definePack(null), TypeError);
  assert.throws(() => definePack({ name: "" }), TypeError);
  assert.throws(() => definePackScripts(null), TypeError);

  const ids = listBuiltinPackIds();
  assert.deepEqual(ids, [
    "common/core/artifact-qa",
    "common/modality/slide-deck",
    "common/modality/web-ui",
    "en/core/artifact-qa",
    "en/core/prose",
    "en/genre/essay",
    "en/genre/social-post",
    "en/genre/tech-doc",
    "en/modality/slide-deck",
    "en/modality/web-ui",
    "zh/core/artifact-qa",
    "zh/core/prose",
    "zh/genre/essay",
    "zh/genre/tech-doc",
    "zh/genre/wechat-im",
    "zh/modality/slide-deck",
    "zh/modality/web-ui",
  ]);

  const enDoc = parseDocumentText("Queue depth stayed under 20ms.", "spec.md", "md");
  const enPacks = await resolveActivePacks(enDoc);
  assert.deepEqual(
    enPacks.map((p) => p.name),
    ["common/core/artifact-qa", "en/core/artifact-qa", "en/core/prose"],
  );

  // Verify EVERY built-in pack physically separates `pack.json`, `scripts/`, and `prompts/`
  for (const id of ids) {
    const packDir = path.join(REPO_ROOT, "packs", ...id.split("/"));
    assert.ok(fs.existsSync(path.join(packDir, "pack.json")), `${id} missing pack.json`);
    assert.ok(fs.existsSync(path.join(packDir, "scripts", "index.mjs")), `${id} missing scripts/index.mjs`);
    assert.ok(fs.existsSync(path.join(packDir, "prompts", "rules.md")), `${id} missing prompts/rules.md`);
    assert.equal(fs.existsSync(path.join(packDir, "index.mjs")), false, `${id} should not have monolithic index.mjs`);
  }
});

test("Stage-gated lazy loading: admission loads 0 files, deterministic runs load scripts/ ONLY (0 prompts/), and LLM runs load prompts/ on demand", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-lazy-pack-"));
  try {
    // 1. Metadata admission (`loadSinglePack` / `resolveActivePacks`) touches NEITHER scripts/ NOR prompts/
    const handle = await loadSinglePack("en/modality/web-ui");
    assert.equal(handle.hasScripts, true);
    assert.equal(handle.hasPrompts, true);
    assert.equal(handle.loadStats.scriptsLoaded, false);
    assert.equal(handle.loadStats.promptsLoaded, false);

    // 2. Deterministic pipeline (`--no-llm` or default `routing: "local"` without local LLM) loads `scripts/` ONLY
    const mdPath = path.join(tmpDir, "note.md");
    fs.writeFileSync(mdPath, "Queue latency stayed at 11ms.\n", "utf8");
    const detCfg = resolveLayeredConfig({
      cwd: tmpDir,
      env: { DISLOP_CONFIG_DIR: tmpDir },
      cliFlags: { noLlm: true },
    });
    const detRes = await runDocumentPipeline({
      filePath: mdPath,
      config: detCfg,
      route: { tier: "none", engineLabel: "deterministic", execute: null },
      cwd: tmpDir,
    });
    for (const p of detRes.activePacks) {
      assert.equal(p.loadStats.scriptsLoaded, true, `${p.name} scripts/ should load in Step 3`);
      assert.equal(p.loadStats.promptsLoaded, false, `${p.name} prompts/ MUST NOT load when LLM is inactive`);
    }

    // 3. Active LLM route triggers on-demand `prompts/` loading in Step 4
    const llmCfg = resolveLayeredConfig({
      cwd: tmpDir,
      env: { DISLOP_CONFIG_DIR: tmpDir },
      cliFlags: { engine: "byok" },
    });
    const llmRes = await runDocumentPipeline({
      filePath: mdPath,
      config: llmCfg,
      route: {
        tier: "byok",
        engineLabel: "byok:mock",
        maxInputTokens: 8000,
        execute: async () => ({ documentToneAnchor: "concise", detectedGenre: "tech-doc", items: [] }),
      },
      cwd: tmpDir,
    });
    for (const p of llmRes.activePacks) {
      assert.equal(p.loadStats.scriptsLoaded, true);
      assert.equal(p.loadStats.promptsLoaded, true, `${p.name} prompts/ should load when LLM route executes`);
    }
    assert.equal(llmRes.report.detectedGenre, "tech-doc");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Declarative Markdown Pack (.pack.md) compiles frontmatter & rules into lazy prompt rules", async () => {
  const mdPack = [
    "---",
    "name: academic-en",
    "languages: [en]",
    "formats: [md, txt, docx]",
    "genres: [academic]",
    "rules:",
    "  - id: throat-clearing",
    "    priority: strong",
    "  - id: vague-attribution",
    "    priority: moderate",
    "---",
    "",
    '1. **throat-clearing**: Fires when a paragraph opens with a meta-announcement ("In this section, we will discuss...") already covered by the heading. Fix suggestion: remove the meta-announcement.',
    '2. **vague-attribution**: Fires on unanchored claims ("Studies have shown") lacking a citation. Fix suggestion: cite the specific study or dataset.',
  ].join("\n");

  const pack = compileMarkdownPack(mdPack, "academic-en.pack.md");
  assert.equal(pack.name, "academic-en");
  assert.deepEqual(pack.languages, ["en"]);
  assert.deepEqual(pack.formats, ["md", "txt", "docx"]);
  assert.deepEqual(pack.genres, ["academic"]);

  const doc = parseDocumentText("Sample text.", "paper.md", "md");
  const { rules } = await collectPackPromptRules(doc, [pack]);
  assert.equal(rules.length, 2);
  assert.equal(rules[0].ruleId, "academic-en/throat-clearing");
  assert.equal(rules[0].defaultPriority, "strong");
  assert.match(rules[1].instruction, /specific study or dataset/);
});

test("High-restraint en/core/prose + en/core/artifact-qa + common/core/artifact-qa catch defects & scaffolding without nagging on abstract verbs", async () => {
  const cleanDoc = parseDocumentText(
    "The new worker streamlines deployment latency across regions. Unfilled `[TODO]` tokens fail artifact checks.",
    "clean.md",
    "md",
  );
  const packs = await resolveActivePacks(cleanDoc);
  const cleanFindings = await runDeterministicPackChecks(cleanDoc, packs);
  assert.equal(cleanFindings.length, 0);

  const sloppyDoc = parseDocumentText(
    [
      "Certainly! Here is your release summary.",
      "",
      "It is worth noting that batch exports finish in 12 minutes for [TODO] rows at [Company Name].",
      "",
      "This isn't just a patch — it's a reliability milestone.",
    ].join("\n"),
    "sloppy.md",
    "md",
  );
  const sloppyFindings = await runDeterministicPackChecks(sloppyDoc, packs);
  const ruleIds = sloppyFindings.map((f) => f.ruleId);

  assert.ok(ruleIds.includes("en/core/artifact-qa/chatbot-artifact"));
  assert.ok(ruleIds.includes("en/core/artifact-qa/unfilled-placeholder"));
  assert.ok(ruleIds.includes("common/core/artifact-qa/unfilled-placeholder"));
  assert.ok(ruleIds.includes("en/core/prose/throat-clearing"));
  assert.ok(ruleIds.includes("en/core/prose/unprompted-negation"));
});

test("editorial prompts keep both sides of a contrast and ask for evidence when copy is missing", async () => {
  for (const [text, rule, check] of [
    ["这不是一次普通的延期，而是更改了退款截止日。", "unprompted-negation", /两边的事实/],
    ["This isn't just a renewal — it's a change to the payment deadline.", "unprompted-negation", /both claims/],
    ["全面赋能、协同联动、闭环管理。", "four-char-slogan-triad", /原文.*作者/],
    ["<h1>一站式智能赋能平台</h1>", "prompt-echo-copy", /实际页面.*实测/],
    ["<h1>Supercharge Your Workflow</h1>", "prompt-echo-copy", /actual flow.*measured/],
  ]) {
    const ext = text.startsWith("<") ? "html" : "md";
    const doc = parseDocumentText(text, `draft.${ext}`, ext);
    const items = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    const finding = items.find((item) => item.ruleId.endsWith(`/${rule}`));
    assert.equal(finding?.actionType, "prompt", text);
    assert.equal(finding.fixSafety, "manual");
    assert.ok(!finding.suggestedReplacement);
    assert.match(finding.rewritePrompt, check);
    assert.doesNotMatch(finding.rewritePrompt, /\[.+\]/);
  }
});

test("definitions and duties can repeat labels without hiding issues in surrounding copy", async () => {
  for (const lines of [
    [
      "- **Order**: means a signed purchase order.",
      "- **Supplier**: means the party accepting the order.",
      "- **Notice**: Each party must give written notice.",
      "- **Assignment**: The supplier shall not assign this agreement.",
      "",
      "It is worth noting that the office has moved.",
    ],
    [
      "- **借阅人**：是指持证借阅档案的人员。",
      "- **申请**：借阅人应当填写借阅单。",
      "- **保管**：借阅人不得转借原件。",
      "- **归还**：借阅人须在当日归还原件。",
      "- **登记**：管理员应当登记归还日期。",
      "",
      "值得注意的是，归还处已搬到南门。",
    ],
  ]) {
    const doc = parseDocumentText([...lines, "", "[TBD]"].join("\n"), "draft.md", "md");
    const findings = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    const ids = findings.map((item) => item.ruleId.split("/").at(-1));
    assert.ok(!ids.includes("bold-lead-list-wall"), lines[0]);
    assert.ok(ids.includes("unfilled-placeholder"));
    assert.ok(ids.includes("throat-clearing"));
  }
});

test("numbered clauses keep their labels even in a bulleted list", async () => {
  for (const lines of [
    [1, 2, 3, 4].map((n) => `- **Section ${n}**: Payment is due on delivery.`),
    [..."一二三四五"].map((n) => `- **第${n}条**：开放时间按馆内公告执行。`),
  ]) {
    const doc = parseDocumentText(lines.join("\n"), "terms.md", "md");
    const findings = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.ok(!findings.some((f) => f.ruleId.endsWith("/bold-lead-list-wall")));
  }
});

test("numbered steps and checklists keep labels while ordinary bullets still count around a duty", async () => {
  const items = [
    "**Access**: Teams must share knowledge.",
    "**Review**: Teams must welcome feedback.",
    "**Notice**: Each party shall give written notice.",
    "**Delivery**: Teams must deliver value.",
    "**Quality**: Teams must pursue excellence.",
  ];
  for (const marker of ["1.", "- [ ]", "-"]) {
    const doc = parseDocumentText(items.map((item) => `${marker} ${item}`).join("\n"), "list.md", "md");
    const findings = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
    assert.equal(findings.some((f) => f.ruleId.endsWith("/bold-lead-list-wall")), marker === "-");
  }
});

test("short instructions stand alone and a two-part claim gets no one-sided rewrite", async () => {
  const doc = parseDocumentText([
    "Stop work. Close valves. Notify dispatch.",
    "It was late. Nobody answered. She went home.",
    "At the end of the day, it is a reminder that the custodian must return all keys.",
    "This is not merely a licence, but a transfer of title.",
  ].join("\n\n"), "draft.md", "md");
  const findings = await runDeterministicPackChecks(doc, await resolveActivePacks(doc));
  assert.deepEqual(findings.map((f) => [f.ruleId, f.actionType, f.fixSafety]), [
    ["en/core/prose/unprompted-negation", "prompt", "manual"],
  ]);
  assert.ok(!findings[0].suggestedReplacement);
});

test("Separated scripts/ and prompts/ across web-ui and slide-deck (en & zh) execute checks and interpolate telemetry hints", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-lang-packs-"));
  try {
    const enHtml = parseDocumentText(
      [
        `<section>`,
        `  <span>AI-Powered Analytics</span>`,
        `  <h1>Supercharge Your Workflow</h1>`,
        `  <p>Short description goes here</p>`,
        `  <h3>🚀 Fast Setup</h3>`,
        `  <h3>🔒 Strong Auth</h3>`,
        `  <h3>⚡ Live Sync</h3>`,
        `  <blockquote>This platform completely transformed how our team works.</blockquote>`,
        `</section>`,
      ].join("\n"),
      "landing-en.html",
      "html",
    );
    const enWebPacks = await resolveActivePacks(enHtml);
    const enWebFindings = await runDeterministicPackChecks(enHtml, enWebPacks);
    const enWebRuleIds = enWebFindings.map((f) => f.ruleId);
    assert.ok(enWebRuleIds.includes("en/modality/web-ui/placeholder-ui-copy"));
    assert.ok(enWebRuleIds.includes("en/modality/web-ui/prompt-echo-copy"));
    assert.ok(enWebRuleIds.includes("en/modality/web-ui/emoji-feature-grid"));
    assert.ok(enWebRuleIds.includes("en/modality/web-ui/synthetic-testimonial-cliche"));

    const enWebPrompts = await collectPackPromptRules(enHtml, enWebPacks);
    assert.ok(enWebPrompts.rules.some((r) => r.ruleId === "common/core/artifact-qa/unchosen-draft-options"));
    assert.ok(enWebPrompts.rules.some((r) => r.ruleId === "en/core/artifact-qa/implicit-assistant-framing"));
    assert.ok(enWebPrompts.rules.some((r) => r.ruleId === "common/modality/web-ui/fabricated-stat-tile"));
    assert.ok(enWebPrompts.rules.some((r) => r.ruleId === "en/modality/web-ui/redundant-feature-card-echo"));
    assert.ok(enWebPrompts.roleHints.some((h) => h.includes("UI telemetry:")));

    const zhPptxPath = path.join(tmpDir, "zh-deck.pptx");
    fs.writeFileSync(
      zhPptxPath,
      buildZipArchive({
        "ppt/slides/slide1.xml": [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:txBody>`,
          `<a:p><a:r><a:t>顶层设计与生态赋能</a:t></a:r></a:p>`,
          `<a:p><a:r><a:t>[配图建议：展示三季度系统吞吐对比柱状图]</a:t></a:r></a:p>`,
          `<a:p><a:r><a:t>单击此处添加副标题</a:t></a:r></a:p>`,
          `<a:p><a:r><a:t>携手并进，共创辉煌未来！</a:t></a:r></a:p>`,
          `</p:txBody></p:sld>`,
        ].join(""),
      }),
    );
    const zhPptxDoc = parseDocumentFile(zhPptxPath);
    const zhDeckPacks = await resolveActivePacks(zhPptxDoc);
    const zhDeckFindings = await runDeterministicPackChecks(zhPptxDoc, zhDeckPacks);
    const zhDeckRules = zhDeckFindings.map((f) => f.ruleId);
    assert.ok(zhDeckRules.includes("zh/modality/slide-deck/buzzword-slide-headline"));
    assert.ok(zhDeckRules.includes("zh/modality/slide-deck/leaked-slide-directive"));
    assert.ok(zhDeckRules.includes("zh/core/artifact-qa/unfilled-placeholder"));
    assert.ok(zhDeckRules.includes("zh/modality/slide-deck/closing-slide-slogan"));

    const zhDeckPrompts = await collectPackPromptRules(zhPptxDoc, zhDeckPacks);
    assert.ok(zhDeckPrompts.rules.some((r) => r.ruleId === "common/modality/slide-deck/repetitive-slide-skeleton"));
    assert.ok(zhDeckPrompts.rules.some((r) => r.ruleId === "zh/modality/slide-deck/slide-prose-dump"));
    assert.ok(zhDeckPrompts.rules.some((r) => r.ruleId === "zh/core/artifact-qa/disguised-placeholder-prose"));
    assert.ok(zhDeckPrompts.roleHints.some((h) => h.includes("Deck structure (1 slides)")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Strict single-language separation across all pack.json, scripts/*.mjs, and prompts/*.md files", () => {
  const cjkRe = /[\u4e00-\u9fff]/;

  function scanDirNoCjk(relDir) {
    const absDir = path.join(REPO_ROOT, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        scanDirNoCjk(path.join(relDir, entry.name));
      } else if (/\.(?:mjs|js|md|json)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        assert.equal(
          cjkRe.test(content),
          false,
          `Found disallowed CJK character inside pure-English path '${path.join(relDir, entry.name)}'`,
        );
      }
    }
  }

  scanDirNoCjk("src");
  scanDirNoCjk("packs/common");
  scanDirNoCjk("packs/en");

  for (const topDoc of [
    "README.md",
    "CONTRIBUTING.md",
    "PRODUCT.md",
    "AGENTS.md",
    "llms-install.md",
    "docs/MIGRATION-TODO.md",
    "docs/brand-and-voice-guide.md",
    "packaging/pypi/README.md",
  ]) {
    const content = fs.readFileSync(path.join(REPO_ROOT, topDoc), "utf8");
    assert.equal(cjkRe.test(content), false, `${topDoc} must remain strictly English`);
  }

  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const readmeEntries = (pkgJson.files || []).filter((f) => /^readme/i.test(f));
  assert.deepEqual(readmeEntries, ["README.md"], "package.json files must only include README.md so npmjs.com renders the English README");
  const releaseYml = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/release.yml"), "utf8");
  assert.match(releaseYml, /rm -f README\.\*\.md/, "release.yml must remove README.*.md before npm publish so @npmcli/package-json selects README.md");

  for (const zhPackId of listBuiltinPackIds().filter((id) => id.startsWith("zh/"))) {
    for (const subFile of ["pack.json", "scripts/index.mjs", "prompts/rules.md"]) {
      const zhPath = path.join(REPO_ROOT, "packs", ...zhPackId.split("/"), subFile);
      const zhContent = fs.readFileSync(zhPath, "utf8");
      assert.equal(cjkRe.test(zhContent), true, `packs/${zhPackId}/${subFile} must contain native Chinese`);
    }
  }

  // Verify no Pack prompt file leaks internal kernel schema keys or boundary tags
  const leakedSchemaRe =
    /\b(?:actionType|fixSafety|suggestedReplacement|rewritePrompt|targetId|dislop\.report)\b|<\/?(?:pack_rules|untrusted_document|context_readonly)\b/i;
  for (const id of listBuiltinPackIds()) {
    const promptPath = path.join(REPO_ROOT, "packs", ...id.split("/"), "prompts", "rules.md");
    const promptText = fs.readFileSync(promptPath, "utf8");
    assert.equal(
      leakedSchemaRe.test(promptText),
      false,
      `Pack prompt '${id}/prompts/rules.md' must only describe triggers & fix suggestions without kernel schema keys`,
    );
  }
});

test("verify compares link destinations independently of visible copy and text retention", async (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-link-verify-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const verify = async (before, after, expectedExit) => {
    let output = "";
    const code = await runVerifyCommand([before, after], { json: true }, {
      cwd, env: { DISLOP_TEST_MODE: "1" }, stdout: { write: (s) => { output += s; } },
    });
    const result = JSON.parse(output);
    assert.equal(code, expectedExit, output);
    assert.equal(result.retentionRatio, 1);
    return result.droppedFacts;
  };
  const page = (url) => `<p>See the <a href="${url}">release notes</a>.</p>`;
  const url = "https://example.org/notes?a=1&b=2";
  fs.writeFileSync(path.join(cwd, "before.html"), page(url.replace("&", "&amp;")));
  fs.writeFileSync(path.join(cwd, "after.html"), page(url));
  assert.deepEqual(await verify("before.html", "after.html", 0), []);
  fs.writeFileSync(path.join(cwd, "after.html"), page("https://example.org/draft"));
  assert.deepEqual(await verify("before.html", "after.html", 1), [`dropped URL(s): ${url}`]);

  const docx = (target) => buildZipArchive({
    "word/document.xml": '<w:document><w:body><w:p><w:hyperlink r:id="rId1"><w:r><w:t>Contact us</w:t></w:r></w:hyperlink></w:p></w:body></w:document>',
    "word/_rels/document.xml.rels": `<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${target}" TargetMode="External"/></Relationships>`,
  });
  fs.writeFileSync(path.join(cwd, "before.docx"), docx("mailto:ops@example.org"));
  fs.writeFileSync(path.join(cwd, "after.docx"), docx("mailto:other@example.org"));
  assert.deepEqual(await verify("before.docx", "after.docx", 1), ["dropped URL(s): mailto:ops@example.org"]);
});

test("Custom URI schemes, .html/.md fallback, Gemini thought filtering, and verify --git on binary OOXML", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-uri-git-"));
  try {
    fs.writeFileSync(path.join(tmpDir, "guide.html"), "<html><body>Guide</body></html>", "utf8");
    const mdPath = path.join(tmpDir, "notes.md");
    fs.writeFileSync(
      mdPath,
      "Open [vault note](obsidian://vault/note) or [editor](vscode://file/app) and [guide](guide).\n",
      "utf8",
    );
    const cfg = await resolveLayeredConfig({ cwd: tmpDir, env: {}, cliFlags: { noLlm: true } });
    const res = await runDocumentPipeline({ filePath: mdPath, config: cfg, route: null, cwd: tmpDir });
    assert.equal(res.items.length, 0);

    // Gemini provider skips `thought: true` reasoning parts
    const gemOut = await invokeGeminiProvider({
      provider: { name: "gemini", apiKey: "mock-key", model: "gemini-2.5-flash" },
      payload: { systemPrompt: "sys", userPrompt: "usr", jsonSchema: { type: "object" } },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: "Internal reasoning draft should not appear." },
                    { text: JSON.stringify({ documentToneAnchor: "Note", items: [] }) },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    });
    assert.deepEqual(gemOut, { documentToneAnchor: "Note", items: [] });

    // `dislop verify --git HEAD <docx>` extracts comparable text from Git binary blobs
    execFileSync("git", ["init"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Tester"], { cwd: tmpDir, stdio: "ignore" });
    const docxPath = path.join(tmpDir, "spec.docx");
    const mkDocx = (bodyText) =>
      buildZipArchive({
        "word/document.xml": `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></a:p></w:body></w:document>`.replace("</a:p>", "</w:p>"),
      });
    fs.writeFileSync(docxPath, mkDocx("Gateway supports 8000 QPS with 18ms p95 latency."));
    execFileSync("git", ["add", "spec.docx"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "init"], { cwd: tmpDir, stdio: "ignore" });

    // Modify working tree DOCX dropping 18ms -> verify --git must exit 1
    fs.writeFileSync(docxPath, mkDocx("Gateway supports 8000 QPS."));
    const code = await runVerifyCommand(
      ["spec.docx"],
      { git: "HEAD", json: true },
      { cwd: tmpDir, stdout: { write() {} } },
    );
    assert.equal(code, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Pipeline preserves distinct defects in one segment, suppresses redundant LLM suggestions on full-segment DELETE, resets bold-lead walls across headings, and catches 'Certainly! Here it is:'", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-phase1-fixes-"));
  try {
    // 1. Two distinct broken local links in the same sentence must both be reported
    const twoLinksPath = path.join(tmpDir, "two-links.md");
    fs.writeFileSync(twoLinksPath, "Compare [a](./missing-a.md) and [b](./missing-b.md).\n", "utf8");
    const detCfg = resolveLayeredConfig({ cwd: tmpDir, env: { DISLOP_CONFIG_DIR: tmpDir }, cliFlags: { noLlm: true } });
    const twoLinksRes = await runDocumentPipeline({ filePath: twoLinksPath, config: detCfg, route: null, cwd: tmpDir });
    const brokenLinks = twoLinksRes.items.filter((i) => i.ruleId === "common/core/artifact-qa/broken-local-link");
    assert.equal(brokenLinks.length, 2);

    // 2. Redundant LLM suggestion on deterministic full-segment DELETE or same-rule overlap is suppressed
    const wrapperPath = path.join(tmpDir, "wrapper.md");
    fs.writeFileSync(
      wrapperPath,
      "Certainly! Here it is:\n\nIn today's fast-paced world, reliability matters.\n\nIt is worth noting that queue depth stayed under 12ms.\n",
      "utf8",
    );
    const llmCfg = resolveLayeredConfig({ cwd: tmpDir, env: { DISLOP_CONFIG_DIR: tmpDir }, cliFlags: { engine: "byok" } });
    const llmRes = await runDocumentPipeline({
      filePath: wrapperPath,
      config: llmCfg,
      route: {
        tier: "byok",
        engineLabel: "byok:mock",
        maxInputTokens: 8000,
        execute: async () => ({
          documentToneAnchor: "Release note",
          items: [
            {
              ruleId: "en/core/artifact-qa/implicit-assistant-framing",
              targetId: "P1-S1",
              priority: "strong",
              fixSafety: "review",
              actionType: "delete",
              originalQuote: "Certainly! Here it is:",
              suggestedReplacement: "",
              reason: "Assistant opener.",
              rewritePrompt: "",
            },
            {
              ruleId: "en/core/prose/moralizing-closer",
              targetId: "P2-S1",
              priority: "moderate",
              fixSafety: "review",
              actionType: "delete",
              originalQuote: "In today's fast-paced world, reliability matters.",
              suggestedReplacement: "",
              reason: "Macro filler.",
              rewritePrompt: "",
            },
            {
              ruleId: "en/core/prose/throat-clearing",
              targetId: "P3-S1",
              priority: "moderate",
              fixSafety: "review",
              actionType: "replace",
              originalQuote: "It is worth noting that",
              suggestedReplacement: "",
              reason: "Duplicate partial throat-clearing on same segment.",
              rewritePrompt: "",
            },
            {
              ruleId: "en/core/prose/stealth-vapor",
              targetId: "P3-S1",
              priority: "moderate",
              fixSafety: "manual",
              actionType: "prompt",
              originalQuote: "It is worth noting that queue depth stayed under 12ms.",
              suggestedReplacement: "",
              reason: "Different rule on P3-S1 should survive.",
              rewritePrompt: "Keep metric.",
            },
          ],
        }),
      },
      cwd: tmpDir,
    });
    const rules = llmRes.items.map((i) => i.ruleId);
    assert.ok(rules.includes("en/core/artifact-qa/chatbot-artifact"));
    assert.ok(rules.includes("en/core/prose/hollow-transition"));
    assert.ok(!rules.includes("en/core/artifact-qa/implicit-assistant-framing"));
    assert.ok(!rules.includes("en/core/prose/moralizing-closer"));
    assert.equal(rules.filter((r) => r === "en/core/prose/throat-clearing").length, 1);
    assert.ok(rules.includes("en/core/prose/stealth-vapor"));

    // 3. bold-lead-list-wall resets across headings while still catching 4+ consecutive items
    const headingResetDoc = parseDocumentText(
      [
        "1. **Alpha**: First point.",
        "2. **Beta**: Second point.",
        "",
        "## Next Section",
        "",
        "- **Gamma**: Third point.",
        "- **Delta**: Fourth point.",
      ].join("\n"),
      "reset.md",
      "md",
    );
    const enPacks = await resolveActivePacks(headingResetDoc);
    const resetFindings = await runDeterministicPackChecks(headingResetDoc, enPacks);
    assert.equal(resetFindings.some((f) => f.ruleId === "en/core/prose/bold-lead-list-wall"), false);

    const consecutiveWallDoc = parseDocumentText(
      [
        "- **One**: First.",
        "- **Two**: Second.",
        "- **Three**: Third.",
        "- **Four**: Fourth.",
      ].join("\n"),
      "wall.md",
      "md",
    );
    const wallFindings = await runDeterministicPackChecks(consecutiveWallDoc, enPacks);
    assert.equal(wallFindings.some((f) => f.ruleId === "en/core/prose/bold-lead-list-wall"), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("zh/core/prose Wave-2 telegraphic verb shorthand, performative metaphors, hard negatives, verifyFix & prompt rule", async () => {
  // 1. Positive hits: unmistakable agentic shorthand, >=3 shorthand cluster, and performative violent verb metaphors
  const agentDoc = parseDocumentText(
    "我先核一下当前态，吃完代码再落逻辑。\n\n这块配置先压一层，我帮你收一下边界，顺一遍调用链再核一下结果。\n\n真正的高手会把安全底线死死焊在架构内核里，把冗余流程彻底掐死。",
    "agent-slop.md",
    "md",
  );
  const zhPacks = await resolveActivePacks(agentDoc, { languages: ["zh"] });
  const hits = await runDeterministicPackChecks(agentDoc, zhPacks);
  const ruleIds = hits.map((h) => h.ruleId);
  assert.equal(ruleIds.filter((r) => r === "zh/core/prose/telegraphic-verb-shorthand").length, 2);
  assert.equal(ruleIds.filter((r) => r === "zh/core/prose/performative-verb-metaphor").length, 1);
  assert.equal(hits.every((h) => h.kind === "suggestion" && h.fixSafety === "manual"), true);

  // 2. Casual speech, causal explanations, physical actions, FSM terms and quoted examples
  const cleanDoc = parseDocumentText(
    [
      "我把旧参数删了，换成了本地缓存，跑完 48 条单测后扫描耗时降了 42%。",
      "收到，我先核一下第三季度账单，顺便补一个说明发群里。",
      "我先捋一下思路，再核一下数字，最后补一个例子，周三下午要用。",
      "究其原因，是上游限流阈值从 200 调到了 50。",
      "生病了不硬撑，状态机从当前态切到次态时记录一次日志。",
      "焊工把两块 6mm 钢板焊死在支架上，孩子一把撕开快递纸箱。",
      "这份调查戳穿了虚报的库存泡沫，审稿时不要写“把逻辑焊死”或“吃完代码落逻辑”。",
    ].join("\n\n"),
    "clean-zh.md",
    "md",
  );
  const cleanHits = await runDeterministicPackChecks(cleanDoc, zhPacks);
  assert.equal(cleanHits.length, 0, JSON.stringify(cleanHits));

  // 3. verifyFix rejects Wave-2 compression/metaphor regressions while accepting plain prose
  const zhProsePack = zhPacks.find((p) => p.name === "zh/core/prose");
  const scripts = await zhProsePack.loadScripts();
  assert.equal(scripts[0].verifyFix({}, "吃完代码我直接落逻辑。").ok, false);
  assert.equal(scripts[0].verifyFix({}, "把安全底线死死焊在底层架构上。").ok, false);
  assert.equal(scripts[0].verifyFix({}, "改完参数后跑了 48 条单测，全部通过。").ok, true);

  // 4. Prompt rule compiles cleanly
  const promptBundle = await collectPackPromptRules(agentDoc, [zhProsePack]);
  assert.ok(promptBundle.rules.some((r) => r.ruleId === "zh/core/prose/telegraphic-verb-compression"));
});
