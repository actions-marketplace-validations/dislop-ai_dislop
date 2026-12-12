import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { handleMcpJsonRpcRequest } from "../src/mcp/stdio-server.mjs";

function makeTempWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-cli-e2e-"));
  const cfgDir = path.join(root, ".cfg");
  fs.mkdirSync(cfgDir, { recursive: true });
  return { root, cfgDir };
}

function makeMemoryIo({ cwd, cfgDir, isTty = false, keys = [], editorRunner = null, clipboardRunner = null } = {}) {
  let out = "";
  let err = "";
  let keyIdx = 0;

  return {
    cwd,
    env: {
      DISLOP_CONFIG_DIR: cfgDir,
      DISLOP_SKIP_OLLAMA_PULL: "1",
      ...(isTty ? { DISLOP_FORCE_TTY: "1" } : { DISLOP_FORCE_NON_TTY: "1" }),
    },
    stdin: { isTTY: isTty },
    stdout: {
      isTTY: isTty,
      write(s) {
        out += String(s);
      },
    },
    stderr: {
      write(s) {
        err += String(s);
      },
    },
    keyReader:
      keys.length > 0
        ? {
            async nextKey() {
              return keys[keyIdx++] ?? "q";
            },
            dispose() {},
          }
        : null,
    editorRunner,
    clipboardRunner,
    getStdout: () => out,
    getStderr: () => err,
  };
}

