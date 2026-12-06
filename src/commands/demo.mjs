import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyDocumentRevision } from "../kernel/fact-gate.mjs";
import { applyPatchesToText } from "../kernel/patcher.mjs";
import { arbitrateExitCode, runDocumentPipeline } from "../kernel/pipeline.mjs";
import { resolveLayeredConfig } from "../kernel/config.mjs";
import { renderReports } from "../runners/reporters.mjs";

const DEMO_SPECIMENS = {
  en: {
    filename: "release-note.md",
    original: [
      "Certainly, here is a polished release note.",
      "",
      "It is worth noting that v2.4 deploy retries stop after 8 attempts across 42 ms p95 endpoints.",
      "",
      "Read the steps in [TODO: add upgrade link] before rollout.",
    ].join("\n"),
    driftedAfter: [
      "v2.4 deploy retries stop after 3 attempts across p95 endpoints.",
      "",
      "Read the steps in docs/upgrade.md before rollout.",
    ].join("\n"),
    cleanAfter: [
      "v2.4 deploy retries stop after 8 attempts across 42 ms p95 endpoints.",
      "",
      "Read the steps in docs/upgrade.md before rollout.",
    ].join("\n"),
  },
  zh: {
    filename: "release-note.zh-CN.md",
    original: [
      "\u597d\u7684\uff0c\u4ee5\u4e0b\u662f\u4e3a\u60a8\u6574\u7406\u7684\u53d1\u7248\u8bf4\u660e\u3002",
      "",
      "\u503c\u5f97\u6ce8\u610f\u7684\u662f\uff0cv2.4 \u6838\u5fc3\u63a5\u53e3 p95 \u5ef6\u8fdf\u7a33\u5b9a\u5728 42 ms\uff0c\u90e8\u7f72\u91cd\u8bd5\u6700\u591a 8 \u6b21\u3002",
      "",
      "\u4e0a\u7ebf\u524d\u8bf7\u6838\u5bf9 [\u5f85\u8865\u5145\uff1a\u56de\u6eda\u624b\u518c\u94fe\u63a5]\u3002",
    ].join("\n"),
    driftedAfter: [
      "v2.4 \u6838\u5fc3\u63a5\u53e3\u90e8\u7f72\u91cd\u8bd5\u6700\u591a 3 \u6b21\u3002",
      "",
      "\u4e0a\u7ebf\u524d\u8bf7\u6838\u5bf9 docs/rollback.md\u3002",
    ].join("\n"),
    cleanAfter: [
      "v2.4 \u6838\u5fc3\u63a5\u53e3 p95 \u5ef6\u8fdf\u7a33\u5b9a\u5728 42 ms\uff0c\u90e8\u7f72\u91cd\u8bd5\u6700\u591a 8 \u6b21\u3002",
      "",
      "\u4e0a\u7ebf\u524d\u8bf7\u6838\u5bf9 docs/rollback.md\u3002",
    ].join("\n"),
  },
};

/**
 * `dislop demo [--doc-lang en|zh] [--json]`
 * Zero-clone, offline interactive tour of Dual-Track checking, safe auto-fix, and Fact Gate verification.
 */
