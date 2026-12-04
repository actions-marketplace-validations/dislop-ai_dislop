import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { resolveLayeredConfig } from "../src/kernel/config.mjs";
import { parseDocumentText } from "../src/kernel/document-model.mjs";
import { applyPatchesToText } from "../src/kernel/patcher.mjs";
import { runDocumentPipeline } from "../src/kernel/pipeline.mjs";
import { buildSlidingWindowChunks } from "../src/runtime/chunker.mjs";
import { invokeCloudProvider, validateCloudEndpointUrl } from "../src/runtime/providers/cloud.mjs";
import { resolveExecutionRoute } from "../src/runtime/router.mjs";

function makeIo(env = {}) {
  let out = "";
  let err = "";
  return {
    env: { ...process.env, ...env },
    stdout: { write: (s) => { out += s; }, isTTY: false },
    stderr: { write: (s) => { err += s; }, isTTY: false },
    stdin: { isTTY: false },
    getOut: () => out,
    getErr: () => err,
  };
}

test("v1.3.2 login rejects non-HTTPS non-loopback endpoints", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-login-sec-"));
  const io = makeIo({ DISLOP_CONFIG_DIR: home });
  const code = await runCli(
    ["login", "--token", "dslp_abc123", "--endpoint", "http://evil.example.com/v1/review", "--no-verify"],
    io,
  );
  assert.equal(code, 2);
  assert.match(io.getErr(), /https/i);
  assert.equal(fs.existsSync(path.join(home, "credentials.json")), false);
  fs.rmSync(home, { recursive: true, force: true });
});

