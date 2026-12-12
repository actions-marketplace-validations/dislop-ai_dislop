#!/usr/bin/env node
// Ground-truth capture for the v3 demo suite, banners, and OG cards.
//
// Runs the real bin/dislop.mjs from this checkout against every scene fixture
// (EN and ZH) inside throwaway temp directories and writes the exact inputs,
// display commands, stdout, exit codes, and normalized report items to
// scripts/media/captures.json. Renderers and verifiers read only that file:
// any rule ID, count, or CLI line shown in a v3 asset must appear there.
//
// Usage: node scripts/media/capture_v3_fixtures.mjs [--check]
//   --check  re-run every capture and exit 1 if captures.json would change.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildZipArchive } from "../../src/kernel/ooxml-binary.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const BIN = path.join(ROOT, "bin", "dislop.mjs");
const OUT = path.join(HERE, "captures.json");
const PKG = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));

// Offline, deterministic, sandboxed environment: no ambient provider keys,
// a throwaway HOME/XDG so user config and `init --hooks` never touch real dirs.
function sandboxEnv(home) {
  const env = {};
  for (const k of ["PATH", "LANG", "LC_ALL", "TMPDIR", "SystemRoot"]) {
    if (process.env[k]) env[k] = process.env[k];
  }
  return {
    ...env,
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    COLUMNS: "80",
    NO_COLOR: "1",
    FORCE_COLOR: "0",
    DISLOP_TEST_MODE: "1",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Dev",
    GIT_AUTHOR_EMAIL: "dev@example.com",
    GIT_COMMITTER_NAME: "Dev",
    GIT_COMMITTER_EMAIL: "dev@example.com",
    GIT_AUTHOR_DATE: "2026-12-01T09:00:00Z",
    GIT_COMMITTER_DATE: "2026-12-01T09:00:00Z",
  };
}

// ---------------------------------------------------------------------------
// PPTX fixture builder (minimal valid OOXML package via the repo's zip writer)
// ---------------------------------------------------------------------------
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function slideXml(slide, lang) {
  const tag = lang === "zh" ? "zh-CN" : "en-US";
  const body = slide.body
    .map((p) => `<a:p><a:r><a:rPr lang="${tag}" sz="1600"/><a:t>${xmlEsc(p)}</a:t></a:r></a:p>`)
    .join("");
  const autofit = slide.fontScale ? `<a:normAutofit fontScale="${slide.fontScale}"/>` : "";
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    "<p:cSld><p:spTree>" +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>' +
    '<p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/>' +
    `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="${tag}"/><a:t>${xmlEsc(slide.title)}</a:t></a:r></a:p></p:txBody></p:sp>` +
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>' +
    '<p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>' +
    `<p:txBody><a:bodyPr>${autofit}</a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>` +
    "</p:spTree></p:cSld></p:sld>"
  );
}

