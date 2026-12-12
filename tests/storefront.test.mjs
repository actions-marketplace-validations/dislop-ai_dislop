import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runCli } from "../src/cli-main.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the workbench and pattern checks load a single browser engine URL", () => {
  const coreUrl = (entry) => {
    const source = new URL("../site/" + entry, import.meta.url);
    const specifier = fs.readFileSync(source, "utf8").match(/from ["']([^"']*\/core\.mjs[^"']*)["']/);
    assert.ok(specifier, entry);
    return new URL(specifier[1], source).href;
  };
  assert.equal(coreUrl("app.js"), coreUrl("engine/pattern-engine.mjs"));
});

// Offline and isolated: no ambient provider keys, throwaway HOME/XDG, deterministic engine only.
function captureIo(home) {
  let out = "";
  let err = "";
  return {
    io: {
      env: {
        PATH: process.env.PATH,
        HOME: home,
        XDG_CONFIG_HOME: path.join(home, ".config"),
        NO_COLOR: "1",
        DISLOP_TEST_MODE: "1",
      },
      stdout: { isTTY: false, write: (c) => void (out += String(c)) },
      stderr: { isTTY: false, write: (c) => void (err += String(c)) },
    },
    get stdout() {
      return out;
    },
    get stderr() {
      return err;
    },
  };
}

async function replacementsByLine(lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-storefront-"));
  try {
    const file = path.join(dir, "draft.md");
    fs.writeFileSync(file, lines.join("\n\n") + "\n", "utf8");
    const cap = captureIo(dir);
    await runCli(["check", file, "--no-llm", "--json"], cap.io);
    const report = JSON.parse(cap.stdout);
    const items = Array.isArray(report) ? report[0].items : report.items;
    const byLine = new Map();
    for (const it of items) {
      if (/\/(?:throat-clearing|rhetorical-self-qa)$/.test(it.ruleId)) byLine.set(it.line, it);
    }
    return byLine;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("en/core/prose replacements keep technical leading tokens and capitalize ordinary words", async () => {
  const cases = [
    // throat-clearing (safe fix)
    ["It is worth noting that v2.4 deploy retries stop after 8 attempts.", "v2.4 deploy retries stop after 8 attempts."],
    ["It is worth noting that p95 latency fell to 14 ms.", "p95 latency fell to 14 ms."],
    ["It is worth noting that npm 11 ships a new lockfile format.", "npm 11 ships a new lockfile format."],
    ["It is worth noting that iOS 18 drops support for older devices.", "iOS 18 drops support for older devices."],
    ["It is worth noting that eBPF probes add no measurable overhead.", "eBPF probes add no measurable overhead."],
    ["It is worth noting that `--pool-mode` must be set before startup.", "`--pool-mode` must be set before startup."],
    ["It is worth noting that PostgreSQL 17 handles this case natively.", "PostgreSQL 17 handles this case natively."],
    ["It is worth noting that the new scheduler runs every 5 minutes.", "The new scheduler runs every 5 minutes."],
    ["It is worth noting that long-running tasks now report progress.", "Long-running tasks now report progress."],
    ["It is worth noting that dislop runs offline with no network calls.", "dislop runs offline with no network calls."],
    // a lowercase word before a number is ordinary English unless it is a known tool name
    ["It is worth noting that in 2025 the team moved every service to arm64.", "In 2025 the team moved every service to arm64."],
    // rhetorical-self-qa (review fix)
    ["Simply put, p99 latency stays under 40 ms.", "p99 latency stays under 40 ms."],
    ["Simply put, the new scheduler runs every 5 minutes.", "The new scheduler runs every 5 minutes."],
    ["Simply put, `--pool-mode` must be set before startup.", "`--pool-mode` must be set before startup."],
    ["Simply put, only 3 regions need a manual failover step.", "Only 3 regions need a manual failover step."],
    ["The answer is simple: npm 11 removes the legacy lockfile.", "npm 11 removes the legacy lockfile."],
    ["The answer is simple: iOS 18 ships the new permission prompt.", "iOS 18 ships the new permission prompt."],
  ];
  const byLine = await replacementsByLine(cases.map(([src]) => src));
  cases.forEach(([src, expected], i) => {
    const it = byLine.get(i * 2 + 1);
    assert.ok(it, `no throat-clearing/rhetorical-self-qa finding for: ${src}`);
    assert.equal(it.suggestedReplacement, expected, `replacement for: ${src}`);
    assert.equal(it.verificationNote, undefined, `Fact Gate withheld the replacement for: ${src}`);
  });
});

test("zh/core/prose auto-fix keeps leading inline code even when the identifier occurs again", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-inline-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "draft.md");
  const draft = [
    "值得注意的是，`--retry` 只在首次连接失败时生效。",
    "需要指出的是， `p95` 表示过去一分钟的 p95 延迟。",
    "`值得注意的是，` 这段代码要保留。",
  ];
  fs.writeFileSync(file, draft.join("\n\n") + "\n");
  const cap = captureIo(dir);
  assert.equal(await runCli(["fix", file, "--auto", "--no-llm"], cap.io), 0, cap.stderr);
  assert.equal(fs.readFileSync(file, "utf8"), [
    "`--retry` 只在首次连接失败时生效。",
    "`p95` 表示过去一分钟的 p95 延迟。",
    draft[2],
  ].join("\n\n") + "\n");
});