test("Dual-Track Exit Codes: prose Suggestions + Defect:warning exit 0; Defect:error exits 1; invalid usage exits 2", async () => {
  const { root, cfgDir } = makeTempWorkspace();
  try {
    // 1. File with multiple strong prose Suggestions + Defect:warning ('href="#"' in markdown) -> MUST exit 0
    const suggestionsOnlyFile = path.join(root, "prose.md");
    const fiftyFillerLines = Array.from(
      { length: 12 },
      () => "In today's fast-paced digital world, change happens.",
    ).join("\n\n");
    fs.writeFileSync(
      suggestionsOnlyFile,
      `${fiftyFillerLines}\n\nRead [placeholder](#) for context.\n`,
      "utf8",
    );

    const ioCheck0 = makeMemoryIo({ cwd: root, cfgDir });
    const code0 = await runCli(["check", "prose.md", "--json", "--no-llm"], ioCheck0);
    assert.equal(code0, 0, `Expected exit 0 for Suggestions + Defect:warning, got ${code0}`);
    const report0 = JSON.parse(ioCheck0.getStdout());
    assert.equal(report0.schema, "dislop.report/1");
    assert.equal(report0.summary.defects.error, 0);
    assert.equal(report0.summary.defects.warning, 1);
    assert.equal(report0.summary.suggestions.strong, 12);

    // Verify SARIF maps all Suggestions strictly to "note"
    const ioSarif = makeMemoryIo({ cwd: root, cfgDir });
    const sarifCode = await runCli(["check", "prose.md", "--format", "sarif", "--no-llm"], ioSarif);
    assert.equal(sarifCode, 0);
    const sarif = JSON.parse(ioSarif.getStdout());
    const proseSarifLevels = sarif.runs[0].results
      .filter((r) => r.ruleId.startsWith("en/core/prose/"))
      .map((r) => r.level);
    assert.ok(proseSarifLevels.length === 12);
    assert.ok(proseSarifLevels.every((lvl) => lvl === "note"));

    // Verify `--format agent` compact output
    const ioAgent = makeMemoryIo({ cwd: root, cfgDir });
    await runCli(["check", "prose.md", "--format", "agent", "--no-llm"], ioAgent);
    assert.match(ioAgent.getStdout(), /^# dislop file=prose\.md engine=deterministic defects=1 suggestions=12/m);
    assert.match(ioAgent.getStdout(), /SUGGESTION\(strong,safe\) en\/core\/prose\/hollow-transition/);

    // 2. File with unresolved Defect: error (`[TODO]`) -> MUST exit 1
    const defectFile = path.join(root, "broken.md");
    fs.writeFileSync(defectFile, "Ship before Friday to [TODO: owner].\n", "utf8");
    const ioCheck1 = makeMemoryIo({ cwd: root, cfgDir });
    const code1 = await runCli(["check", "broken.md", "--no-llm"], ioCheck1);
    assert.equal(code1, 1);

    // 3. Non-existent file & Non-TTY `dislop fix` without `--auto` -> MUST exit 2
    const ioMissing = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", "does-not-exist.md"], ioMissing), 2);

    const ioNonTtyFix = makeMemoryIo({ cwd: root, cfgDir, isTty: false });
    assert.equal(await runCli(["fix", "prose.md"], ioNonTtyFix), 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("fix --auto preserves deadlines and substantive clauses alongside removable filler", async (t) => {
  const { root, cfgDir } = makeTempWorkspace();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "instructions.md");
  const clauses = [
    "At the end of the day, the custodian shall return all keys.",
    "At the end of the day, close the register.",
    "In today's digital workplace, the contractor must destroy all copies on termination.",
    "In today's fast-paced world, the archive closes at noon.",
  ].join("\n\n");
  fs.writeFileSync(file, `In today's fast-paced world, change is constant.\n\n${clauses}\n`);
  const io = makeMemoryIo({ cwd: root, cfgDir });
  assert.equal(await runCli(["fix", file, "--auto", "--no-llm"], io), 0);
  assert.equal(fs.readFileSync(file, "utf8").trim(), clauses);
});

test("agent reports name each missing field and leave the surrounding terms in place", async (t) => {
  const { root, cfgDir } = makeTempWorkspace();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "notice.md");
  for (const [line, fields, source, ask] of [
    ["周五 18:00 前联系【待补充：姓名】或【待填写：邮箱】申请延期。已登记的除外。", ["【待补充：姓名】", "【待填写：邮箱】"], /出处/, /向作者确认/],
    ["Send it to [Recipient Name] at [insert email] by Friday unless you already filed.", ["[Recipient Name]", "[insert email]"], /verified source/, /ask the author/],
    ["Send it to [TODO: name] or {{backup}} before 6 PM. Keep `[TODO]` as written.", ["[TODO: name]", "{{backup}}"], /verified source/, /ask the author/],
  ]) {
    fs.writeFileSync(file, line);
    const io = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", file, "--no-llm", "--format", "agent"], io), 1);
    const report = io.getStdout();
    assert.equal(report.match(/\/unfilled-placeholder/g)?.length, fields.length);
    for (const field of fields) assert.ok(report.includes(`quote: "${field}"`), report);
    assert.match(report, source);
    assert.match(report, ask);
    assert.doesNotMatch(report, /删去|delete|remove the unfinished/i);
    assert.equal(await runCli(["fix", file, "--auto", "--no-llm"], makeMemoryIo({ cwd: root, cfgDir })), 1);
    assert.equal(fs.readFileSync(file, "utf8"), line);
  }
});

test("automatic edits preserve substantive clauses in a chatbot reply or an ordinary introduction", async (t) => {
  const { root, cfgDir } = makeTempWorkspace();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "notice.md");
  for (const line of [
    "希望以上内容对您有帮助，已付款订单仍可在本周五 18:00 前退款。",
    "好的，以下是周五截止的申请说明。",
    "# 申请办法\n\n好的，以下是更新后的周五申请办法。",
    "作为一个人工智能，我无法确认联系人，但本周五 18:00 仍是申请截止时间。",
    "As an AI assistant, I cannot verify the owner, but the deadline is Friday.",
    "Here is the updated report for Friday at 6 PM.",
    "Certainly! Here is the settlement update. In Q4 we switched to asynchronous queues.",
  ]) {
    fs.writeFileSync(file, line);
    const io = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", file, "--no-llm", "--format", "agent"], io), 1, line);
    assert.match(io.getStdout(), /DEFECT\(error,manual\).*chatbot-artifact/);
    assert.match(io.getStdout(), /期限、条件和例外|deadlines, conditions and exceptions/);
    await runCli(["fix", file, "--auto", "--no-llm"], makeMemoryIo({ cwd: root, cfgDir }));
    assert.equal(fs.readFileSync(file, "utf8"), line);
  }
  for (const normal of [
    "以下是已付款订单的查询条件：仅限下单人本人查询。",
    "Here is the renewal report: Existing permits expire on March 31.",
    "Here is the settlement update. In Q4 we switched to asynchronous queues.",
  ]) {
    fs.writeFileSync(file, normal);
    assert.equal(await runCli(["fix", file, "--auto", "--no-llm"], makeMemoryIo({ cwd: root, cfgDir })), 0);
    assert.equal(fs.readFileSync(file, "utf8"), normal);
  }
});

test("an introduction and stock opener have disjoint edits, including next to inline code", async (t) => {
  const { root, cfgDir } = makeTempWorkspace();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "notice.md");
  for (const [input, expected] of [
    ["# 退款申请办法\n\n好的，以下是更新后的退款申请办法。\n\n周五截止。", "# 退款申请办法\n\n周五截止。"],
    ["好的，以下是为您整理的通知：\n值得注意的是，本周五 18:00 起停止接单，已付款订单仍可查询。", "本周五 18:00 起停止接单，已付款订单仍可查询。"],
    ["好的，以下是通知：`pnpm` 用户须在周五前升级。", "`pnpm` 用户须在周五前升级。"],
    ["Certainly, here is your draft: It's worth noting that applications close at 6 PM Friday.", "Applications close at 6 PM Friday."],
    ["Here is your draft: `pnpm` users have until 6 PM Friday.", "`pnpm` users have until 6 PM Friday."],
  ]) {
    fs.writeFileSync(file, input);
    const io = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["fix", file, "--auto", "--no-llm"], io), 0, io.getStdout());
    assert.equal(fs.readFileSync(file, "utf8").trim(), expected);
  }
});

