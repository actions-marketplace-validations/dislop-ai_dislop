import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { verifyDocumentRevision } from "../src/kernel/fact-gate.mjs";
import { renderUnifiedDiff } from "../src/kernel/patcher.mjs";

function captureIo(extraEnv = {}) {
  let out = "";
  let err = "";
  return {
    io: {
      env: { ...process.env, NO_COLOR: "1", DISLOP_TEST_MODE: "1", ...extraEnv },
      stdout: {
        isTTY: false,
        write(chunk) {
          out += String(chunk);
        },
      },
      stderr: {
        isTTY: false,
        write(chunk) {
          err += String(chunk);
        },
      },
    },
    get stdout() {
      return out;
    },
    get stderr() {
      return err;
    },
  };
}

test("v1.3.3 fix --auto converges in a single pass on adjacent trailing wrappers (slop-samples/en.md)", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-v133-fix-"));
  try {
    const sampleSrc = path.resolve("slop-samples/en.md");
    const target = path.join(tmpDir, "en.md");
    fs.copyFileSync(sampleSrc, target);

    const pass1 = captureIo();
    await runCli(["fix", target, "--auto", "--no-llm"], pass1.io);
    const afterPass1 = fs.readFileSync(target, "utf8");
    assert.equal(afterPass1.includes("I hope this helps"), false, "Trailing wrapper survived pass 1");
    assert.equal(afterPass1.includes("Let me know if you'd like"), false);

    const pass2 = captureIo();
    await runCli(["fix", target, "--auto", "--no-llm"], pass2.io);
    assert.match(pass2.stdout, /applied 0 safe fix\(es\)/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.3.3 renderUnifiedDiff aligns unchanged lines via LCS instead of shifting entire remainder", () => {
  const before = [
    "Certainly! Here is your draft.",
    "",
    "# Release v2.4",
    "- Latency: 18ms",
    "- Retries: 8",
    "- Uptime: 99.95%",
  ].join("\n");
  const after = ["# Release v2.4", "- Latency: 18ms", "- Retries: 8", "- Uptime: 99.95%"].join("\n");
  const diff = renderUnifiedDiff("notes.md", before, after);
  assert.equal(diff.includes("-- Latency: 18ms"), false);
  assert.equal(diff.includes("+- Latency: 18ms"), false);
  assert.equal(diff.includes("-Certainly! Here is your draft."), true);
});

test("v1.3.3 EN chatbot-artifact catches comma/colon wrappers without false-flagging normal domain prose", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-v133-wrap-"));
  try {
    const positiveCases = [
      "Certainly, here is a polished release note for v2.4.\n\nDeploy latency fell to 14 ms.\n",
      "Sure, here's the updated summary of your postmortem.\n\nRoot cause was pool exhaustion.\n",
      "Absolutely! Here's a concise checklist for Friday.\n\n1. Verify backups.\n",
      "Great question! Let me break this down for your team.\n\nShards rebalance every 6 hours.\n",
    ];
    for (const [idx, content] of positiveCases.entries()) {
      const f = path.join(tmpDir, `pos-${idx}.md`);
      fs.writeFileSync(f, content, "utf8");
      const cap = captureIo();
      const code = await runCli(["check", f, "--no-llm", "--json"], cap.io);
      assert.equal(code, 1, `Expected exit 1 on wrapper case ${idx}`);
      const report = JSON.parse(cap.stdout);
      const items = Array.isArray(report) ? report[0].items : report.items;
      assert.equal(
        items.some((it) => it.ruleId === "en/core/artifact-qa/chatbot-artifact" && it.fixSafety === "safe"),
        true,
        `Missing safe chatbot-artifact on case ${idx}`,
      );
    }

    const cleanControls = [
      "Certainly, p95 checkout latency dropped from 42 ms to 14 ms after enabling pooling.\n",
      "Sure, the staging smoke suite passed on Node 22, but production traffic needs 4 shards.\n",
    ];
    for (const [idx, content] of cleanControls.entries()) {
      const f = path.join(tmpDir, `clean-${idx}.md`);
      fs.writeFileSync(f, content, "utf8");
      const cap = captureIo();
      const code = await runCli(["check", f, "--no-llm", "--fail-on", "warning", "--json"], cap.io);
      assert.equal(code, 0, `False positive on clean control ${idx}: ${cap.stdout}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.3.3 verifyDocumentRevision catches swapped subject-metric bindings across sentences while allowing merges", () => {
  const before = "Exports allow 8 retries. Imports allow 2 retries.";
  const swapped = "Exports allow 2 retries. Imports allow 8 retries.";
  const merged = "Exports allow 8 retries while imports allow 2 retries.";

  const swapRes = verifyDocumentRevision(before, swapped);
  assert.equal(swapRes.ok, false);
  assert.equal(swapRes.regressions.some((r) => r.id === "swapped-subject-metric"), true);

  const mergeRes = verifyDocumentRevision(before, merged);
  assert.equal(mergeRes.ok, true);
});

test("v1.3.3 dislop demo runs offline in EN and ZH with zero clone required", async () => {
  const enCap = captureIo();
  const enCode = await runCli(["demo", "--doc-lang", "en", "--json"], enCap.io);
  assert.equal(enCode, 0);
  const enData = JSON.parse(enCap.stdout);
  assert.equal(enData.initialExitCode, 1);
  assert.equal(enData.factGateDrifted.ok, false);
  assert.equal(enData.factGateClean.ok, true);

  const zhCap = captureIo();
  const zhCode = await runCli(["demo", "--doc-lang", "zh"], zhCap.io);
  assert.equal(zhCode, 0);
  assert.match(zhCap.stdout, /dislop verify/);
});
