import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { scanRecentBashDeliverables } from "../src/commands/hook.mjs";
import { BUILTIN_GENRES, normalizeGenreValue, resolveLayeredConfig } from "../src/kernel/config.mjs";
import { verifyBaselineFacts, verifyDocumentRevision } from "../src/kernel/fact-gate.mjs";
import { finalizeReportItems, runDocumentPipeline } from "../src/kernel/pipeline.mjs";
import { handleMcpJsonRpcRequest } from "../src/mcp/stdio-server.mjs";
import { formatAgentReports, formatGithubReports, formatTextReports } from "../src/runners/reporters.mjs";
import { invokeCloudProvider } from "../src/runtime/providers/cloud.mjs";

function makeIo({ cwd, cfgDir, stdinText = undefined, extraEnv = {} }) {
  let out = "";
  let err = "";
  return {
    cwd,
    env: {
      ...process.env,
      DISLOP_CONFIG_DIR: cfgDir,
      DISLOP_FORCE_NON_TTY: "1",
      ...extraEnv,
    },
    ...(stdinText !== undefined ? { stdinText } : {}),
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (chunk) => { out += String(chunk); } },
    stderr: { isTTY: false, write: (chunk) => { err += String(chunk); } },
    getStdout: () => out,
    getStderr: () => err,
  };
}

