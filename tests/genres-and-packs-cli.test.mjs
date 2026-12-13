import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { DislopConfigError, resolveLayeredConfig } from "../src/kernel/config.mjs";
import { parseDocumentText } from "../src/kernel/document-model.mjs";
import {
  inspectPackDetails,
  listBuiltinPackIds,
  resolveActivePacks,
  runDeterministicPackChecks,
} from "../src/kernel/pack-loader.mjs";
import { validateBuiltinPacks } from "../src/kernel/pack-validator.mjs";
import { runDocumentPipeline } from "../src/kernel/pipeline.mjs";
import { assemblePromptPayload, collectPackPromptRules } from "../src/kernel/prompt-assembler.mjs";
import { handleMcpJsonRpcRequest } from "../src/mcp/stdio-server.mjs";
import { formatTextReports } from "../src/runners/reporters.mjs";

function makeIo({ cwd, cfgDir }) {
  let out = "";
  let err = "";
  return {
    cwd,
    env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir, DISLOP_TEST_MODE: "1" },
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (c) => { out += String(c); } },
    stderr: { isTTY: false, write: (c) => { err += String(c); } },
    getStdout: () => out,
    getStderr: () => err,
  };
}

function makeWorkspace(prefix = "dislop-genres-") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  return { root, cfgDir };
}