test("v1.3.2 login verifies token live against /api/v1/account/me and preserves existing creds on 401", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-login-verify-"));
  const credPath = path.join(home, "credentials.json");

  // 1) Valid token -> verified and saved
  const ioOk = makeIo({ DISLOP_CONFIG_DIR: home });
  let verifiedUrl = "";
  ioOk.fetchImpl = async (url, init) => {
    verifiedUrl = String(url);
    assert.equal(init.headers.Authorization, "Bearer dslp_good_token");
    return new Response(
      JSON.stringify({ account: { id: "acc_1", plan: "pro", totalRemaining: 1450 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const codeOk = await runCli(
    ["login", "--token", "dslp_good_token", "--endpoint", "http://127.0.0.1:8787/v1/review"],
    ioOk,
  );
  assert.equal(codeOk, 0);
  assert.equal(verifiedUrl, "http://127.0.0.1:8787/api/v1/account/me");
  assert.match(ioOk.getOut(), /Verified and saved/i);
  assert.match(ioOk.getOut(), /plan: pro/);

  // 2) Rejected token -> fails with 2 and DOES NOT overwrite existing valid credentials
  const ioBad = makeIo({ DISLOP_CONFIG_DIR: home });
  ioBad.fetchImpl = async () => new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
  const codeBad = await runCli(
    ["login", "--token", "dslp_bad_token", "--endpoint", "http://127.0.0.1:8787/v1/review"],
    ioBad,
  );
  assert.equal(codeBad, 2);
  assert.match(ioBad.getErr(), /HTTP 401/);
  const saved = JSON.parse(fs.readFileSync(credPath, "utf8"));
  assert.equal(saved.accessToken, "dslp_good_token");

  // 3) --no-verify bypasses network check
  let called = false;
  const ioNoVerify = makeIo({ DISLOP_CONFIG_DIR: home });
  ioNoVerify.fetchImpl = async () => {
    called = true;
    throw new Error("should not be called");
  };
  const codeNoVerify = await runCli(
    ["login", "--token", "dslp_offline_token", "--endpoint", "http://127.0.0.1:8787/v1/review", "--no-verify"],
    ioNoVerify,
  );
  assert.equal(codeNoVerify, 0);
  assert.equal(called, false);
  assert.equal(JSON.parse(fs.readFileSync(credPath, "utf8")).accessToken, "dslp_offline_token");

  // 4) doctor reports offline unverified credential honestly
  const ioDoc = makeIo({ DISLOP_CONFIG_DIR: home });
  const docCode = await runCli(["doctor"], ioDoc);
  assert.equal(docCode, 0);
  assert.match(ioDoc.getOut(), /credential present \(offline; not verified\)/i);

  fs.rmSync(home, { recursive: true, force: true });
});

test("v1.3.2 cloud provider binds saved token to saved origin and sends full structured payload", async () => {
  assert.throws(() => validateCloudEndpointUrl("http://remote.invalid/v1/review"), /https/i);
  assert.equal(validateCloudEndpointUrl("http://127.0.0.1:8787/v1/review").origin, "http://127.0.0.1:8787");

  const doc = parseDocumentText("First paragraph.\n\nSecond paragraph.", "spec.md");

  // Override endpoint to a different origin -> must NOT send saved dislop.com credential
  let leakedHeader = null;
  await assert.rejects(
    () =>
      invokeCloudProvider({
        credentials: { accessToken: "dslp_prod_secret", endpoint: "https://dislop.com/api/v1/review" },
        env: { DISLOP_CLOUD_URL: "http://127.0.0.1:9999/api/v1/review" },
        doc,
        payload: { systemPrompt: "sys", userPrompt: "usr", chunkText: "First paragraph." },
        promptRules: [],
        fetchImpl: async (_url, init) => {
          leakedHeader = init?.headers?.Authorization || null;
          return new Response("{}", { status: 200 });
        },
      }),
    /origin .* does not match saved credential origin/i,
  );
  assert.equal(leakedHeader, null);

  // Matching origin -> forwards structured segments, multi-axis metadata, voiceProfile, globalToneAnchor
  let capturedBody = null;
  const res = await invokeCloudProvider({
    credentials: { accessToken: "dslp_local_tok", endpoint: "http://127.0.0.1:8787/api/v1/review" },
    env: {},
    doc,
    payload: {
      systemPrompt: "sys",
      userPrompt: "usr",
      chunkText: "First paragraph.\n\nSecond paragraph.",
    },
    promptRules: [{ fullId: "en/core/prose/filler" }],
    meta: {
      docLang: ["en"],
      reportLang: "en",
      modality: ["document"],
      genre: ["tech-doc"],
      packs: ["en/core/prose", "en/genre/tech-doc"],
      voiceProfile: { summary: "Direct engineering tone" },
      globalToneAnchor: "Direct engineering tone",
    },
    fetchImpl: async (_url, init) => {
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  assert.ok(res);
  assert.equal(capturedBody.schema, "dislop.review-request/1");
  assert.ok(Array.isArray(capturedBody.segments) && capturedBody.segments.length >= 2);
  assert.deepEqual(capturedBody.docLang, ["en"]);
  assert.equal(capturedBody.reportLang, "en");
  assert.deepEqual(capturedBody.modality, ["document"]);
  assert.deepEqual(capturedBody.genre, ["tech-doc"]);
  assert.deepEqual(capturedBody.packs, ["en/core/prose", "en/genre/tech-doc"]);
  assert.equal(capturedBody.voiceProfile.summary, "Direct engineering tone");
  assert.equal(capturedBody.globalToneAnchor, "Direct engineering tone");
});

test("v1.3.2 cloud routing chunks by maxInputChars (<=11000) and reports accurate Cloud chunk errors", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-cloud-route-"));
  fs.writeFileSync(
    path.join(home, "credentials.json"),
    JSON.stringify({ accessToken: "dslp_tok", endpoint: "https://dislop.com/api/v1/review" }),
  );
  const env = { DISLOP_CONFIG_DIR: home };
  const config = resolveLayeredConfig({
    cwd: process.cwd(),
    env,
    cliFlags: { engine: "cloud", packs: ["en/core/prose"] },
  });
  const plan = await resolveExecutionRoute({
    config,
    env,
  });
  assert.equal(plan.tier, "cloud");
  assert.equal(plan.maxInputChars, 11000);

  // Build 15,000-char doc with 30 paragraphs (~500 chars each) -> must split into chunks <= 11,000 chars
  const para = "Latency dropped from 180ms to 95ms after caching DNS lookups in the edge proxy. ".repeat(6);
  const longText = Array.from({ length: 30 }, (_, i) => `Section ${i + 1}: ${para}`).join("\n\n");
  assert.ok(longText.length > 13000);
  const doc = parseDocumentText(longText, "long.md");
  const chunks = buildSlidingWindowChunks(doc, { maxInputTokens: 4500, maxInputChars: 11000 });
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    const chunkTextLen = c.segments.reduce((sum, s) => sum + s.text.length, 0);
    assert.ok(chunkTextLen <= 11000, `chunk exceeded 11000 chars: ${chunkTextLen}`);
  }

  // Simulate Cloud provider succeeding on chunk 1 and failing on chunk 2 under auto routing
  const autoConfig = { ...config, routing: "auto", explicitEngine: false };
  let callCount = 0;
  let returnedRuleId = null;
  const result = await runDocumentPipeline({
    filePath: "long.md",
    textContent: longText,
    config: autoConfig,
    route: {
      tier: "cloud",
      engineLabel: "cloud:dislop",
      maxInputTokens: 4500,
      maxInputChars: 11000,
      execute: async (_payload, chunkDoc, promptRules) => {
        callCount += 1;
        if (callCount === 1) {
          const seg = chunkDoc.segments[0];
          returnedRuleId = promptRules[0]?.ruleId;
          return {
            items: [
              {
                targetId: seg.id,
                ruleId: returnedRuleId,
                priority: "moderate",
                actionType: "prompt",
                originalQuote: seg.text.slice(0, 30),
                reason: "Redundant framing",
              },
            ],
          };
        }
        throw new Error("Official Cloud returned HTTP 429: rate_limited");
      },
    },
  });
  assert.ok(callCount >= 2);
  assert.ok(returnedRuleId);
  assert.ok(result.items.some((f) => f.ruleId === returnedRuleId));
  assert.ok(String(result.routeHint || "").includes("cloud:dislop"));
  assert.ok(String(result.routeHint || "").includes("chunk 2"));
  assert.equal(/ollama/i.test(String(result.routeHint || "")), false);
  fs.rmSync(home, { recursive: true, force: true });
});

test("v1.3.2 EN and ZH artifact-qa prefix chatbot wrapper offers prefix-only safe delete and protects fact-bearing prefixes", async () => {
  // Pure assistant boilerplate prefix (no digits/facts) -> safe prefix-only delete
  const enText = "Here is your release note: Latency fell from 140ms to 82ms.";
  const enCfg = resolveLayeredConfig({ cwd: process.cwd(), env: {}, cliFlags: { noLlm: true, docLang: ["en"] } });
  const enReport = await runDocumentPipeline({
    filePath: "release.md",
    textContent: enText,
    config: enCfg,
    route: { tier: "none", engineLabel: "deterministic", maxInputTokens: 0, execute: null },
  });
  const enHit = enReport.items.find((f) => f.ruleId === "en/core/artifact-qa/chatbot-artifact");
  assert.ok(enHit, "expected EN leading chatbot wrapper finding");
  assert.equal(enHit.fixSafety, "safe");
  const enFixed = applyPatchesToText(enText, enReport.doc, [enHit]);
  assert.equal(enFixed, "Latency fell from 140ms to 82ms.");

  // Prefix containing a protected fact ("2024" / "80°C") -> MUST be manual (never auto-deleted)
  const enFactPrefix = "Here is your 2024 report: Latency fell from 140ms to 82ms.";
  const enFactReport = await runDocumentPipeline({
    filePath: "report.md",
    textContent: enFactPrefix,
    config: enCfg,
    route: { tier: "none", engineLabel: "deterministic", maxInputTokens: 0, execute: null },
  });
  const enFactHit = enFactReport.items.find((f) => f.ruleId === "en/core/artifact-qa/chatbot-artifact");
  assert.ok(enFactHit);
  assert.equal(enFactHit.fixSafety, "manual");

  const zhText = "好的，以下是为您整理的交付简报：接口 P99 延迟从 140ms 降到 82ms。";
  const zhCfg = resolveLayeredConfig({ cwd: process.cwd(), env: {}, cliFlags: { noLlm: true, docLang: ["zh"] } });
  const zhReport = await runDocumentPipeline({
    filePath: "brief.md",
    textContent: zhText,
    config: zhCfg,
    route: { tier: "none", engineLabel: "deterministic", maxInputTokens: 0, execute: null },
  });
  const zhHit = zhReport.items.find((f) => f.ruleId === "zh/core/artifact-qa/chatbot-artifact");
  assert.ok(zhHit, "expected ZH leading chatbot wrapper finding");
  assert.equal(zhHit.fixSafety, "safe");
  const zhFixed = applyPatchesToText(zhText, zhReport.doc, [zhHit]);
  assert.equal(zhFixed, "接口 P99 延迟从 140ms 降到 82ms。");

  const zhFactPrefix = "好的，以下是 80°C 停机条件说明：温度超限时立即断电。";
  const zhFactReport = await runDocumentPipeline({
    filePath: "thermal.md",
    textContent: zhFactPrefix,
    config: zhCfg,
    route: { tier: "none", engineLabel: "deterministic", maxInputTokens: 0, execute: null },
  });
  const zhFactHit = zhFactReport.items.find((f) => f.ruleId === "zh/core/artifact-qa/chatbot-artifact");
  assert.ok(zhFactHit);
  assert.equal(zhFactHit.fixSafety, "manual");

  // Single oversized 13,633-char paragraph splits across sentence boundaries under maxInputChars: 11000
  const singleLongPara = "Edge caching cut p99 latency from 180ms to 95ms across 12 nodes. ".repeat(215);
  assert.ok(singleLongPara.length > 13000);
  const singleParaDoc = parseDocumentText(singleLongPara, "single.md");
  const singleChunks = buildSlidingWindowChunks(singleParaDoc, { maxInputTokens: 4500, maxInputChars: 11000 });
  assert.ok(singleChunks.length >= 2, `expected >=2 chunks for single oversized paragraph, got ${singleChunks.length}`);
  for (const c of singleChunks) {
    const len = c.segments.reduce((sum, s) => sum + s.text.length, 0);
    assert.ok(len <= 11000, `chunk exceeded 11000 chars: ${len}`);
  }
});