test("Deprecated --lang alias works across check, fix, and verify with single-line stderr notice and clean stdout", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-lang-alias-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    const zhDoc = path.join(root, "note.md");
    fs.writeFileSync(zhDoc, "PostgreSQL latency stayed at 18ms across 4 replicas.\n", "utf8");

    // 1. `check --lang zh --json`: pure JSON on stdout, deprecation on stderr, maps docLang + reportLang
    const ioJson = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", zhDoc, "--lang", "zh", "--no-llm", "--json"], ioJson), 0);
    const report = JSON.parse(ioJson.getStdout());
    assert.deepEqual(report.languages, ["zh"]);
    const stderrLines = ioJson.getStderr().trim().split("\n").filter(Boolean);
    assert.equal(stderrLines.length, 1);
    assert.match(stderrLines[0], /--lang.*deprecated/i);
    assert.equal(ioJson.getStdout().includes("deprecated"), false);

    // 2. `check --lang zh` text output renders localized Chinese report
    const ioText = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", zhDoc, "--lang", "zh", "--no-llm"], ioText), 0);
    assert.match(ioText.getStdout(), /\u672a\u53d1\u73b0\u5df2\u77e5\u786c\u4f24\u6216\u53bb\u5473\u5efa\u8bae/);
    assert.match(ioText.getStderr(), /--lang.*deprecated/i);

    // 3. `fix --auto --lang en` works without failing option parsing
    const fixPath = path.join(root, "fixable.md");
    fs.writeFileSync(fixPath, "Certainly! Here is the draft.\n\nLatency stayed at 18ms.\n", "utf8");
    const ioFix = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["fix", fixPath, "--auto", "--lang", "en", "--no-llm"], ioFix), 0);
    assert.match(ioFix.getStderr(), /--lang.*deprecated/i);
    assert.equal(fs.readFileSync(fixPath, "utf8").includes("Certainly!"), false);

    // 4. `verify --lang en` works
    const afterPath = path.join(root, "after.md");
    fs.writeFileSync(afterPath, "PostgreSQL latency stayed at 18ms across 4 replicas.\n", "utf8");
    const ioVerify = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["verify", zhDoc, afterPath, "--lang", "en"], ioVerify), 0);
    assert.match(ioVerify.getStderr(), /--lang.*deprecated/i);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Explicit ignored file target prints stderr notice while --no-ignore inspects ignored paths", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-no-ignore-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    fs.mkdirSync(path.join(root, "private"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".dislop.json"),
      JSON.stringify({ routing: "local", ignore: ["private/**"] }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(root, "private", "draft.md"),
      "Finish [TODO: add benchmarks] before launch.\n",
      "utf8",
    );
    fs.writeFileSync(path.join(root, "public.md"), "Latency dropped from 120ms to 18ms.\n", "utf8");

    // 1. Explicit ignored file emits clear stderr warning and keeps backwards-compatible empty JSON stdout
    const ioSkipped = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", "private/draft.md", "--no-llm", "--json"], ioSkipped), 0);
    assert.deepEqual(JSON.parse(ioSkipped.getStdout()), []);
    assert.match(
      ioSkipped.getStderr(),
      /Skipping ignored file private\/draft\.md \(matched \.dislop\.json ignore\); pass --no-ignore to inspect\./,
    );

    // 2. Directory scan does NOT emit explicit-file skip warning
    const ioDir = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", ".", "--no-llm", "--json"], ioDir), 0);
    assert.equal(ioDir.getStderr().includes("Skipping ignored file"), false);

    // 3. `--no-ignore` inspects the ignored file and catches the Defect (exit 1)
    const ioForce = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", "private/draft.md", "--no-ignore", "--no-llm", "--json"], ioForce),
      1,
    );
    const forcedReport = JSON.parse(ioForce.getStdout());
    assert.equal(forcedReport.file, "private/draft.md");
    assert.ok(forcedReport.items.some((i) => i.ruleId === "common/core/artifact-qa/unfilled-placeholder"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Reporters: stdin --format diff, empty SARIF envelope, --format github escaping, and localized ZH coverage notice", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-reporters-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    // 1. `dislop check - --format diff` reads from `doc.rawSource` and outputs unified diff
    const ioDiff = makeIo({
      cwd: root,
      cfgDir,
      stdinText: "Certainly! Here is the draft.\n\nLatency stayed at 12ms.\n",
    });
    assert.equal(await runCli(["check", "-", "--format", "diff", "--no-llm"], ioDiff), 1);
    const diffOut = ioDiff.getStdout();
    assert.match(diffOut, /--- a\/stdin\.md/);
    assert.match(diffOut, /\+\+\+ b\/stdin\.md/);
    assert.match(diffOut, /-Certainly! Here is the draft\./);

    // 2. `--format sarif` when 0 files match emits valid empty SARIF 2.1.0 JSON envelope
    fs.mkdirSync(path.join(root, "ignored"), { recursive: true });
    fs.writeFileSync(path.join(root, ".dislop.json"), JSON.stringify({ ignore: ["ignored/**"] }), "utf8");
    fs.writeFileSync(path.join(root, "ignored", "a.md"), "Clean note.\n", "utf8");
    const ioSarif = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", "ignored/a.md", "--format", "sarif", "--no-llm"], ioSarif), 0);
    const sarif = JSON.parse(ioSarif.getStdout());
    assert.equal(sarif.version, "2.1.0");
    assert.equal(sarif.runs[0].tool.driver.name, "dislop");
    assert.deepEqual(sarif.runs[0].results, []);

    // 3. `--format github` maps error/warning/strong/moderate and escapes %, \r, \n, :, ,
    const ghOutput = formatGithubReports([
      {
        report: {
          file: "docs/a:b,c%1.md",
          items: [
            {
              kind: "defect",
              severity: "error",
              ruleId: "common/core/artifact-qa/unfilled-placeholder",
              line: 3,
              reason: "Found 100% placeholder\r\nreplace now",
            },
            {
              kind: "defect",
              severity: "warning",
              ruleId: "common/core/artifact-qa/local-path-leak",
              line: 7,
              reason: "Local path leaked",
            },
            {
              kind: "suggestion",
              priority: "strong",
              ruleId: "en/core/prose/throat-clearing",
              line: 9,
              reason: "Filler opener",
            },
            {
              kind: "suggestion",
              priority: "hint",
              ruleId: "dislop/unused-ignore-directive",
              line: 12,
              reason: "Unused waiver",
            },
          ],
        },
      },
    ]);
    const ghLines = ghOutput.trim().split("\n");
    assert.equal(ghLines.length, 4);
    assert.equal(
      ghLines[0],
      "::error file=docs/a%3Ab%2Cc%251.md,line=3::[common/core/artifact-qa/unfilled-placeholder] Found 100%25 placeholder%0D%0Areplace now",
    );
    assert.equal(
      ghLines[1],
      "::warning file=docs/a%3Ab%2Cc%251.md,line=7::[common/core/artifact-qa/local-path-leak] Local path leaked",
    );
    assert.equal(
      ghLines[2],
      "::warning file=docs/a%3Ab%2Cc%251.md,line=9::[en/core/prose/throat-clearing] Filler opener",
    );
    assert.equal(
      ghLines[3],
      "::notice file=docs/a%3Ab%2Cc%251.md,line=12::[dislop/unused-ignore-directive] Unused waiver",
    );

    // 4. `report.coverage.notice` localizes cleanly under `--report-lang zh`
    const svgPath = path.join(root, "icon.svg");
    fs.writeFileSync(svgPath, '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>\n', "utf8");
    const ioZhSvgJson = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", svgPath, "--report-lang", "zh", "--no-llm", "--json"], ioZhSvgJson),
      0,
    );
    const svgReport = JSON.parse(ioZhSvgJson.getStdout());
    assert.equal(svgReport.coverage.segmentCount, 0);
    assert.match(svgReport.coverage.notice, /\u672a\u63d0\u53d6\u5230/);
    const ioZhSvgText = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", svgPath, "--report-lang", "zh", "--no-llm"], ioZhSvgText), 0);
    assert.match(ioZhSvgText.getStdout(), /\u63d0\u793a:.*\u672a\u63d0\u53d6\u5230/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("--report-unused-ignores flags stale waivers, respects used waivers, and surfaces skippedPromptOnlyPacks + lowCoverageWarning + override warnings", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-ignores-coverage-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    // 1. `--report-unused-ignores`
    const mdPath = path.join(root, "waivers.md");
    fs.writeFileSync(
      mdPath,
      [
        "<!-- dislop-disable-next-line -->",
        "Latency dropped from 120ms to 18ms.",
        "",
        "<!-- dislop-disable-next-line -->",
        "Keep [TODO: intentional template] here.",
        "",
        "<!-- dislop-disable-next-line throat-clearing -->",
        "It is worth noting that batching cut memory by 40%.",
        "",
        "<!-- dislop-disable-next-line throat-clearing -->",
        "Clean sentence with no throat clearing.",
      ].join("\n"),
      "utf8",
    );

    const ioUnused = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", mdPath, "--report-unused-ignores", "--no-llm", "--json"], ioUnused),
      0,
    );
    const unusedRep = JSON.parse(ioUnused.getStdout());
    const unusedItems = unusedRep.items.filter((i) => i.ruleId === "dislop/unused-ignore-directive");
    assert.equal(unusedItems.length, 2);
    assert.deepEqual(
      unusedItems.map((i) => i.line),
      [1, 10],
    );
    assert.ok(unusedItems.every((i) => i.kind === "suggestion" && i.priority === "hint"));
    assert.equal(unusedRep.coverage.unusedIgnores.length, 2);
    // The used rule-scoped waiver on line 7 suppressed throat-clearing on line 8!
    assert.equal(
      unusedRep.items.some((i) => i.ruleId === "en/core/prose/throat-clearing"),
      false,
    );

    // 2. `skippedPromptOnlyPacks` + override core-omission warnings
    fs.mkdirSync(path.join(root, ".dislop"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".dislop", "custom.pack.md"),
      [
        "---",
        "name: custom/poster-notes",
        "version: 1.0.0",
        "formats: [md]",
        "---",
        "### avoid-cliche",
        "Avoid generic taglines.",
      ].join("\n"),
      "utf8",
    );
    fs.mkdirSync(path.join(root, "slides"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".dislop.json"),
      JSON.stringify({
        routing: "local",
        extraPacks: ["./.dislop/custom.pack.md"],
        overrides: [{ files: ["slides/**"], packs: ["slide-deck"] }],
      }),
      "utf8",
    );
    const cleanMd = path.join(root, "clean.md");
    fs.writeFileSync(cleanMd, "Batch jobs run every 15 minutes.\n", "utf8");
    const slideMd = path.join(root, "slides", "deck.md");
    fs.writeFileSync(slideMd, "Slide overview text.\n", "utf8");

    const ioSkip = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", cleanMd, "--no-llm", "--json"], ioSkip), 0);
    const skipRep = JSON.parse(ioSkip.getStdout());
    assert.deepEqual(skipRep.coverage.skippedPromptOnlyPacks, ["custom/poster-notes"]);

    const ioSkipText = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", cleanMd, "--no-llm"], ioSkipText), 0);
    assert.match(ioSkipText.getStdout(), /Prompt-only pack\(s\) skipped.*custom\/poster-notes/);

    const ioSkipAgent = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", cleanMd, "--no-llm", "--format", "agent"], ioSkipAgent), 0);
    assert.match(ioSkipAgent.getStdout(), /skippedPromptOnlyPacks=custom\/poster-notes/);

    const ioOv = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", slideMd, "--no-llm", "--json"], ioOv), 0);
    const ovRep = JSON.parse(ioOv.getStdout());
    assert.ok(Array.isArray(ovRep.coverage.warnings));
    assert.ok(ovRep.coverage.warnings.some((w) => w.includes("core/prose")));

    // 3. `lowCoverageWarning` rendering in text & agent reporters
    const fakeResult = {
      report: {
        file: "app.html",
        engine: "deterministic",
        mountedPacks: ["common/core/artifact-qa"],
        coverage: {
          segmentCount: 3,
          status: "inspected",
          lowCoverageWarning: "Large HTML file (53KB) yielded only 88 chars; likely JS-hydrated.",
        },
        summary: { defects: { error: 0, warning: 0 }, suggestions: { strong: 0, moderate: 0, hint: 0 } },
        items: [],
      },
    };
    assert.match(formatTextReports([fakeResult]), /Warning: Large HTML file/);
    assert.match(formatAgentReports([fakeResult]), /# warning: Large HTML file/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("wechat-im genre registration and genre-over-core bare-rule deduplication work cleanly", async () => {
  assert.ok(BUILTIN_GENRES.includes("wechat-im"));
  assert.deepEqual(normalizeGenreValue("wechat-im"), ["wechat-im"]);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-genre-dedup-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    const essayPath = path.join(root, "essay.md");
    fs.writeFileSync(
      essayPath,
      "The station clock — brass-rimmed — stopped at 4:10 — right before the rain — leaving the platform empty.\n",
      "utf8",
    );
    const ioEssay = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(["check", essayPath, "--genre", "essay", "--no-llm", "--json"], ioEssay),
      0,
    );
    const rep = JSON.parse(ioEssay.getStdout());
    const emDashHits = rep.items.filter((i) => i.ruleId.endsWith("/excessive-em-dash"));
    assert.equal(emDashHits.length, 1);
    assert.equal(emDashHits[0].ruleId, "en/genre/essay/excessive-em-dash");

    // Also test finalizeReportItems directly for genre-over-core dedup
    const deduped = finalizeReportItems(
      [
        {
          kind: "suggestion",
          pack: "en/core/prose",
          ruleId: "en/core/prose/excessive-em-dash",
          targetId: "P1-S1",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          originalQuote: "sample",
          suggestedReplacement: "",
          reason: "core",
        },
        {
          kind: "suggestion",
          pack: "en/genre/essay",
          ruleId: "en/genre/essay/excessive-em-dash",
          targetId: "P1-S1",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          originalQuote: "sample",
          suggestedReplacement: "",
          reason: "genre",
        },
      ],
      { segments: [{ id: "P1-S1", text: "sample" }] },
    );
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].ruleId, "en/genre/essay/excessive-em-dash");

    // `--genre wechat-im` is accepted by CLI without error
    const imPath = path.join(root, "im.md");
    fs.writeFileSync(imPath, "Latency dropped to 18ms.\n", "utf8");
    const ioIm = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["check", imPath, "--genre", "wechat-im", "--no-llm", "--json"], ioIm), 0);
    assert.deepEqual(JSON.parse(ioIm.getStdout()).genres, ["wechat-im"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a slow directory listing still gives the hook one eligible root file", (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "dislop-hook-scan-")));
  try {
    fs.mkdirSync(path.join(root, "0-nested"));
    for (const file of ["a.md", "b.md", "c.md", "0-nested/other.md"]) {
      fs.writeFileSync(path.join(root, file), "[TODO]\n");
    }
    const read = fs.readdirSync;
    let elapsed = 0;
    let reads = 0;
    t.mock.method(performance, "now", () => elapsed);
    t.mock.method(fs, "readdirSync", (dir, options) => {
      reads += 1;
      elapsed += 25;
      return read(dir, options).sort((a, b) => a.name.localeCompare(b.name));
    });
    const scan = (options) => scanRecentBashDeliverables(root, { ignorePatterns: ["a.md"], ...options });
    assert.deepEqual(scan({ maxMs: 0 }), []);
    assert.deepEqual(scan({ maxFiles: 0 }), []);
    assert.equal(reads, 0);
    assert.deepEqual(scan({ maxEntries: 2 }), []);
    assert.deepEqual(scan(), [path.join(root, "b.md")]);
    fs.utimesSync(path.join(root, "b.md"), 1, 1);
    assert.deepEqual(scan(), []);
    assert.equal(reads, 3);
  } finally {
    t.mock.restoreAll();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("dislop hook handles Write/Edit/MultiEdit/Bash events and dislop init --hooks merges without clobbering", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-hooks-"));
  const cfgDir = path.join(root, ".cfg");
  try {
    const badDoc = path.join(root, "report.md");
    fs.writeFileSync(badDoc, "Ship [TODO: add table] tomorrow.\n", "utf8");
    const warnDoc = path.join(root, "warn.md");
    fs.writeFileSync(warnDoc, "Read /Users/jchen/dev/notes.md before merging.\n", "utf8");
    const cleanDoc = path.join(root, "clean.md");
    fs.writeFileSync(cleanDoc, "It is worth noting that latency stayed at 12ms.\n", "utf8");

    // 1. Write event with Defect:error -> exit 2 + agent report on stderr
    const ioWriteFail = makeIo({ cwd: root, cfgDir });
    const writeEvent = JSON.stringify({
      tool_name: "Write",
      tool_input: { file_path: badDoc },
    });
    assert.equal(await runCli(["hook", "--tool-event", writeEvent], ioWriteFail), 2);
    assert.match(ioWriteFail.getStderr(), /DEFECT\(error/);
    assert.match(ioWriteFail.getStderr(), /unfilled-placeholder/);

    // 2. Edit event on suggestion-only file -> exit 0 (never blocks on prose suggestions)
    const ioEditClean = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(
        ["hook", "--tool-event", JSON.stringify({ tool_name: "Edit", tool_input: { file_path: cleanDoc } })],
        ioEditClean,
      ),
      0,
    );
    assert.equal(ioEditClean.getStderr(), "");

    // 3. `--fail-on warning` vs default `--fail-on error`
    const ioWarnDefault = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(
        ["hook", "--tool-event", JSON.stringify({ tool_name: "MultiEdit", tool_input: { file_path: warnDoc } })],
        ioWarnDefault,
      ),
      0,
    );
    const ioWarnStrict = makeIo({ cwd: root, cfgDir });
    assert.equal(
      await runCli(
        [
          "hook",
          "--fail-on",
          "warning",
          "--tool-event",
          JSON.stringify({ tool_name: "MultiEdit", tool_input: { file_path: warnDoc } }),
        ],
        ioWarnStrict,
      ),
      2,
    );
    assert.match(ioWarnStrict.getStderr(), /local-path-leak/);

    // 4. Bash event detects freshly modified deliverable while ignoring stale (>60s) files
    const staleDir = path.join(root, "bash-test");
    fs.mkdirSync(staleDir, { recursive: true });
    const staleBad = path.join(staleDir, "old.md");
    fs.writeFileSync(staleBad, "Old [TODO] draft.\n", "utf8");
    const oldTime = new Date(Date.now() - 120_000);
    fs.utimesSync(staleBad, oldTime, oldTime);

    // Only stale bad file exists -> Bash scan exits 0
    const ioBashStale = makeIo({
      cwd: staleDir,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "echo hi" } }),
    });
    assert.equal(await runCli(["hook"], ioBashStale), 0);

    // Now write a fresh bad deliverable -> Bash scan catches it and exits 2
    const freshBad = path.join(staleDir, "generated.md");
    fs.writeFileSync(freshBad, "Generated [TODO: fill stats] deck.\n", "utf8");
    const ioBashFresh = makeIo({
      cwd: staleDir,
      cfgDir,
      stdinText: JSON.stringify({ tool_name: "Bash", tool_input: { command: "node build.mjs" } }),
    });
    assert.equal(await runCli(["hook"], ioBashFresh), 2);
    assert.match(ioBashFresh.getStderr(), /generated\.md/);

    // 4b. End-of-turn Stop hook: scans fresh (<60s) deliverables, respects ignore & --fail-on, and guards against stop loops
    const stopDir = path.join(root, "stop-test");
    fs.mkdirSync(path.join(stopDir, ".private"), { recursive: true });
    fs.writeFileSync(
      path.join(stopDir, ".dislop.json"),
      JSON.stringify({ routing: "local", ignore: [".private/**"] }),
      "utf8",
    );
    // Ignored fresh bad file + stale bad file -> Stop hook exits 0
    fs.writeFileSync(path.join(stopDir, ".private", "secret.md"), "Secret [TODO: redacted] draft.\n", "utf8");
    const staleStopBad = path.join(stopDir, "old.md");
    fs.writeFileSync(staleStopBad, "Old [TODO] draft.\n", "utf8");
    fs.utimesSync(staleStopBad, oldTime, oldTime);
    const ioStopClean = makeIo({
      cwd: stopDir,
      cfgDir,
      stdinText: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false }),
    });
    assert.equal(await runCli(["hook"], ioStopClean), 0);

    // Warning-only fresh file -> Stop exits 0 under default --fail-on error, exits 2 under --fail-on warning
    fs.writeFileSync(path.join(stopDir, "warn.md"), "Read /Users/jchen/dev/notes.md before merging.\n", "utf8");
    const ioStopWarnDefault = makeIo({
      cwd: stopDir,
      cfgDir,
      stdinText: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false }),
    });
    assert.equal(await runCli(["hook"], ioStopWarnDefault), 0);
    const ioStopWarnStrict = makeIo({
      cwd: stopDir,
      cfgDir,
      stdinText: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false }),
    });
    assert.equal(await runCli(["hook", "--fail-on", "warning"], ioStopWarnStrict), 2);
    assert.match(ioStopWarnStrict.getStderr(), /local-path-leak/);

    // Error-level fresh deliverable -> Stop exits 2 with agent report
    fs.writeFileSync(path.join(stopDir, "final.md"), "Ship [TODO: add benchmarks] today.\n", "utf8");
    const ioStopFail = makeIo({
      cwd: stopDir,
      cfgDir,
      stdinText: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false }),
    });
    assert.equal(await runCli(["hook"], ioStopFail), 2);
    assert.match(ioStopFail.getStderr(), /final\.md/);
    assert.match(ioStopFail.getStderr(), /unfilled-placeholder/);

    // Loop guard: `stop_hook_active: true` immediately exits 0 even with fresh error deliverable
    const ioStopLoopGuard = makeIo({
      cwd: stopDir,
      cfgDir,
      stdinText: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: true }),
    });
    assert.equal(await runCli(["hook"], ioStopLoopGuard), 0);
    assert.equal(ioStopLoopGuard.getStderr(), "");

    // Cursor `stop` event with `workspace_roots`, `loop_count`, and `status: "aborted"`
    // Cursor's stop continuation contract expects stdout JSON `{"followup_message": "..."}` with exit `0`.
    const ioCursorStop = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({
        hook_event_name: "stop",
        status: "completed",
        loop_count: 0,
        workspace_roots: [stopDir],
      }),
    });
    assert.equal(await runCli(["hook"], ioCursorStop), 0);
    assert.equal(ioCursorStop.getStderr(), "");
    const cursorOut = JSON.parse(ioCursorStop.getStdout());
    assert.match(cursorOut.followup_message, /final\.md/);
    assert.match(cursorOut.followup_message, /unfilled-placeholder/);

    const ioCursorLoop = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({
        hook_event_name: "stop",
        status: "completed",
        loop_count: 1,
        workspace_roots: [stopDir],
      }),
    });
    assert.equal(await runCli(["hook"], ioCursorLoop), 0);
    assert.equal(ioCursorLoop.getStdout(), "");

    const ioCursorAborted = makeIo({
      cwd: root,
      cfgDir,
      stdinText: JSON.stringify({
        hook_event_name: "stop",
        status: "aborted",
        loop_count: 0,
        workspace_roots: [stopDir],
      }),
    });
    assert.equal(await runCli(["hook"], ioCursorAborted), 0);
    assert.equal(ioCursorAborted.getStdout(), "");

    // 5. `dislop init --hooks [claude|codex|cursor]` defaults to `--mode stop`, supports explicit `--mode post-tool`, rejects invalid `--mode`, and merges cleanly
    const ioDryCursorStop = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "cursor", "--dry-run"], ioDryCursorStop), 0);
    const cursorStopTpl = JSON.parse(ioDryCursorStop.getStdout());
    assert.equal(cursorStopTpl.version, 1);
    assert.equal(cursorStopTpl.hooks.stop[0].command, "npx --yes dislop hook");
    assert.equal(cursorStopTpl.hooks.afterFileEdit, undefined);

    const ioDryCursorPost = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "cursor", "--mode", "post-tool", "--dry-run"], ioDryCursorPost), 0);
    const cursorPostTpl = JSON.parse(ioDryCursorPost.getStdout());
    assert.equal(cursorPostTpl.version, 1);
    assert.equal(cursorPostTpl.hooks.afterFileEdit[0].command, "npx --yes dislop hook");

    const ioDryWarn = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--fail-on", "warning", "--dry-run"], ioDryWarn), 0);
    const claudeWarnTpl = JSON.parse(ioDryWarn.getStdout());
    assert.equal(claudeWarnTpl.hooks.Stop[0].hooks[0].command, "npx --yes dislop hook --fail-on warning");

    // Invalid --mode rejected cleanly with exit 2
    const ioBadMode = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude", "--mode", "invalid"], ioBadMode), 2);
    assert.match(ioBadMode.getStderr(), /Invalid --mode/i);

    const ioModeWithoutHooks = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--mode", "stop"], ioModeWithoutHooks), 2);
    assert.match(ioModeWithoutHooks.getStderr(), /--mode requires --hooks/i);

    // Help text labels hooks as opt-in / off by default / Stop hook default
    const ioHelp = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["--help"], ioHelp), 0);
    assert.match(ioHelp.getStdout(), /opt-in; off by default; Stop hook default/);

    const claudeDir = path.join(root, ".claude");
    fs.mkdirSync(claudeDir, { recursive: true });
    const settingsPath = path.join(claudeDir, "settings.json");
    fs.writeFileSync(
      settingsPath,
      JSON.stringify({
        model: "claude-sonnet",
        permissions: { allow: ["Read"] },
        hooks: {
          PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo guard" }] }],
        },
      }),
      "utf8",
    );

    // Default `init --hooks claude` writes Stop hook (not PostToolUse)
    const ioInitClaude = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "claude"], ioInitClaude), 0);
    const merged1 = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    assert.equal(merged1.model, "claude-sonnet");
    assert.deepEqual(merged1.permissions, { allow: ["Read"] });
    assert.equal(merged1.hooks.PreToolUse.length, 1);
    assert.equal(merged1.hooks.Stop.length, 1);
    assert.equal(merged1.hooks.Stop[0].hooks[0].command, "npx --yes dislop hook");
    assert.equal(merged1.hooks.PostToolUse, undefined);

    // Idempotent second invocation does not duplicate Stop entries
    assert.equal(await runCli(["init", "--hooks", "claude"], makeIo({ cwd: root, cfgDir })), 0);
    const merged2 = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    assert.equal(merged2.hooks.Stop.length, 1);

    // Explicit `--mode post-tool` merges PostToolUse without clobbering PreToolUse or Stop
    assert.equal(
      await runCli(["init", "--hooks", "claude", "--mode", "post-tool"], makeIo({ cwd: root, cfgDir })),
      0,
    );
    const merged3 = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    assert.equal(merged3.hooks.PreToolUse.length, 1);
    assert.equal(merged3.hooks.Stop.length, 1);
    assert.equal(merged3.hooks.PostToolUse.length, 2);

    // Codex hook file creation: default Stop + explicit post-tool
    const ioInitCodex = makeIo({ cwd: root, cfgDir });
    assert.equal(await runCli(["init", "--hooks", "codex"], ioInitCodex), 0);
    const codexStopCfg = JSON.parse(fs.readFileSync(path.join(root, ".codex", "hooks.json"), "utf8"));
    assert.equal(codexStopCfg.hooks.Stop.length, 1);
    assert.equal(codexStopCfg.hooks.Stop[0].hooks[0].command, "npx --yes dislop hook");
    assert.equal(codexStopCfg.hooks.PostToolUse, undefined);

    assert.equal(
      await runCli(["init", "--hooks", "codex", "--mode", "post-tool"], makeIo({ cwd: root, cfgDir })),
      0,
    );
    const codexPostCfg = JSON.parse(fs.readFileSync(path.join(root, ".codex", "hooks.json"), "utf8"));
    assert.ok(codexPostCfg.hooks.PostToolUse[0].matcher.includes("apply_patch"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Cloud 3-level fallback, MCP in-memory text + dislop_fix_safe selectors, and Fact Gate v1.2 protections", async () => {
  // 1. Cloud legacy fallback uses 3-level `<lang>/core/prose/stealth-vapor`
  const cloudRes = await invokeCloudProvider({
    credentials: { accessToken: "dslp_test" },
    payload: { systemPrompt: "sys", userPrompt: "usr" },
    doc: {
      filePath: "note.md",
      format: "md",
      language: "en",
      segments: [{ id: "P1-S1", text: "Latency stayed at 12ms." }],
    },
    promptRules: [],
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        findings: [
          {
            ruleId: "legacy-unknown",
            severity: "warning",
            anchor: { quote: "Latency stayed at 12ms." },
            why: "Check phrasing.",
          },
        ],
      }),
    }),
  });
  assert.equal(cloudRes.items[0].ruleId, "en/core/prose/stealth-vapor");

  // 2. MCP `dislop_check` inline text runs in-memory (no tmpdir file) and respects `.dislop.json` overrides
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-mcp-v12-"));
  const cfgDir = path.join(root, ".cfg");
  const env = { ...process.env, DISLOP_CONFIG_DIR: cfgDir };
  try {
    fs.writeFileSync(
      path.join(root, ".dislop.json"),
      JSON.stringify({
        routing: "local",
        overrides: [{ files: ["inline.md"], genre: "tech-doc" }],
      }),
      "utf8",
    );

    const beforeTmp = new Set(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("dislop-mcp-")));
    const checkResp = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "dislop_check",
          arguments: {
            text: "Our cache makes queries 5x faster and never fails.",
            format: "md",
          },
        },
      },
      { cwd: root, env },
    );
    const afterTmp = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("dislop-mcp-") && !beforeTmp.has(f));
    assert.equal(afterTmp.length, 0);
    assert.equal(checkResp.result.structuredContent.file, "inline.md");
    assert.deepEqual(checkResp.result.structuredContent.genres, ["tech-doc"]);
    assert.ok(
      checkResp.result.structuredContent.items.some(
        (i) => i.ruleId === "en/genre/tech-doc/unanchored-multiplier",
      ),
    );

    // 3. MCP `dislop_fix_safe` accepts docLang, reportLang, modality, genre
    const fixFile = path.join(root, "mcp-fix.md");
    fs.writeFileSync(fixFile, "Certainly! Here is the summary.\n\nLatency stayed at 18ms.\n", "utf8");
    const fixResp = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "dislop_fix_safe",
          arguments: {
            filePath: "mcp-fix.md",
            docLang: "en",
            reportLang: "en",
            modality: "prose",
            genre: "tech-doc",
            dryRun: false,
          },
        },
      },
      { cwd: root, env },
    );
    assert.equal(fixResp.result.isError, undefined);
    assert.equal(fixResp.result.structuredContent.appliedCount, 1);
    assert.equal(fixResp.result.structuredContent.modified, true);
    assert.deepEqual(fixResp.result.structuredContent.report.genres, ["tech-doc"]);
    assert.equal(fs.readFileSync(fixFile, "utf8").includes("Certainly!"), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

  // 4. Fact Gate protects semver, file paths, camelCase/snake_case code identifiers, and exposes retentionRatio
  const svDrop = verifyBaselineFacts(
    "Upgrade dislop to v1.2.3 before releasing.",
    "Upgrade dislop to v1.2.4 before releasing.",
  );
  assert.equal(svDrop.ok, false);
  assert.match(svDrop.summary, /dropped semver\(s\): v1\.2\.3/);
  assert.equal(typeof svDrop.retentionRatio, "number");

  const pathDrop = verifyBaselineFacts(
    "Edit src/kernel/fact-gate.mjs and ./config.json before CI runs.",
    "Edit the gate and config before CI runs.",
  );
  assert.equal(pathDrop.ok, false);
  assert.match(pathDrop.summary, /src\/kernel\/fact-gate\.mjs/);
  assert.match(pathDrop.summary, /\.\/config\.json/);

  const idDrop = verifyBaselineFacts(
    "Call verifyBaselineFacts and check max_retries before returning.",
    "Call the verifier and check retries before returning.",
  );
  assert.equal(idDrop.ok, false);
  assert.match(idDrop.summary, /dropped code identifier\(s\): verifyBaselineFacts, max_retries/);

  // Clean revision preserving semver, file path, camelCase, snake_case, and prose slashes (req/s, CI/CD)
  const cleanRev = verifyDocumentRevision(
    "It is worth noting that v1.2.3 in src/kernel/fact-gate.mjs keeps verifyBaselineFacts and max_retries stable at 900 req/s in CI/CD.",
    "v1.2.3 in src/kernel/fact-gate.mjs keeps verifyBaselineFacts and max_retries stable at 900 req/s in CI/CD.",
  );
  assert.equal(cleanRev.ok, true, JSON.stringify(cleanRev));
  assert.ok(cleanRev.retentionRatio > 0.7 && cleanRev.retentionRatio < 1);
});