test("Multi-axis CLI selectors (--doc-lang, --report-lang, --modality, --genre) compose cleanly and reject invalid inputs", async () => {
  const { root, cfgDir } = makeWorkspace();
  try {
    // 1. Bilingual doc with `--doc-lang en,zh --report-lang zh --genre tech-doc,essay`
    const bilingualPath = path.join(root, "bilingual.md");
    fs.writeFileSync(
      bilingualPath,
      [
        "The new worker runs 5x faster with 100% uptime guaranteed.",
        "",
        "The lighthouse lens — salt-crusted — turned past midnight — before the squall.",
        "",
        "在当今快速发展的时代，系统稳定性至关重要。",
        "",
        "新架构实现倍速跃升并且绝对安全。",
      ].join("\n"),
      "utf8",
    );

    const ioMulti = makeIo({ cwd: root, cfgDir });
    const code = await runCli(
      [
        "check",
        bilingualPath,
        "--doc-lang",
        "en,zh",
        "--report-lang",
        "zh",
        "--genre",
        "tech-doc,essay",
        "--no-llm",
        "--json",
      ],
      ioMulti,
    );
    assert.equal(code, 0);
    const report = JSON.parse(ioMulti.getStdout());
    assert.deepEqual(report.languages, ["en", "zh"]);
    assert.deepEqual(report.genres, ["tech-doc", "essay"]);
    assert.ok(report.mountedPacks.includes("en/core/prose"));
    assert.ok(report.mountedPacks.includes("zh/core/prose"));
    assert.ok(report.mountedPacks.includes("en/genre/tech-doc"));
    assert.ok(report.mountedPacks.includes("zh/genre/tech-doc"));
    assert.ok(report.mountedPacks.includes("en/genre/essay"));
    assert.ok(report.mountedPacks.includes("zh/genre/essay"));

    const ruleIds = report.items.map((i) => i.ruleId);
    assert.ok(ruleIds.includes("en/genre/tech-doc/unanchored-multiplier"));
    assert.ok(!ruleIds.includes("en/genre/tech-doc/unsubstantiated-absolute"));
    assert.ok(!ruleIds.some((id) => id.endsWith("/excessive-em-dash")));
    assert.ok(ruleIds.includes("zh/genre/tech-doc/unanchored-multiplier"));
    assert.ok(!ruleIds.includes("zh/genre/tech-doc/unsubstantiated-absolute"));

    // 2. Explicit `--report-lang zh` on a clean English doc renders Chinese terminal summary
    const cleanEn = path.join(root, "clean.md");
    fs.writeFileSync(cleanEn, "PostgreSQL latency dropped from 142ms to 18ms across 4 replicas.\n", "utf8");
    const ioZhReport = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", cleanEn, "--doc-lang", "en", "--report-lang", "zh", "--no-llm"], ioZhReport),
      0,
    );
    assert.match(ioZhReport.getStdout(), /未发现已知硬伤或去味建议/);

    // 3. Explicit `--modality prose,web-ui` forces web-ui packs onto an .mdx file without crashing
    const mdxPath = path.join(root, "page.mdx");
    fs.writeFileSync(mdxPath, "Supercharge Your Workflow with AI-Powered Analytics.\n", "utf8");
    const ioMdx = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", mdxPath, "--modality", "prose,web-ui", "--no-llm", "--json"], ioMdx),
      0,
    );
    const mdxReport = JSON.parse(ioMdx.getStdout());
    assert.deepEqual(mdxReport.modalities, ["prose", "web-ui"]);
    assert.ok(mdxReport.mountedPacks.includes("common/modality/web-ui"));
    assert.ok(mdxReport.mountedPacks.includes("en/modality/web-ui"));
    assert.ok(mdxReport.items.some((i) => i.ruleId === "en/modality/web-ui/prompt-echo-copy"));

    // 4. Deprecated `--lang` alias stays backwards-compatible (stderr warning, exit 0) while invalid selector values exit 2
    const ioLegacyLang = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", cleanEn, "--lang", "en", "--no-llm"], ioLegacyLang), 0);
    assert.match(ioLegacyLang.getStderr(), /--lang.*deprecated/i);
    assert.equal(await runCli(["check", cleanEn, "--report-lang", "fr", "--no-llm"], makeIo({ cwd: root, cfgDir })), 2);
    assert.equal(await runCli(["check", cleanEn, "--modality", "markup", "--no-llm"], makeIo({ cwd: root, cfgDir })), 2);
    assert.equal(await runCli(["check", cleanEn, "--doc-lang", "auto,en", "--no-llm"], makeIo({ cwd: root, cfgDir })), 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("technical claims and punctuation alone do not invite edits, even in a mixed draft", async () => {
  for (const [language, body, opener] of [
    ["zh", "系统并不绝对安全。原文写着“绝对安全、零风险”。\n\n今晚八点,我来接你;别走远。", "值得注意的是，"],
    ["en", "No system is 100% secure. The contract specifies 100% uptime. This is not just a target, but a binding remedy.", "It is worth noting that "],
  ]) {
    for (const prefix of ["", opener]) {
      const doc = parseDocumentText(prefix + body, "notice.md", "md");
      const packs = await resolveActivePacks(doc, { languages: [language], genres: ["tech-doc", "essay"] });
      const items = await runDeterministicPackChecks(doc, packs);
      assert.deepEqual(items.map((item) => item.ruleId), prefix ? [`${language}/core/prose/throat-clearing`] : []);
      if (prefix) assert.equal(items[0].suggestedReplacement, body.match(/^[^.。]+[.。]/)[0]);
    }
  }
});

test("Genre packs (en/zh tech-doc & essay) enforce high-restraint boundaries and compile prompts cleanly", async () => {
  // EN tech-doc: flags bare multiplier and unsourced consensus; skips anchored baselines
  const enTech = parseDocumentText(
    [
      "# 5x faster heading should be ignored",
      "",
      "Measured latency improved from 140ms to 28ms (5x faster) in staging benchmarks.",
      "",
      "The cache makes queries 5x faster and never fails.",
      "",
      "Studies show distributed locks improve safety.",
    ].join("\n"),
    "rfc.md",
    "md",
  );
  const enTechPacks = await resolveActivePacks(enTech, { languages: ["en"], genres: ["tech-doc"] });
  const enTechItems = await runDeterministicPackChecks(enTech, enTechPacks);
  const enTechRules = enTechItems.map((i) => i.ruleId);
  assert.equal(enTechRules.filter((r) => r === "en/genre/tech-doc/unanchored-multiplier").length, 1);
  assert.ok(!enTechRules.includes("en/genre/tech-doc/unsubstantiated-absolute"));
  assert.ok(enTechRules.includes("en/genre/tech-doc/unsourced-attribution"));
  assert.ok(enTechItems.every((i) => i.kind === "suggestion"));

  const enTechPrompts = await collectPackPromptRules(enTech, enTechPacks);
  assert.ok(enTechPrompts.rules.some((r) => r.ruleId === "en/genre/tech-doc/shallow-root-cause"));
  assert.ok(enTechPrompts.rules.some((r) => r.ruleId === "en/genre/tech-doc/vague-action-item"));

  // EN essay: flags the balanced tricolon and leaves the author’s dashes alone
  const enEssay = parseDocumentText(
    [
      "The harbor ferry — rusted at the bow — arrived on schedule.",
      "",
      "The lighthouse lens — salt-crusted — turned past midnight — before the squall.",
      "",
      "Rain hits the iron roof; wind shakes the wooden frame; tide pulls the dark pier.",
    ].join("\n"),
    "column.md",
    "md",
  );
  const enEssayPacks = await resolveActivePacks(enEssay, { languages: ["en"], genres: ["essay"] });
  const enEssayItems = await runDeterministicPackChecks(enEssay, enEssayPacks);
  const enEssayRules = enEssayItems.map((i) => i.ruleId);
  assert.ok(!enEssayRules.some((id) => id.endsWith("/excessive-em-dash")));
  assert.ok(enEssayRules.includes("en/genre/essay/semicolon-tricolon"));

  // ZH tech-doc & essay
  const zhTech = parseDocumentText(
    [
      "实测耗时从 120ms 降至 30ms，吞吐提升 4 倍。",
      "",
      "新调度器性能提升 5 倍，能够永不宕机，且业内普遍认为这一方向正确。",
    ].join("\n"),
    "design.md",
    "md",
  );
  const zhTechPacks = await resolveActivePacks(zhTech, { languages: ["zh"], genres: ["tech-doc"] });
  const zhTechItems = await runDeterministicPackChecks(zhTech, zhTechPacks);
  const zhTechRules = zhTechItems.map((i) => i.ruleId);
  assert.equal(zhTechRules.filter((r) => r === "zh/genre/tech-doc/unanchored-multiplier").length, 1);
  assert.ok(!zhTechRules.includes("zh/genre/tech-doc/unsubstantiated-absolute"));
  assert.ok(zhTechRules.includes("zh/genre/tech-doc/unsourced-attribution"));

  const zhEssay = parseDocumentText(
    [
      "清晨的风穿过窄巷；午后的光落在青砖；黄昏的雨敲打窗棂。",
      "",
      "这或许就是手艺人在喧嚣里留住的本心。",
    ].join("\n"),
    "essay.md",
    "md",
  );
  const zhEssayPacks = await resolveActivePacks(zhEssay, { languages: ["zh"], genres: ["essay"] });
  const zhEssayItems = await runDeterministicPackChecks(zhEssay, zhEssayPacks);
  const zhEssayRules = zhEssayItems.map((i) => i.ruleId);
  assert.ok(zhEssayRules.includes("zh/genre/essay/semicolon-tricolon"));
  assert.ok(zhEssayRules.includes("zh/genre/essay/forced-philosophical-ending"));

  // Security & single-language scanner passes across all 17 built-in packs
  const sec = validateBuiltinPacks(path.resolve("packs"));
  assert.equal(sec.ok, true, JSON.stringify(sec.violations));
  assert.equal(sec.packCount, 17);
});

test("Config overrides support docLang, reportLang, modality, and genre per directory", async () => {
  const { root, cfgDir } = makeWorkspace("dislop-ov-genre-");
  try {
    fs.mkdirSync(path.join(root, "docs"), { recursive: true });
    fs.mkdirSync(path.join(root, "essays"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".dislop.json"),
      JSON.stringify({
        routing: "local",
        overrides: [
          { files: ["docs/**/*.md"], genre: "tech-doc" },
          { files: ["essays/**/*.md"], genre: ["essay"], reportLang: "en" },
        ],
      }),
      "utf8",
    );
    fs.writeFileSync(path.join(root, "docs", "api.md"), "The proxy is 10x faster.\n", "utf8");
    fs.writeFileSync(
      path.join(root, "essays", "port.md"),
      "Rain hits the iron roof; wind shakes the wooden frame; tide pulls the dark pier.\n",
      "utf8",
    );

    const ioDoc = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", "docs/api.md", "--no-llm", "--json"], ioDoc), 0);
    const docRep = JSON.parse(ioDoc.getStdout());
    assert.deepEqual(docRep.genres, ["tech-doc"]);
    assert.ok(docRep.items.some((i) => i.ruleId === "en/genre/tech-doc/unanchored-multiplier"));

    const ioEssay = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", "essays/port.md", "--no-llm", "--json"], ioEssay), 0);
    const essayRep = JSON.parse(ioEssay.getStdout());
    assert.deepEqual(essayRep.genres, ["essay"]);
    assert.ok(essayRep.items.some((i) => i.ruleId === "en/genre/essay/semicolon-tricolon"));

    // CLI `--genre` overrides project override
    const ioOverride = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", "docs/api.md", "--genre", "essay", "--no-llm", "--json"], ioOverride),
      0,
    );
    const ovRep = JSON.parse(ioOverride.getStdout());
    assert.deepEqual(ovRep.genres, ["essay"]);
    assert.equal(ovRep.mountedPacks.includes("en/genre/tech-doc"), false);
    assert.ok(ovRep.mountedPacks.includes("en/genre/essay"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("dislop packs list filters, dislop packs show, and MCP dislop_packs / dislop_check work end-to-end", async () => {
  const { root, cfgDir } = makeWorkspace("dislop-packs-cli-");
  try {
    // 1. Filtered `dislop packs list --category genre --doc-lang en --json`
    const ioList = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["packs", "list", "--category", "genre", "--doc-lang", "en", "--json"], ioList),
      0,
    );
    const listJson = JSON.parse(ioList.getStdout());
    assert.deepEqual(
      listJson.packs.map((p) => p.name),
      ["en/genre/essay", "en/genre/social-post", "en/genre/tech-doc"],
    );

    // 2. Grouped text output for `dislop packs list`
    const ioListText = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["packs", "list"], ioListText), 0);
    const listText = ioListText.getStdout();
    assert.match(listText, /\[core\]/);
    assert.match(listText, /\[modality\]/);
    assert.match(listText, /\[genre\]/);
    assert.match(listText, /en\/genre\/tech-doc/);

    // 3. `dislop packs show en/genre/tech-doc` (text + JSON)
    const ioShow = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["packs", "show", "en/genre/tech-doc"], ioShow), 0);
    const showText = ioShow.getStdout();
    assert.match(showText, /en\/genre\/tech-doc \(v1\.0\.0\) \[genre\]/);
    assert.match(showText, /Genres\s*:\s*tech-doc/);
    assert.match(showText, /hooks: check/);
    assert.match(showText, /en\/genre\/tech-doc\/shallow-root-cause \[strong\]/);

    const ioShowJson = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["packs", "show", "en/genre/tech-doc", "--json"], ioShowJson), 0);
    const showJson = JSON.parse(ioShowJson.getStdout());
    assert.equal(showJson.name, "en/genre/tech-doc");
    assert.equal(showJson.category, "genre");
    assert.deepEqual(showJson.genres, ["tech-doc"]);
    assert.ok(showJson.scriptHooks.includes("check"));
    assert.equal(showJson.promptRules.length, 4);

    // 4. `dislop packs show` on a local `.pack.md` file
    const customPackPath = path.join(root, "release-notes.pack.md");
    fs.writeFileSync(
      customPackPath,
      [
        "---",
        "name: custom/release-notes",
        "languages: [en]",
        "genres: [tech-doc]",
        "rules:",
        "  - id: vague-changelog",
        "    priority: strong",
        "---",
        "",
        "1. **vague-changelog**: Fires on 'various bug fixes and improvements' with no specific item. Fix suggestion: list concrete changes.",
      ].join("\n"),
      "utf8",
    );
    const localDetail = await inspectPackDetails(customPackPath, { cwd: root });
    assert.equal(localDetail.name, "custom/release-notes");
    assert.deepEqual(localDetail.genres, ["tech-doc"]);
    assert.equal(localDetail.promptRules[0].ruleId, "custom/release-notes/vague-changelog");

    // 5. MCP `dislop_packs` list + filter + single-pack inspection + sandbox rejection
    const mcpList = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "dislop_packs", arguments: { category: "genre", genre: "essay" } },
      },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.deepEqual(mcpList.result.structuredContent.packs, ["en/genre/essay", "zh/genre/essay"]);

    const mcpShow = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "dislop_packs", arguments: { pack: "en/genre/essay" } },
      },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(mcpShow.result.structuredContent.name, "en/genre/essay");
    assert.equal(mcpShow.result.structuredContent.promptRules.length, 3);

    const mcpRejectLocal = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "dislop_packs", arguments: { pack: customPackPath } },
      },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(mcpRejectLocal.result.isError, true);

    // 6. MCP `dislop_check` with `genre: "tech-doc"`
    const mcpCheck = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "dislop_check",
          arguments: {
            text: "Our new indexer is 5x faster and never fails.",
            format: "md",
            docLang: "en",
            genre: "tech-doc",
            noLlm: true,
          },
        },
      },
      { cwd: root, env: { ...process.env, DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.deepEqual(mcpCheck.result.structuredContent.genres, ["tech-doc"]);
    assert.ok(
      mcpCheck.result.structuredContent.items.some(
        (i) => i.ruleId === "en/genre/tech-doc/unanchored-multiplier",
      ),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Kernel Pass-1 prompt calibration includes active genre or auto genre inference and surfaces detectedGenre", async () => {
  const doc = parseDocumentText("Queue depth stayed below 12ms.", "postmortem.md", "md");
  const autoPayload = assemblePromptPayload({
    doc,
    promptRules: [{ pack: "en/core/prose", ruleId: "en/core/prose/hollow-transition", defaultPriority: "strong", instruction: "Cut filler." }],
    chunk: { segments: doc.segments, readonlyContext: [] },
    genres: [],
    modalities: ["prose"],
  });
  assert.match(autoPayload.systemPrompt, /Infer the document's primary genre/);
  assert.match(autoPayload.userPrompt, /modality="prose"/);
  assert.equal(autoPayload.userPrompt.includes('genre="'), false);

  const explicitPayload = assemblePromptPayload({
    doc,
    promptRules: [{ pack: "en/genre/tech-doc", ruleId: "en/genre/tech-doc/shallow-root-cause", defaultPriority: "strong", instruction: "Name mechanism." }],
    chunk: { segments: doc.segments, readonlyContext: [] },
    genres: ["tech-doc"],
    modalities: ["prose"],
  });
  assert.match(explicitPayload.systemPrompt, /Active Genre Context: `tech-doc`/);
  assert.match(explicitPayload.userPrompt, /genre="tech-doc"/);

  const { root, cfgDir } = makeWorkspace("dislop-llm-genre-");
  try {
    const fp = path.join(root, "note.md");
    fs.writeFileSync(fp, "Queue depth stayed below 12ms.\n", "utf8");
    const cfg = resolveLayeredConfig({
      cwd: root,
      env: { DISLOP_CONFIG_DIR: cfgDir },
      cliFlags: { engine: "byok" },
    });
    const res = await runDocumentPipeline({
      filePath: fp,
      config: cfg,
      route: {
        tier: "byok",
        engineLabel: "byok:mock",
        maxInputTokens: 8000,
        execute: async () => ({
          documentToneAnchor: "Direct engineering note",
          detectedGenre: "tech-doc",
          items: [],
        }),
      },
      cwd: root,
    });
    assert.equal(res.report.detectedGenre, "tech-doc");
    const textOut = formatTextReports([res]);
    assert.match(textOut, /Genre: tech-doc/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
