import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli-main.mjs";
import { BUILTIN_GENRES, normalizeGenreValue } from "../src/kernel/config.mjs";
import { parseDocumentText } from "../src/kernel/document-model.mjs";
import { resolveActivePacks, runDeterministicPackChecks } from "../src/kernel/pack-loader.mjs";
import { validatePackPath } from "../src/kernel/pack-validator.mjs";
import { collectPackPromptRules } from "../src/kernel/prompt-assembler.mjs";
import { extractVoiceProfile } from "../src/kernel/voice-profile.mjs";
import { evaluateCandidate, selectBestCandidate, verifyDocumentRevision } from "dislop/sdk";

function makeIo({ cwd, cfgDir }) {
  let out = "";
  let err = "";
  return {
    cwd,
    env: { DISLOP_CONFIG_DIR: cfgDir, DISLOP_FORCE_NON_TTY: "1" },
    stdout: { write: (s) => { out += String(s); } },
    stderr: { write: (s) => { err += String(s); } },
    getStdout: () => out,
    getStderr: () => err,
  };
}

test("v1.3.0 17th built-in pack en/genre/social-post: registration, rules, clean human controls, verifyFix & prompt compilation", async () => {
  assert.ok(BUILTIN_GENRES.includes("social-post"));
  assert.deepEqual(normalizeGenreValue("social-post"), ["social-post"]);

  const validation = validatePackPath("packs/en/genre/social-post");
  assert.equal(validation.ok, true, JSON.stringify(validation.violations));

  // Hit 1: No-X/Just-Y staccato + brochure closer + label-colon-line
  const hitPost1 = parseDocumentText(
    [
      "We shipped v2 of the sync engine today. Training data: 619 real posts from 64 accounts.",
      "",
      "No new-user bait. Just perks for the people who stuck around.",
      "",
      "Result: p95 sync latency dropped from 140ms to 19ms.",
      "",
      "More products should work like this.",
    ].join("\n"),
    "post.md",
    "md",
  );
  const packs1 = await resolveActivePacks(hitPost1, { languages: ["en"], genres: ["social-post"] });
  assert.ok(packs1.some((p) => p.name === "en/genre/social-post"));
  const items1 = await runDeterministicPackChecks(hitPost1, packs1);
  const rules1 = items1.map((i) => i.ruleId);
  assert.ok(rules1.includes("en/genre/social-post/label-colon-line"));
  assert.ok(rules1.includes("en/genre/social-post/no-just-staccato"));
  assert.ok(rules1.includes("en/genre/social-post/brochure-hook-closer"));
  assert.equal(items1.every((i) => i.kind === "suggestion"), true);

  // Hit 2: arrow-bullet-pitch + two-sentence-antithesis + staccato-punch-pair + brochure hook
  const hitPost2 = parseDocumentText(
    [
      "The #1 reason teams miss latency targets is blind caching.",
      "",
      "The new proxy doesn't just cache responses. It deduplicates in-flight reads.",
      "",
      "\u2192 Configure upstream rules once",
      "\u2192 Share pool limits across workers",
      "\u2192 Zero manual restarts",
      "",
      "Short-term savings. Lifetime cost.",
    ].join("\n"),
    "pitch.md",
    "md",
  );
  const packs2 = await resolveActivePacks(hitPost2, { languages: ["en"], genres: ["social-post"] });
  const items2 = await runDeterministicPackChecks(hitPost2, packs2);
  const rules2 = items2.map((i) => i.ruleId);
  assert.ok(rules2.includes("en/genre/social-post/brochure-hook-closer"));
  assert.ok(rules2.includes("en/genre/social-post/two-sentence-antithesis"));
  assert.ok(rules2.includes("en/genre/social-post/arrow-bullet-pitch"));
  assert.ok(rules2.includes("en/genre/social-post/staccato-punch-pair"));

  // Clean human control 1: direct founder update (0 findings)
  const cleanHuman1 = parseDocumentText(
    "We wanted to do more for the people who have been subscribed the longest. With v5.2, longer tenure unlocks more quota resets.",
    "clean.md",
    "md",
  );
  const cleanPacks1 = await resolveActivePacks(cleanHuman1, { languages: ["en"], genres: ["social-post"] });
  assert.equal((await runDeterministicPackChecks(cleanHuman1, cleanPacks1)).length, 0);

  // Clean human control 2: authentic lowercase founder post + casual 'tldr:' (0 findings)
  const cleanHuman2 = parseDocumentText(
    "built a lightweight chat ui on top of the local daemon.\n\ni could not get used to running it from my phone terminal, so i wired a browser view over lunch. tldr: same backend, fewer taps.",
    "clean-lower.md",
    "md",
  );
  const cleanPacks2 = await resolveActivePacks(cleanHuman2, { languages: ["en"], genres: ["social-post"] });
  assert.equal((await runDeterministicPackChecks(cleanHuman2, cleanPacks2)).length, 0);

  // verifyFix rejects second-order social-slop regression
  const socialPack = packs1.find((p) => p.name === "en/genre/social-post");
  const scripts = await socialPack.loadScripts();
  assert.equal(scripts[0].verifyFix({}, "No bloat. Just speed.").ok, false);
  assert.equal(scripts[0].verifyFix({}, "Latency dropped from 140ms to 19ms.").ok, true);

  // Prompts compile cleanly with performative-casual-overcorrection
  const promptBundle = await collectPackPromptRules(hitPost1, [socialPack]);
  const promptRuleIds = promptBundle.rules.map((r) => r.ruleId);
  assert.ok(promptRuleIds.includes("en/genre/social-post/performative-casual-overcorrection"));
  assert.ok(promptRuleIds.includes("en/genre/social-post/engagement-bait-hook"));

  // CLI `--genre social-post` end-to-end
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-social-cli-"));
  try {
    const postPath = path.join(tmpDir, "tweet.md");
    fs.writeFileSync(postPath, "No shortcuts. Just 12 months of shipping every week.\n", "utf8");
    const io = makeIo({ cwd: tmpDir, cfgDir: tmpDir });
    assert.equal(await runCli(["check", postPath, "--genre", "social-post", "--no-llm", "--json"], io), 0);
    const rep = JSON.parse(io.getStdout());
    assert.deepEqual(rep.genres, ["social-post"]);
    assert.ok(rep.items.some((i) => i.ruleId === "en/genre/social-post/no-just-staccato"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.3.0 SDK Candidate Verifier (evaluateCandidate & selectBestCandidate): Best-of-N reranking and hard Fact/Defect gating", async () => {
  assert.equal(typeof verifyDocumentRevision, "function");

  const sourceDraft =
    "Certainly! Here is your post: PostgreSQL p95 latency dropped from 142ms to 18ms across 4 replicas. Training data: 619 posts.";

  const result = await selectBestCandidate(
    [
      {
        id: "broken-facts",
        text: "PostgreSQL p95 latency dropped to 18ms across several replicas after tuning 619 posts.",
      },
      {
        id: "has-defect",
        text: "PostgreSQL p95 latency dropped from 142ms to 18ms across 4 replicas on 619 posts [TODO: add link].",
      },
      {
        id: "still-sloppy",
        text: "PostgreSQL p95 latency dropped from 142ms to 18ms across 4 replicas. Training data: 619 posts.\n\nNo shortcuts. Just faster queries.",
      },
      {
        id: "clean-winner",
        text: "PostgreSQL p95 latency dropped from 142ms to 18ms across 4 replicas using 619 benchmark posts.",
      },
    ],
    {
      beforeText: sourceDraft,
      filePath: "launch.md",
      language: "en",
      genres: ["social-post"],
    },
  );

  assert.equal(result.winner.id, "clean-winner");
  assert.equal(result.winner.ok, true);
  assert.equal(result.winner.hardPass, true);
  assert.equal(result.winner.score, 1);
  assert.equal(result.winner.penalty, 0);
  assert.equal(result.passedCount, 2);
  assert.equal(result.rejectedCount, 2);

  const byId = Object.fromEntries(result.ranked.map((r) => [r.id, r]));
  assert.equal(byId["broken-facts"].hardPass, false);
  assert.equal(byId["broken-facts"].verification.ok, false);
  assert.equal(byId["has-defect"].hardPass, false);
  assert.equal(byId["has-defect"].defects.error, 1);
  assert.equal(byId["still-sloppy"].hardPass, true);
  assert.ok(byId["still-sloppy"].penalty > 0 && byId["still-sloppy"].score < 1);

  // When every candidate fails hardPass, requireHardPass=true returns winner: null
  const allBad = await selectBestCandidate(
    [
      "Latency dropped from 18ms to 142ms across 4 replicas on 619 posts.",
      "PostgreSQL latency dropped across replicas [TODO].",
    ],
    { beforeText: sourceDraft, language: "en", requireHardPass: true },
  );
  assert.equal(allBad.winner, null);
  assert.equal(allBad.passedCount, 0);
  assert.equal(allBad.rejectedCount, 2);

  // Standalone evaluateCandidate validates inputs
  await assert.rejects(() => evaluateCandidate(123), TypeError);
  await assert.rejects(() => selectBestCandidate([]), TypeError);
});

test("v1.3.0 voice-profile extracts deterministic lowercaseStartRatio and multilineBreakRatio anchors", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-voice-style-"));
  try {
    const refPath = path.join(tmpDir, "notes.md");
    fs.writeFileSync(
      refPath,
      [
        "shipped the worker pool patch this morning.",
        "",
        "memory stayed flat at 420mb during replay.",
        "",
        "still need to clean up the retry timer.",
        "",
        "will cut a release once the tests pass.",
      ].join("\n"),
      "utf8",
    );
    const profile = await extractVoiceProfile([refPath]);
    assert.equal(profile.sentenceStats.lowercaseStartRatio, 1);
    assert.equal(profile.sentenceStats.multilineBreakRatio, 1);
    assert.ok(profile.voiceAnchors.some((a) => /lowercase/i.test(a)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