test("npm tarball stays under 300 KB and ships no GIF/PNG/WebP media", () => {
  // release.yml runs `rm -f README.*.md` before `npm pack`; mirror that on a temp copy of the packed file list.
  const listing = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, npm_config_offline: "true", npm_config_audit: "false", npm_config_fund: "false" },
  });
  assert.equal(listing.status, 0, listing.stderr);
  const files = JSON.parse(listing.stdout)[0].files.map((f) => f.path);
  const media = files.filter((p) => /\.(?:gif|png|webp)$/i.test(p));
  assert.deepEqual(media, [], `npm tarball must not ship media: ${media.join(", ")}`);

  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-pack-"));
  try {
    for (const rel of files) {
      if (/^README\..+\.md$/i.test(rel)) continue;
      fs.mkdirSync(path.join(stage, path.dirname(rel)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), path.join(stage, rel));
    }
    const packed = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: stage,
      encoding: "utf8",
      env: { ...process.env, npm_config_offline: "true", npm_config_audit: "false", npm_config_fund: "false" },
    });
    assert.equal(packed.status, 0, packed.stderr);
    const [info] = JSON.parse(packed.stdout);
    assert.ok(!info.files.some((f) => /^README\..+\.md$/i.test(f.path)), "README.*.md must be excluded like release.yml");
    assert.ok(info.size <= 300 * 1024, `packed release tarball is ${info.size} B (> 300 KB)`);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});

test("manifest descriptions avoid internal brochure terms; server.json fits the registry limit", () => {
  const manifests = [
    "package.json",
    "server.json",
    "plugin.json",
    ".claude-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    ".cursor-plugin/plugin.json",
    ".antigravity-plugin/plugin.json",
    "gemini-extension.json",
    "context7.json",
  ];
  const banned = [/micro-?kernel/i, /3-tier/i, /dual-track ci gates/i, /fact gate/i];
  const descriptions = (node, key = "") =>
    Array.isArray(node)
      ? node.flatMap((v) => descriptions(v, key))
      : node && typeof node === "object"
        ? Object.entries(node).flatMap(([k, v]) => descriptions(v, k))
        : typeof node === "string" && /description$/i.test(key)
          ? [node]
          : [];
  for (const rel of manifests) {
    const json = JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    const found = descriptions(json);
    assert.ok(found.length > 0, `${rel}: no description field`);
    for (const text of found) {
      for (const re of banned) assert.doesNotMatch(text, re, `${rel}: description uses banned term ${re}`);
    }
    if (rel === "server.json") {
      assert.ok(json.description.length <= 100, `server.json description is ${json.description.length} chars (> 100)`);
    }
    if (rel === "context7.json") {
      const joinedRules = (json.rules || []).join("\n");
      assert.doesNotMatch(joinedRules, /npx\s+--yes\s+dislop-mcp\b/, "context7.json must invoke dislop-mcp via --package dislop");
      assert.match(joinedRules, /npx\s+--yes\s+--package\s+dislop\s+dislop-mcp\b/, "context7.json must include canonical stdio command");
    }
  }
});