export async function runDemoCommand(_targets, flags, io = {}) {
  const { stdout = process.stdout, env = process.env } = io;
  const reqLang =
    (Array.isArray(flags.docLang) && flags.docLang[0]) ||
    flags.reportLang ||
    (String(env.LANG || "").toLowerCase().startsWith("zh") ? "zh" : "en");
  const lang = String(reqLang).toLowerCase().startsWith("zh") ? "zh" : "en";
  const spec = DEMO_SPECIMENS[lang];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-demo-"));
  const sampleFile = path.join(tmpDir, spec.filename);
  try {
    fs.writeFileSync(sampleFile, `${spec.original}\n`, "utf8");
    const config = resolveLayeredConfig({
      cwd: tmpDir,
      env,
      cliFlags: { ...flags, noLlm: true, engine: "off", docLang: [lang], reportLang: lang },
    });
    const route = { tier: "off", provider: null, reason: "offline deterministic demo" };
    const initialRes = await runDocumentPipeline({
      filePath: sampleFile,
      config,
      route,
      voiceProfile: null,
      cwd: tmpDir,
    });
    const initialExit = arbitrateExitCode([initialRes], { failOn: "error", explicitFailOn: false });

    const safePatches = initialRes.items
      .filter(
        (it) =>
          it.fixSafety === "safe" &&
          (it.actionType === "delete" || (it.actionType === "replace" && it.suggestedReplacement !== "")),
      )
      .map((it) => ({
        targetId: it.targetId,
        locator: it._locator || null,
        originalQuote: it.originalQuote,
        replacement: it.actionType === "delete" ? "" : it.suggestedReplacement,
      }));
    const afterSafeFix = applyPatchesToText(spec.original, initialRes.doc, safePatches);

    const driftVerify = verifyDocumentRevision(spec.original, spec.driftedAfter);
    const cleanVerify = verifyDocumentRevision(spec.original, spec.cleanAfter);

    if (flags.json || flags.format === "json") {
      stdout.write(
        `${JSON.stringify(
          {
            lang,
            filename: spec.filename,
            initialExitCode: initialExit,
            report: initialRes.report,
            afterSafeFix,
            factGateDrifted: driftVerify,
            factGateClean: cleanVerify,
          },
          null,
          2,
        )}\n`,
      );
      return 0;
    }

    const rendered = renderReports([initialRes], "text", { lang });
    if (lang === "zh") {
      stdout.write(`=== 1. \u79bb\u7ebf\u53cc\u8f68\u68c0\u67e5 (dislop check ${spec.filename} --no-llm) -> exit ${initialExit} ===\n`);
      stdout.write(rendered);
      stdout.write(`\n=== 2. \u4e8b\u5b9e\u5b88\u6052\u95e8\u7981 (dislop verify) ===\n`);
      stdout.write(
        `  [\u62e6\u622a\u6539\u4e22\u6570\u5b57] 8 \u6b21 -> 3 \u6b21\u4e14\u4e22\u5931 42 ms: ok=${driftVerify.ok} (dropped: ${driftVerify.droppedFacts.join(", ")})\n`,
      );
      stdout.write(`  [\u653e\u884c\u5408\u89c4\u6539\u7a3f] \u4fdd\u7559 42 ms \u4e0e\u6700\u591a 8 \u6b21: ok=${cleanVerify.ok}\n\n`);
      stdout.write(`\u4e0b\u4e00\u6b65\u53ef\u76f4\u63a5\u5728\u5f53\u524d\u76ee\u5f55\u8fd0\u884c\uff1a\n`);
      stdout.write(`  npx --yes dislop check . --no-llm\n`);
      stdout.write(`  npx --yes dislop fix <file> --auto\n`);
      stdout.write(`  npx --yes dislop verify --git HEAD <file>\n`);
    } else {
      stdout.write(`=== 1. Offline Dual-Track Check (dislop check ${spec.filename} --no-llm) -> exit ${initialExit} ===\n`);
      stdout.write(rendered);
      stdout.write(`\n=== 2. Fact Gate Verification (dislop verify) ===\n`);
      stdout.write(
        `  [Blocks dropped/altered metrics] 8 attempts -> 3 attempts & dropped 42 ms: ok=${driftVerify.ok} (dropped: ${driftVerify.droppedFacts.join(", ")})\n`,
      );
      stdout.write(`  [Passes clean factual edit] 42 ms & 8 attempts preserved: ok=${cleanVerify.ok}\n\n`);
      stdout.write(`Next commands to try in your project:\n`);
      stdout.write(`  npx --yes dislop check . --no-llm\n`);
      stdout.write(`  npx --yes dislop fix <file> --auto\n`);
      stdout.write(`  npx --yes dislop verify --git HEAD <file>\n`);
    }
    return 0;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