test("dislop fix --auto clears safe Defect:error items and Interactive TTY state machine handles y/n/u/p/e/A/q", async () => {
  const { root, cfgDir } = makeTempWorkspace();
  try {
    // 1. Batch `dislop fix --auto` removes safe chatbot wrapper (`Defect: error`) -> exits 0
    const batchFile = path.join(root, "batch.md");
    fs.writeFileSync(
      batchFile,
      "Certainly! Here is your summary.\n\nIt is worth noting that throughput reached 950 req/s.\n",
      "utf8",
    );
    const ioAuto = makeMemoryIo({ cwd: root, cfgDir });
    const autoCode = await runCli(["fix", "batch.md", "--auto", "--no-llm"], ioAuto);
    assert.equal(autoCode, 0);
    assert.equal(fs.readFileSync(batchFile, "utf8").trim(), "Throughput reached 950 req/s.");

    // 2. Interactive TTY state machine:
    // Hunk 1 (Defect:error manual [TODO]) -> press 'p' (copy prompt), then 'u' (undo back to Hunk 1!),
    // then 'e' ($EDITOR drops 42ms -> triggers Fact Gate [y/N] -> press 'n' to reject bad edit!),
    // then 'e' again ($EDITOR keeps 42ms and fills owner -> saved!),
    // Hunk 2 (Suggestion:strong throat-clearing) -> press 'y' (accept), then exits cleanly with code 0!
    const ttyFile = path.join(root, "interactive.md");
    fs.writeFileSync(
      ttyFile,
      "Assign ticket to [TODO] with 42ms budget.\n\nIt is worth noting that backups run nightly.\n",
      "utf8",
    );

    const copiedPrompts = [];
    let editorCallCount = 0;
    const ioTty = makeMemoryIo({
      cwd: root,
      cfgDir,
      isTty: true,
      // Keys:
      // 1) 'p' on Hunk 1 -> advances to Hunk 2
      // 2) 'u' on Hunk 2 -> reverts back to Hunk 1
      // 3) 'e' on Hunk 1 -> editor call #1 drops '42ms' -> Fact Gate asks [y/N] -> 'n' discards edit
      // 4) 'e' on Hunk 1 -> editor call #2 preserves '42ms' -> advances to Hunk 2
      // 5) 'y' on Hunk 2 -> accepts throat-clearing cleanup -> loop ends & writes file!
      keys: ["p", "u", "e", "n", "e", "y"],
      clipboardRunner: async (txt) => {
        copiedPrompts.push(txt);
        return true;
      },
      editorRunner: async () => {
        editorCallCount += 1;
        if (editorCallCount === 1) {
          return "Assign ticket to @alice without latency number."; // drops 42ms!
        }
        return "Assign ticket to @alice with 42ms budget.";
      },
    });

    const ttyExit = await runCli(["fix", "interactive.md", "--no-llm"], ioTty);
    // Note: Hunk 1 was manually edited via $EDITOR so `_applied` is true -> 0 unresolved Defect:error -> exit 0!
    assert.equal(ttyExit, 0);
    assert.equal(copiedPrompts.length, 1);
    assert.equal(editorCallCount, 2);
    assert.match(ioTty.getStdout(), /Fact check notice:/);

    const finalContent = fs.readFileSync(ttyFile, "utf8");
    assert.equal(
      finalContent,
      "Assign ticket to @alice with 42ms budget.\n\nBackups run nightly.\n",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Subcommands (init, login/logout, voice, model, packs, verify, doctor) and Local Stdio MCP server work end-to-end", async () => {
  const { root, cfgDir } = makeTempWorkspace();
  try {
    // init
    const ioInit = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init"], ioInit), 0);
    assert.ok(fs.existsSync(path.join(root, ".dislop.json")));

    // login & logout
    const ioLogin = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["login", "--token", "dslp_test_token_123"], ioLogin), 0);
    assert.ok(fs.existsSync(path.join(cfgDir, "credentials.json")));

    // voice extract & show & clear
    const handWritten = path.join(root, "author.md");
    fs.writeFileSync(
      handWritten,
      "I debugged the WAL lock at 2am. However, the replica caught up in 8 seconds. Specifically, we tuned max_wal_size.\n",
      "utf8",
    );
    const ioVoice = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["voice", "extract", "author.md", "--no-llm", "--json"], ioVoice), 0);
    const voiceProfile = JSON.parse(ioVoice.getStdout());
    assert.equal(voiceProfile.schema, "dislop.voice/1");
    assert.ok(voiceProfile.preferredConnectors.includes("however"));

    // model pull, list, rm
    const ioModel = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["model", "pull", "qwen2.5-1.5b-instruct"], ioModel), 0);
    const ioDoctor = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["doctor", "--json"], ioDoctor), 0);
    const docJson = JSON.parse(ioDoctor.getStdout());
    assert.equal(docJson.cloudAuthenticated, true);
    assert.deepEqual(docJson.localModels.installed, ["qwen2.5-1.5b-instruct"]);

    // Verify --help, model list, model pull, doctor, and check --engine local surface missing Ollama clearly
    const missingOllamaEnv = {
      DISLOP_CONFIG_DIR: cfgDir,
      DISLOP_ASSUME_NO_OLLAMA: "1",
      DISLOP_FORCE_NON_TTY: "1",
    };
    const ioHelpMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["--help"], ioHelpMissing), 0);
    assert.match(ioHelpMissing.getStdout(), /Tier 3 Local LLM Prerequisite \(Ollama\)/);
    assert.match(ioHelpMissing.getStdout(), /Ollama is MISSING on this machine/);

    const ioModelListMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["model", "list"], ioModelListMissing), 0);
    assert.match(ioModelListMissing.getStdout(), /Warning: Ollama is missing on this machine/);

    const ioModelPullMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["model", "pull", "qwen2.5-1.5b-instruct"], ioModelPullMissing), 2);
    assert.match(ioModelPullMissing.getStderr(), /Ollama is missing on this machine/);

    // Custom loopback OpenAI-compatible endpoints (e.g. mlx_lm.server) register without requiring Ollama, while non-loopback is rejected
    const ioCustomLoopback = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(
      await runCli(["model", "pull", "custom-mlx-slm", "--endpoint", "http://127.0.0.1:8080/v1"], ioCustomLoopback),
      0,
    );
    assert.equal(await runCli(["model", "rm", "custom-mlx-slm"], makeMemoryIo({ cwd: root, cfgDir })), 0);
    const ioCustomRemote = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(
      await runCli(["model", "pull", "custom-mlx-slm", "--endpoint", "https://api.example.com/v1"], ioCustomRemote),
      2,
    );

    const ioDoctorMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["doctor", "--json"], ioDoctorMissing), 0);
    assert.equal(JSON.parse(ioDoctorMissing.getStdout()).localModels.ollamaInstalled, false);
    const ioModelListJson = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["model", "list", "--json"], ioModelListJson), 0);
    assert.ok("qwen3-4b-instruct-2507" in JSON.parse(ioModelListJson.getStdout()).catalog);

    assert.equal(await runCli(["model", "rm", "qwen2.5-1.5b-instruct"], makeMemoryIo({ cwd: root, cfgDir })), 0);

    // Without .dislop.json or installed model, `check --engine local` falls back to deterministic (exit 0) and warns Ollama is missing
    const ioCheckLocalMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["check", "author.md", "--engine", "local"], ioCheckLocalMissing), 0);
    assert.match(ioCheckLocalMissing.getStderr(), /Ollama is missing on this machine/);

    // With global config pointing to local-ollama:11434 and Ollama missing, explicit `--engine local` exits 2 telling user Ollama is missing
    assert.equal(await runCli(["init", "--global", "--force"], makeMemoryIo({ cwd: root, cfgDir })), 0);
    const ioCheckLocalConfiguredMissing = { ...makeMemoryIo({ cwd: root, cfgDir }), env: missingOllamaEnv };
    assert.equal(await runCli(["check", "author.md", "--engine", "local"], ioCheckLocalConfiguredMissing), 2);
    assert.match(ioCheckLocalConfiguredMissing.getStderr(), /Ollama is missing on this machine/);
    fs.unlinkSync(path.join(cfgDir, "config.json"));
    fs.unlinkSync(path.join(root, ".dislop.json"));
    assert.equal(await runCli(["logout"], makeMemoryIo({ cwd: root, cfgDir })), 0);

    // verify <before> <after>
    const beforeFile = path.join(root, "before.md");
    const afterGood = path.join(root, "after-good.md");
    const afterBad = path.join(root, "after-bad.md");
    fs.writeFileSync(beforeFile, "It is worth noting that PostgreSQL p95 latency was 14ms.\n", "utf8");
    fs.writeFileSync(afterGood, "PostgreSQL p95 latency was 14ms.\n", "utf8");
    fs.writeFileSync(afterBad, "PostgreSQL latency improved.\n", "utf8");

    assert.equal(await runCli(["verify", "before.md", "after-good.md"], makeMemoryIo({ cwd: root, cfgDir })), 0);
    assert.equal(await runCli(["verify", "before.md", "after-bad.md"], makeMemoryIo({ cwd: root, cfgDir })), 1);

    // Local Stdio MCP JSON-RPC handlers
    const initReply = await handleMcpJsonRpcRequest(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(initReply.result.serverInfo.name, "dislop");

    const checkReply = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "dislop_check",
          arguments: {
            text: "Certainly! Here is your draft.\n\nThroughput stayed at 800 req/s.",
            format: "md",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(checkReply.result.structuredContent.summary.defects.error, 1);

    const verifyReply = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "dislop_verify",
          arguments: {
            beforeText: "Throughput stayed at 800 req/s.",
            afterText: "Throughput stayed high.",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(verifyReply.result.structuredContent.ok, false);

    // Strict schema & argument guards (prevent silent false-pass and accidental disk writes)
    const toolsListReply = await handleMcpJsonRpcRequest(
      { jsonrpc: "2.0", id: 4, method: "tools/list" },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(toolsListReply.result.tools.length, 4);
    for (const t of toolsListReply.result.tools) {
      assert.equal(t.inputSchema.additionalProperties, false);
    }

    // Cloud field names (before/after) or missing/non-string fields must return isError: true instead of ok: true
    const wrongFieldVerify = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "dislop_verify",
          arguments: {
            before: "Latency stayed at 37ms.",
            after: "Latency improved.",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(wrongFieldVerify.result.isError, true);
    assert.match(wrongFieldVerify.result.content[0].text, /Unknown argument 'before'/);

    const missingAfterVerify = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "dislop_verify",
          arguments: {
            beforeText: "Latency stayed at 37ms.",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(missingAfterVerify.result.isError, true);
    assert.match(missingAfterVerify.result.content[0].text, /requires 'afterText'/);

    // Explicit empty afterText ("") is a valid string and must fail fact check when numbers are deleted
    const emptyRevisionVerify = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: {
          name: "dislop_verify",
          arguments: {
            beforeText: "Latency stayed at 37ms.",
            afterText: "",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(emptyRevisionVerify.result.isError, undefined);
    assert.equal(emptyRevisionVerify.result.structuredContent.ok, false);

    // Misspelled dryRun (e.g. dry_run: true) or string "false" must fail closed before mutating disk
    const fixGuardFile = path.join(root, "guard-fix.md");
    const fixGuardOriginal = "Certainly! Here is your summary.\n\nLatency stayed at 37ms.\n";
    fs.writeFileSync(fixGuardFile, fixGuardOriginal, "utf8");
    const misspelledDryRun = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: {
          name: "dislop_fix_safe",
          arguments: {
            filePath: "guard-fix.md",
            dry_run: true,
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(misspelledDryRun.result.isError, true);
    assert.equal(fs.readFileSync(fixGuardFile, "utf8"), fixGuardOriginal);

    const stringDryRun = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 9,
        method: "tools/call",
        params: {
          name: "dislop_fix_safe",
          arguments: {
            filePath: "guard-fix.md",
            dryRun: "false",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(stringDryRun.result.isError, true);
    assert.equal(fs.readFileSync(fixGuardFile, "utf8"), fixGuardOriginal);

    // dislop_check rejects passing both filePath and text, or cloud singular 'pack'
    const bothCheckArgs = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: {
          name: "dislop_check",
          arguments: {
            filePath: "guard-fix.md",
            text: "Inline text",
          },
        },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(bothCheckArgs.result.isError, true);

    const unknownToolReply = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: { name: "dislop_nonexistent", arguments: {} },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(unknownToolReply.error.code, -32601);

    const malformedNameReply = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: { name: Object.create(null), arguments: {} },
      },
      { cwd: root, env: { DISLOP_CONFIG_DIR: cfgDir } },
    );
    assert.equal(malformedNameReply.error.code, -32602);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("End-to-end 7-Step LLM Pipeline with BYOK mock, custom .pack.md, zh/prose auto-detection, and common/web-ui checks", async () => {
  const { root, cfgDir } = makeTempWorkspace();
  try {
    // 1. Custom .pack.md + mocked BYOK LLM response + Fact Gate protection
    const customPackPath = path.join(root, "academic.pack.md");
    fs.writeFileSync(
      customPackPath,
      [
        "---",
        "name: academic-en",
        "languages: [en]",
        "formats: [md]",
        "rules:",
        "  - id: vague-attribution",
        "    priority: strong",
        "---",
        "",
        "1. **vague-attribution**: Ask for citations on unsourced claims.",
      ].join("\n"),
      "utf8",
    );

    const draftPath = path.join(root, "paper.md");
    fs.writeFileSync(
      draftPath,
      "Studies have shown that batching cuts tail latency by 37%.\n",
      "utf8",
    );

    fs.writeFileSync(
      path.join(root, ".dislop.local.json"),
      JSON.stringify({
        routing: "byok",
        providers: {
          mock: {
            protocol: "openai",
            baseUrl: "http://127.0.0.1:11434/v1",
            apiKey: "test",
            model: "mock-llm",
            structuredOutput: "json_object",
          },
        },
      }),
      "utf8",
    );

    const ioByok = {
      ...makeMemoryIo({ cwd: root, cfgDir }),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    documentToneAnchor: "Empirical systems paper.",
                    items: [
                      {
                        ruleId: "academic-en/vague-attribution",
                        targetId: "P1-S1",
                        priority: "strong",
                        fixSafety: "safe",
                        actionType: "replace",
                        originalQuote:
                          "Studies have shown that batching cuts tail latency by 37%.",
                        // Intentionally drops '37%' so Step 5 Fact Gate must intercept & downgrade!
                        suggestedReplacement: "Batching cuts tail latency.",
                        reason: "Unsourced claim.",
                        rewritePrompt: "Cite the benchmark dataset: [paper or benchmark]",
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
    };

    const byokCode = await runCli(
      ["check", "paper.md", "--pack", "./academic.pack.md", "--json"],
      ioByok,
    );
    assert.equal(byokCode, 0);
    const byokReport = JSON.parse(ioByok.getStdout());
    assert.equal(byokReport.engine, "byok:mock-llm");
    assert.equal(byokReport.documentToneAnchor, "Empirical systems paper.");
    assert.equal(byokReport.items.length, 1);
    assert.equal(byokReport.items[0].fixSafety, "manual"); // Fact Gate downgraded because 37% was dropped!
    assert.match(byokReport.items[0].verificationNote, /37/);

    // 2. Chinese document auto-mounts `zh/prose` and `dislop fix --auto` deletes zero-info macro opener
    const zhPath = path.join(root, "post-zh.md");
    fs.writeFileSync(
      zhPath,
      "在当今数字化转型的浪潮下，这一举措无疑具有深远的战略意义。\n\n队列批处理将峰值延迟压到了 18 毫秒。\n",
      "utf8",
    );
    const ioZh = makeMemoryIo({ cwd: root, cfgDir });
    const zhCode = await runCli(["fix", "post-zh.md", "--auto", "--no-llm"], ioZh);
    assert.equal(zhCode, 0);
    assert.equal(fs.readFileSync(zhPath, "utf8").trim(), "队列批处理将峰值延迟压到了 18 毫秒。");

    // 3. Multi-modal HTML + SVG checks via `common/web-ui` + `common/artifact-qa`
    const uiPath = path.join(root, "hero.html");
    fs.writeFileSync(
      uiPath,
      `<div class="bg-gradient-to-r from-purple-600 to-pink-500"><a href="#">Get Started</a><button disabled>Submit</button></div>\n`,
      "utf8",
    );
    const ioUi = makeMemoryIo({ cwd: root, cfgDir });
    const uiCode = await runCli(["check", "hero.html", "--json", "--no-llm"], ioUi);
    assert.equal(uiCode, 1); // `<a href="#">` in HTML markup is a Defect: error!
    const uiReport = JSON.parse(ioUi.getStdout());
    const uiRules = uiReport.items.map((i) => i.ruleId);
    assert.ok(uiRules.includes("common/core/artifact-qa/placeholder-dead-link"));
    assert.ok(uiRules.includes("common/modality/web-ui/unexplained-disabled-button"));
    assert.ok(uiRules.includes("common/modality/web-ui/neon-ai-gradient"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Config ignore patterns and --concurrency preserve deterministic order and validate bounds", async () => {
  const { root, cfgDir } = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(root, ".private"), { recursive: true });
    fs.writeFileSync(path.join(root, ".private", "secret.md"), "Certainly! Here is a draft.\n", "utf8");
    fs.writeFileSync(path.join(root, "a.md"), "Latency stayed at 11ms.\n", "utf8");
    fs.writeFileSync(path.join(root, "b.md"), "Throughput reached 900 req/s.\n", "utf8");
    fs.writeFileSync(
      path.join(root, ".dislop.local.json"),
      JSON.stringify({ ignore: [".private/**"] }),
      "utf8",
    );

    const ioDir = makeMemoryIo({ cwd: root, cfgDir });
    const dirCode = await runCli(["check", ".", "--no-llm", "--concurrency", "2", "--json"], ioDir);
    assert.equal(dirCode, 0);
    const reports = JSON.parse(ioDir.getStdout());
    assert.deepEqual(
      reports.map((r) => r.file),
      ["a.md", "b.md"],
    );

    // Ignored path is consistently skipped even when passed directly by hooks/wrappers (R7)
    const ioExplicit = makeMemoryIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", ".private/secret.md", "--no-llm", "--json"], ioExplicit), 0);
    assert.deepEqual(JSON.parse(ioExplicit.getStdout()), []);

    // Invalid --concurrency flags exit 2
    assert.equal(await runCli(["check", "a.md", "--concurrency", "0"], makeMemoryIo({ cwd: root, cfgDir })), 2);
    assert.equal(await runCli(["check", "a.md", "--concurrency", "abc"], makeMemoryIo({ cwd: root, cfgDir })), 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