function buildPptx(slides, lang) {
  const entries = {};
  const types = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
  ];
  let ids = "";
  let rels = "";
  slides.forEach((s, i) => {
    const n = i + 1;
    types.push(
      `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    );
    ids += `<p:sldId id="${255 + n}" r:id="rId${n}"/>`;
    rels += `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/>`;
    entries[`ppt/slides/slide${n}.xml`] = slideXml(s, lang);
  });
  types.push("</Types>");
  entries["[Content_Types].xml"] = types.join("");
  entries["_rels/.rels"] =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>';
  entries["ppt/presentation.xml"] =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    `<p:sldIdLst>${ids}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`;
  entries["ppt/_rels/presentation.xml.rels"] =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
  return buildZipArchive(entries);
}

// ---------------------------------------------------------------------------
// Fixtures. `slides` entries are rendered by the deck scene and also packed
// into the .pptx the CLI inspects, so preview text and CLI input are one source.
// ---------------------------------------------------------------------------
const EN_WALL =
  "Revenue grew 48% year over year, driven by enterprise renewals and a broader partner channel that brought in new regional accounts across three markets. " +
  "Gross margin reached 31% after we renegotiated hosting contracts and moved nightly batch jobs to reserved capacity, which also reduced the variance in monthly cloud spend. " +
  "Churn fell from 34% to 19% once onboarding moved to a guided setup flow with a named contact for every account above the mid-market threshold, " +
  "and support tickets per account dropped over the same period as the new documentation shipped and the in-product checklists went live for admins. " +
  "We expect these trends to continue into next quarter as the pipeline matures, the partner program adds two more regions, and the pricing change lands in January.";

const ZH_WALL =
  "本季度营收同比增长 48%，主要来自企业客户续约和合作伙伴渠道的扩展，三个区域市场都带来了新的客户。" +
  "在重新谈判托管合同、把夜间批处理任务迁移到预留容量之后，毛利率达到 31%，每月云支出的波动也随之收窄。" +
  "引导式开通流程上线后，客户流失率从 34% 降到 19%，中型以上客户都配备了专属对接人，同期每个客户的工单数量也有所下降，" +
  "新版文档和管理员清单陆续上线，一线团队处理重复问题的时间明显减少，续约谈判的准备周期也缩短了一周左右。" +
  "我们预计下季度这些趋势仍会延续：销售管线逐步成熟，合作伙伴计划新增两个区域，新的定价方案将在一月份正式落地，" +
  "届时企业版和团队版的价格梯度会重新调整，老客户可以按原价续约十二个月，新客户统一按新价目表签约。" +
  "此外，客服团队会在下季度完成知识库的全面梳理，把高频问题的标准答复沉淀为模板，并接入工单系统的自动推荐，" +
  "运营团队也会按月复盘各区域的续约率、扩容率和工单响应时长，确保这些改进能够稳定地体现在后续的经营数据里。";

const SCENES = {
  "cli-check": {
    en: [
      { write: { "launch-note.md": "Certainly, here is a polished release note.\nIt is worth noting that v2.4 deploy retries stop after 8 attempts.\n" } },
      { id: "draft", run: ["check", "launch-note.md", "--no-llm"], json: true },
      { write: { "launch-note.md": "It is worth noting that v2.4 deploy retries stop after 8 attempts.\n" } },
      { id: "rerun", run: ["check", "launch-note.md", "--no-llm"], json: true },
    ],
    zh: [
      { write: { "launch-note.md": "好的，以下是为您整理的发版说明。\n值得注意的是，v2.4 部署重试最多 8 次。\n" } },
      { id: "draft", run: ["check", "launch-note.md", "--no-llm"], json: true },
      { write: { "launch-note.md": "值得注意的是，v2.4 部署重试最多 8 次。\n" } },
      { id: "rerun", run: ["check", "launch-note.md", "--no-llm"], json: true },
    ],
  },
  "fix-verify": {
    en: [
      {
        write: {
          "release-note.md":
            "Certainly, here is the release note.\n\nDeploy retries in v2.4 stop after 8 attempts, and the median retry wait is 42 ms.\n\nLet me know if you need anything else!\n",
        },
      },
      { id: "before-fix", run: ["check", "release-note.md", "--no-llm"], json: true },
      { id: "fix", run: ["fix", "release-note.md", "--auto", "--no-llm"], readBack: ["release-note.md"] },
      {
        write: {
          "before.md": "Deploy retries in v2.4 stop after 8 attempts, and the median retry wait is 42 ms.\n",
          "drifted.md": "Deploy retries in v2.4 stop after 3 attempts, and the retry wait is short.\n",
          "clean.md": "In v2.4, deploy retries stop after 8 attempts with a 42 ms median wait.\n",
        },
      },
      { id: "verify-drifted", run: ["verify", "before.md", "drifted.md"], json: true },
      { id: "verify-clean", run: ["verify", "before.md", "clean.md"], json: true },
    ],
    zh: [
      {
        write: {
          "release-note.md":
            "好的，以下是为您整理的发版说明。\n\nv2.4 的部署重试最多 8 次，中位等待 42 ms。\n\n如果您需要进一步调整，请随时告诉我。\n",
        },
      },
      { id: "before-fix", run: ["check", "release-note.md", "--no-llm"], json: true },
      { id: "fix", run: ["fix", "release-note.md", "--auto", "--no-llm"], readBack: ["release-note.md"] },
      {
        write: {
          "before.md": "v2.4 的部署重试最多 8 次，中位等待 42 ms。\n",
          "drifted.md": "v2.4 的部署重试最多 3 次，等待时间很短。\n",
          "clean.md": "v2.4 部署最多重试 8 次，中位等待为 42 ms。\n",
        },
      },
      { id: "verify-drifted", run: ["verify", "before.md", "drifted.md"], json: true },
      { id: "verify-clean", run: ["verify", "before.md", "clean.md"], json: true },
    ],
  },
  "ui-slop": {
    en: [
      {
        write: {
          "hero-card.html": [
            "<!doctype html>",
            '<html lang="en">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>Query engine</title>",
            "<style>",
            ".hero { background: linear-gradient(135deg, #7c3aed 0%, #ec4899 100%); color: #fff; padding: 32px; border-radius: 16px; }",
            "</style>",
            "</head>",
            "<body>",
            '<section class="hero">',
            '  <span class="rounded-full px-3 text-xs">AI-Powered</span>',
            "  <h1>Supercharge your workflow with AI</h1>",
            "  <p>Queries finish in 18 ms across 40M rows.</p>",
            '  <div class="flex gap-2">',
            '    <span class="rounded-full px-3">Fast</span>',
            '    <span class="rounded-full px-3">Secure</span>',
            '    <span class="rounded-full px-3">Scalable</span>',
            '    <span class="rounded-full px-3">Smart</span>',
            '    <span class="rounded-full px-3">Seamless</span>',
            '    <span class="rounded-full px-3">Modern</span>',
            "  </div>",
            '  <a class="cta" href="#">Get started</a>',
            "</section>",
            "</body>",
            "</html>",
            "",
          ].join("\n"),
        },
      },
      { id: "dirty", run: ["check", "hero-card.html", "--no-llm"], json: true },
      {
        write: {
          "report.html":
            '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Benchmark report</title>\n</head>\n<body>\n<p>Benchmark report.</p>\n</body>\n</html>\n',
          "hero-card.html": [
            "<!doctype html>",
            '<html lang="en">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>Query engine</title>",
            "<style>",
            ".card { background: #ffffff; color: #14171a; border: 1px solid #d5d7d2; padding: 24px; }",
            "</style>",
            "</head>",
            "<body>",
            '<section class="card">',
            "  <h1>Run SQL on your warehouse from the terminal</h1>",
            "  <p>Queries finish in 18 ms across 40M rows.</p>",
            '  <a class="cta" href="./report.html">Read the benchmark report</a>',
            "</section>",
            "</body>",
            "</html>",
            "",
          ].join("\n"),
        },
      },
      { id: "clean", run: ["check", "hero-card.html", "--no-llm"], json: true },
    ],
    zh: [
      {
        write: {
          "hero-card.html": [
            "<!doctype html>",
            '<html lang="zh-CN">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>查询引擎</title>",
            "<style>",
            ".hero { background: linear-gradient(135deg, #7c3aed 0%, #ec4899 100%); color: #fff; padding: 32px; border-radius: 16px; }",
            "</style>",
            "</head>",
            "<body>",
            '<section class="hero">',
            '  <span class="rounded-full px-3 text-xs">AI 驱动</span>',
            "  <h1>开启智能办公新纪元</h1>",
            "  <p>40M 行数据，查询 18 ms 完成。</p>",
            '  <div class="flex gap-2">',
            '    <span class="rounded-full px-3">极速</span>',
            '    <span class="rounded-full px-3">安全</span>',
            '    <span class="rounded-full px-3">弹性</span>',
            '    <span class="rounded-full px-3">智能</span>',
            '    <span class="rounded-full px-3">无缝</span>',
            '    <span class="rounded-full px-3">现代</span>',
            "  </div>",
            '  <a class="cta" href="#">立即开始</a>',
            "</section>",
            "</body>",
            "</html>",
            "",
          ].join("\n"),
        },
      },
      { id: "dirty", run: ["check", "hero-card.html", "--no-llm"], json: true },
      {
        write: {
          "report.html":
            '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<title>压测报告</title>\n</head>\n<body>\n<p>压测报告。</p>\n</body>\n</html>\n',
          "hero-card.html": [
            "<!doctype html>",
            '<html lang="zh-CN">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>查询引擎</title>",
            "<style>",
            ".card { background: #ffffff; color: #14171a; border: 1px solid #d5d7d2; padding: 24px; }",
            "</style>",
            "</head>",
            "<body>",
            '<section class="card">',
            "  <h1>在终端里直接查询数据仓库</h1>",
            "  <p>40M 行数据，查询 18 ms 完成。</p>",
            '  <a class="cta" href="./report.html">查看压测报告</a>',
            "</section>",
            "</body>",
            "</html>",
            "",
          ].join("\n"),
        },
      },
      { id: "clean", run: ["check", "hero-card.html", "--no-llm"], json: true },
    ],
  },
  "deck-office": {
    en: [
      {
        pptx: "quarterly-review.pptx",
        slides: [
          { title: "Q3 Business Review", body: ["October 2026"] },
          { title: "Revenue up 48% year over year", body: ["Enterprise renewals drove most of the gain"] },
          { title: "Gross margin reached 31%", body: ["Hosting contracts renegotiated in August"] },
          {
            title: "Analysis of Q3 Performance Trends",
            body: ["**Key Takeaway**: Revenue grew 48%, margin hit 31%, churn fell 34% -> 19%.", EN_WALL],
            fontScale: 68000,
          },
        ],
      },
      { id: "dirty", run: ["check", "quarterly-review.pptx", "--no-llm"], json: true },
      {
        pptx: "quarterly-review.pptx",
        slides: [
          { title: "Q3 Business Review", body: ["October 2026"] },
          { title: "Revenue up 48% year over year", body: ["Enterprise renewals drove most of the gain"] },
          { title: "Gross margin reached 31%", body: ["Hosting contracts renegotiated in August"] },
          {
            title: "Guided onboarding cut churn from 34% to 19%",
            body: ["Revenue +48% year over year", "Gross margin 31%", "Churn 34% -> 19% after guided setup"],
          },
        ],
      },
      { id: "clean", run: ["check", "quarterly-review.pptx", "--no-llm"], json: true },
    ],
    zh: [
      {
        pptx: "quarterly-review.pptx",
        slides: [
          { title: "第三季度经营回顾", body: ["2026 年 10 月"] },
          { title: "营收同比增长 48%", body: ["主要来自企业客户续约"] },
          { title: "毛利率达到 31%", body: ["八月完成托管合同重新谈判"] },
          {
            title: "关于第三季度业绩趋势的分析",
            body: ["**核心结论**：营收同比增长 48%，毛利率 31%，流失率 34% -> 19%。", ZH_WALL],
            fontScale: 68000,
          },
        ],
      },
      { id: "dirty", run: ["check", "quarterly-review.pptx", "--no-llm"], json: true },
      {
        pptx: "quarterly-review.pptx",
        slides: [
          { title: "第三季度经营回顾", body: ["2026 年 10 月"] },
          { title: "营收同比增长 48%", body: ["主要来自企业客户续约"] },
          { title: "毛利率达到 31%", body: ["八月完成托管合同重新谈判"] },
          {
            title: "引导式开通把流失率从 34% 降到 19%",
            body: ["营收同比 +48%", "毛利率 31%", "流失率 34% -> 19%（引导式开通上线后）"],
          },
        ],
      },
      { id: "clean", run: ["check", "quarterly-review.pptx", "--no-llm"], json: true },
    ],
  },
  "agent-workflow": {
    en: [
      { git: { repo: "acme-api", base: { "docs/rollout.md": "# Rollout plan\n\nCanary details to follow.\n" }, branch: "docs/rollout-plan" } },
      { id: "init", run: ["init", "--hooks", "claude"] },
      {
        write: {
          "docs/rollout.md":
            "# Rollout plan\n\nSure, here is the updated rollout note.\n\nCanary: 5% of traffic on 2026-12-09, then 50% after 24 hours.\n\nThe new scheduler makes deploys 3x faster.\n",
        },
      },
      { id: "agent-check", run: ["check", "--since", "origin/main", "--genre", "tech-doc", "--no-llm", "--format", "agent"], json: true },
      { id: "fix", run: ["fix", "docs/rollout.md", "--auto"], readBack: ["docs/rollout.md"] },
      { id: "agent-recheck", run: ["check", "--since", "origin/main", "--genre", "tech-doc", "--no-llm", "--format", "agent"], json: true },
    ],
    zh: [
      { git: { repo: "acme-api", base: { "docs/rollout.md": "# 灰度方案\n\n细节待定。\n" }, branch: "docs/rollout-plan" } },
      { id: "init", run: ["init", "--hooks", "claude"] },
      {
        write: {
          "docs/rollout.md":
            "# 灰度方案\n\n好的，以下是更新后的灰度方案。\n\n12 月 9 日先放 5% 流量，24 小时后扩大到 50%。\n\n新调度器让部署提速 3 倍。\n",
        },
      },
      { id: "agent-check", run: ["check", "--since", "origin/main", "--genre", "tech-doc", "--no-llm", "--format", "agent"], json: true },
      { id: "fix", run: ["fix", "docs/rollout.md", "--auto"], readBack: ["docs/rollout.md"] },
      { id: "agent-recheck", run: ["check", "--since", "origin/main", "--genre", "tech-doc", "--no-llm", "--format", "agent"], json: true },
    ],
  },
  "workbench-live": {
    en: [
      {
        write: {
          "original.md":
            "Certainly! Here is your revised release note:\n\nIt is worth noting that CSV exports take up to 12 minutes for workspaces above 500,000 rows.\n",
          "stripped.md": "It is worth noting that CSV exports take up to 12 minutes for workspaces above 500,000 rows.\n",
          "still-ai.md":
            "CSV exports take up to 12 minutes for workspaces above 500,000 rows. This isn't just an export update — it's peace of mind.\n",
          "clean.md": "CSV exports take up to 12 minutes for workspaces above 500,000 rows.\n",
        },
      },
      { id: "original", run: ["check", "original.md", "--no-llm"], json: true },
      { id: "stripped", run: ["check", "stripped.md", "--no-llm"], json: true },
      { id: "still-ai", run: ["check", "still-ai.md", "--no-llm"], json: true },
      { id: "clean", run: ["check", "clean.md", "--no-llm"], json: true },
      { id: "verify", run: ["verify", "original.md", "clean.md"], json: true },
    ],
    zh: [
      {
        write: {
          "original.md":
            "好的，以下是为您润色后的发版说明：\n\n值得注意的是，工作区超过 500,000 行时，CSV 导出最长需要 12 分钟。\n",
          "stripped.md": "值得注意的是，工作区超过 500,000 行时，CSV 导出最长需要 12 分钟。\n",
          "still-ai.md": "工作区超过 500,000 行时，CSV 导出最长需要 12 分钟。这不是一次普通的导出升级，而是安心感的整体重塑。\n",
          "clean.md": "工作区超过 500,000 行时，CSV 导出最长需要 12 分钟。\n",
        },
      },
      { id: "original", run: ["check", "original.md", "--no-llm"], json: true },
      { id: "stripped", run: ["check", "stripped.md", "--no-llm"], json: true },
      { id: "still-ai", run: ["check", "still-ai.md", "--no-llm"], json: true },
      { id: "clean", run: ["check", "clean.md", "--no-llm"], json: true },
      { id: "verify", run: ["verify", "original.md", "clean.md"], json: true },
    ],
  },
  // Specimen shown in assets/banner-*.svg and og-card*.svg.
  "brand-specimen": {
    en: [
      { write: { "draft.md": "Certainly, here is your draft.\nIt is worth noting that p95 latency fell to 14 ms.\n" } },
      { id: "draft", run: ["check", "draft.md", "--no-llm"], json: true },
      { write: { "draft.md": "p95 latency fell to 14 ms.\n" } },
      { id: "clean", run: ["check", "draft.md", "--no-llm"], json: true },
    ],
    zh: [
      { write: { "draft.md": "好的，以下是为您整理的草稿。\n值得注意的是，p95 延迟降到了 14 ms。\n" } },
      { id: "draft", run: ["check", "draft.md", "--no-llm"], json: true },
      { write: { "draft.md": "p95 延迟降到了 14 ms。\n" } },
      { id: "clean", run: ["check", "draft.md", "--no-llm"], json: true },
    ],
  },
  // Zero-clone showcase quoted by launch cards and the promo video.
  "demo-command": {
    en: [{ id: "demo", run: ["demo"] }],
    zh: [{ id: "demo", run: ["demo", "--doc-lang", "zh"] }],
  },
};

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
function sh(cmd, args, cwd, env) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed in ${cwd}: ${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

function displayCommand(argv) {
  const q = (a) => (/^[A-Za-z0-9_./:=@-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);
  return ["npx", "--yes", "dislop", ...argv.map(q)].join(" ");
}

function normalizeItem(it) {
  const out = {
    kind: it.kind,
    ruleId: it.ruleId,
    line: it.line ?? null,
    targetId: it.targetId ?? null,
    fixSafety: it.fixSafety ?? null,
    quote: it.originalQuote ?? "",
    reason: it.reason ?? "",
  };
  if (it.kind === "defect") out.severity = it.severity;
  else out.priority = it.priority;
  if (it.suggestedReplacement !== undefined) out.replacement = it.suggestedReplacement;
  return out;
}

function countsFrom(items) {
  const defects = items.filter((i) => i.kind === "defect");
  return {
    defects: defects.length,
    defectErrors: defects.filter((i) => i.severity === "error").length,
    defectWarnings: defects.filter((i) => i.severity === "warning").length,
    suggestions: items.filter((i) => i.kind === "suggestion").length,
  };
}

function runCli(argv, cwd, env) {
  const r = spawnSync(process.execPath, [BIN, ...argv], { cwd, env, encoding: "utf8" });
  return { exitCode: r.status, stdout: r.stdout.replace(/\s+$/, ""), stderr: r.stderr.replace(/\s+$/, "") };
}

function captureLang(scene, lang, steps) {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), `dislop-capture-${scene}-${lang}-`)));
  const home = path.join(sandbox, "home");
  mkdirSync(home, { recursive: true });
  const env = sandboxEnv(home);
  let ws = path.join(sandbox, "work");
  let displayRoot = null;
  mkdirSync(ws, { recursive: true });
  const record = { inputs: [], steps: [] };

  try {
    for (const step of steps) {
      if (step.git) {
        ws = path.join(sandbox, step.git.repo);
        displayRoot = `~/${step.git.repo}`;
        mkdirSync(ws, { recursive: true });
        sh("git", ["init", "-q", "-b", "main"], ws, env);
        for (const [rel, content] of Object.entries(step.git.base)) {
          mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true });
          writeFileSync(path.join(ws, rel), content);
        }
        sh("git", ["add", "-A"], ws, env);
        sh("git", ["commit", "-q", "-m", "docs: rollout stub"], ws, env);
        sh("git", ["update-ref", "refs/remotes/origin/main", "HEAD"], ws, env);
        sh("git", ["checkout", "-q", "-b", step.git.branch], ws, env);
        record.git = { repo: step.git.repo, base: step.git.base, branch: step.git.branch, baseRef: "origin/main" };
        continue;
      }
      if (step.write) {
        for (const [rel, content] of Object.entries(step.write)) {
          mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true });
          writeFileSync(path.join(ws, rel), content);
          record.inputs.push({ file: rel, content });
        }
        continue;
      }
      if (step.pptx) {
        writeFileSync(path.join(ws, step.pptx), buildPptx(step.slides, lang));
        record.inputs.push({ file: step.pptx, slides: step.slides });
        continue;
      }
      const res = runCli(step.run, ws, env);
      const norm = (s) => (displayRoot ? s.split(ws).join(displayRoot) : s);
      const entry = {
        id: step.id,
        command: displayCommand(step.run),
        argv: step.run,
        exitCode: res.exitCode,
        stdout: norm(res.stdout),
        stdoutLines: norm(res.stdout).split("\n"),
      };
      if (displayRoot && res.stdout.includes(ws)) {
        entry.pathNormalization = { from: "<sandbox>/" + path.basename(ws), to: displayRoot };
      }
      if (res.stderr) entry.stderr = norm(res.stderr);
      if (step.json) {
        // JSON pass runs on the same on-disk state (check/verify are read-only).
        const argv = step.run.filter((a, i, arr) => !(a === "--format" || arr[i - 1] === "--format"));
        const j = runCli([...argv, "--json"], ws, env);
        const parsed = JSON.parse(j.stdout);
        if (parsed.schema === "dislop.verify/1") {
          entry.verify = { ok: parsed.ok, droppedFacts: parsed.droppedFacts, regressions: parsed.regressions };
        } else {
          const reports = Array.isArray(parsed) ? parsed : parsed.reports || [parsed];
          const items = reports.flatMap((r) => (r.items || []).map(normalizeItem));
          entry.files = reports.map((r) => r.file).filter(Boolean);
          entry.items = items;
          entry.counts = countsFrom(items);
        }
        if (j.exitCode !== res.exitCode) {
          throw new Error(`${scene}/${lang}/${step.id}: JSON exit ${j.exitCode} != text exit ${res.exitCode}`);
        }
      }
      if (step.readBack) {
        entry.after = Object.fromEntries(step.readBack.map((rel) => [rel, readFileSync(path.join(ws, rel), "utf8")]));
      }
      record.steps.push(entry);
    }
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
  return record;
}

function gitHead() {
  const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

function main() {
  const versionOut = spawnSync(process.execPath, [BIN, "--version"], { encoding: "utf8" }).stdout.trim();
  const captures = {
    schema: "dislop.media-captures/3",
    dislopVersion: versionOut,
    packageVersion: PKG.version,
    gitHead: gitHead(),
    env: { COLUMNS: "80", NO_COLOR: "1", DISLOP_TEST_MODE: "1", HOME: "<sandbox>/home" },
    note: "Commands are displayed as `npx --yes dislop ...`; each was executed as `node bin/dislop.mjs ...` from this checkout.",
    scenes: {},
  };
  for (const [scene, langs] of Object.entries(SCENES)) {
    captures.scenes[scene] = {};
    for (const [lang, steps] of Object.entries(langs)) {
      captures.scenes[scene][lang] = captureLang(scene, lang, steps);
    }
  }
  const text = JSON.stringify(captures, null, 2) + "\n";
  if (process.argv.includes("--check")) {
    const prev = readFileSync(OUT, "utf8");
    // A source archive has no Git metadata. Compare all captured inputs and outputs in either case.
    const strip = (s) => s.replace(/^  "gitHead": (?:"[0-9a-f]+"|null),$/m, "");
    if (strip(prev) !== strip(text)) {
      console.error("captures.json is stale: re-run node scripts/media/capture_v3_fixtures.mjs");
      process.exit(1);
    }
    console.log("captures.json matches live CLI output.");
    return;
  }
  writeFileSync(OUT, text);
  for (const [scene, langs] of Object.entries(captures.scenes)) {
    for (const [lang, rec] of Object.entries(langs)) {
      const summary = rec.steps
        .map((s) => `${s.id}:exit${s.exitCode}${s.counts ? `(D${s.counts.defects}/S${s.counts.suggestions})` : ""}`)
        .join(" ");
      console.log(`${scene}/${lang}: ${summary}`);
    }
  }
  console.log(`wrote ${path.relative(ROOT, OUT)}`);
}

main();