test("assets/social-preview.png is a 1280x640 truecolor PNG under 500 KB", () => {
  const file = path.join(ROOT, "assets", "social-preview.png");
  assert.ok(fs.existsSync(file), "assets/social-preview.png is missing");
  const buf = fs.readFileSync(file);
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "PNG signature");
  assert.equal(buf.toString("latin1", 12, 16), "IHDR");
  assert.equal(buf.readUInt32BE(16), 1280, "width");
  assert.equal(buf.readUInt32BE(20), 640, "height");
  assert.equal(buf[24], 8, "bit depth");
  assert.ok([2, 6].includes(buf[25]), `color type ${buf[25]} (expected 2 RGB or 6 RGBA, not 3 palette)`);
  assert.ok(buf.length <= 500 * 1024, `social-preview.png is ${buf.length} B (> 500 KB)`);
});

test("README media assets exist, details tags balance, and action/templates stay aligned", () => {
  for (const rel of ["README.md", "README.zh-CN.md"]) {
    const md = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const opens = (md.match(/<details>/g) || []).length;
    const closes = (md.match(/<\/details>/g) || []).length;
    assert.equal(opens, closes, `${rel}: unbalanced <details> (${opens} open vs ${closes} close)`);
    assert.ok(opens >= 4, `${rel}: expected collapsible demo/config drawers`);

    const rawMatches = [...md.matchAll(/https:\/\/raw\.githubusercontent\.com\/dislop-ai\/dislop\/main\/(assets\/[^\s"')>]+)/g)];
    const relMatches = [...md.matchAll(/(?:src|srcset)="\.\/(assets\/[^\s"')>]+)"/g)];
    const assetRefs = [...rawMatches.map((m) => m[1]), ...relMatches.map((m) => m[1])];
    const lang = rel === "README.md" ? "en" : "zh";
    const banner = lang === "en" ? "banner" : "banner-zh";
    const demos = ["workbench-live", "cli-check", "fix-verify", "agent-workflow"];
    for (const expected of [
      `assets/${banner}-light.svg`, `assets/${banner}-dark.svg`,
      ...demos.map((slug) => `assets/demos/${slug}-${lang}-v3.gif`),
    ]) {
      assert.ok(assetRefs.includes(expected), `${rel}: missing ${expected}`);
    }
    assert.equal(assetRefs.find((ref) => ref.endsWith(".gif")), `assets/demos/workbench-live-${lang}-v3.gif`);
    for (const a of assetRefs) {
      assert.ok(fs.existsSync(path.join(ROOT, a)), `${rel}: referenced asset missing on disk: ${a}`);
    }
  }

  const actionYml = fs.readFileSync(path.join(ROOT, "action.yml"), "utf8");
  const descMatch = actionYml.match(/^description:\s*"([^"]+)"/m);
  assert.ok(descMatch, "action.yml missing top-level description");
  assert.ok(descMatch[1].length <= 125, `action.yml description exceeds 125-char Marketplace cap (${descMatch[1].length})`);
  assert.match(actionYml, /sarif`, `github`/, "action.yml format description must list github");
  assert.match(actionYml, /social-post,wechat-im/, "action.yml genre description must list social-post,wechat-im");

  const securityMd = fs.readFileSync(path.join(ROOT, "SECURITY.md"), "utf8");
  assert.doesNotMatch(securityMd, /\b1\.[012]\.x\b/, "SECURITY.md must not reference stale 1.0/1.1/1.2 support line");

  const bugTpl = fs.readFileSync(path.join(ROOT, ".github/ISSUE_TEMPLATE/bug_report.yml"), "utf8");
  const sampleTpl = fs.readFileSync(path.join(ROOT, ".github/ISSUE_TEMPLATE/slop_sample.yml"), "utf8");
  assert.doesNotMatch(bugTpl, /v0\.6\.0|business-brief/, "bug_report.yml must not reference retired v0.6.0 examples");
  assert.doesNotMatch(sampleTpl, /Regulated Comms|Executive Deck/, "slop_sample.yml must not reference retired v0.6 scene packs");
});
