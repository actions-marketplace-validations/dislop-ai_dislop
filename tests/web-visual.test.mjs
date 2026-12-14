import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { reviewViewport } from "../packs/common/modality/web-ui/scripts/visual.mjs";
import { BUILTIN_PACKS_ROOT, loadSinglePack } from "../src/kernel/pack-loader.mjs";
import { validatePackPath } from "../src/kernel/pack-validator.mjs";

const BANNED_BRIEF_CLAIMS_RE =
  /\b(?:ai[- ]generated|ai[- ]slop|written by ai|created by ai|fake data|fabricated|hallucinated)\b/i;

function el(overrides) {
  return {
    tag: "div",
    selector: "div",
    text: "",
    rect: { x: 0, y: 0, width: 100, height: 40 },
    backgroundImage: "none",
    backgroundClip: "border-box",
    backgroundColor: "rgba(0, 0, 0, 0)",
    color: "rgb(15, 23, 42)",
    fontSize: 16,
    fontWeight: 400,
    borderRadius: 0,
    boxShadow: "none",
    display: "block",
    role: "",
    parent: "",
    ...overrides,
  };
}

function snap(elements, { width = 1440, height = 900, scrollHeight = 1400, truncated = false } = {}) {
  return {
    width,
    height,
    scrollWidth: width,
    scrollHeight,
    elements,
    truncated,
  };
}

function assertValidBriefs(results, snapshot) {
  const bySelector = new Map(snapshot.elements.map((item) => [item.selector, item]));
  for (const item of results) {
    assert.deepEqual(Object.keys(item).sort(), [
      "priority",
      "reason",
      "rect",
      "rewritePrompt",
      "ruleId",
      "selector",
    ]);
    assert.ok(["strong", "moderate", "hint"].includes(item.priority), `invalid priority ${item.priority}`);
    assert.ok(bySelector.has(item.selector), `selector ${item.selector} missing from snapshot`);
    assert.deepEqual(item.rect, bySelector.get(item.selector).rect);
    assert.ok(item.reason.length >= 24);
    assert.ok(item.rewritePrompt.length >= 32);
    assert.ok(/\b(?:keep|preserve)\b/i.test(item.rewritePrompt), `missing keep guidance: ${item.rewritePrompt}`);
    assert.ok(!item.reason.includes("!") && !item.rewritePrompt.includes("!"));
    assert.ok(!BANNED_BRIEF_CLAIMS_RE.test(item.reason), `banned claim in reason: ${item.reason}`);
    assert.ok(!BANNED_BRIEF_CLAIMS_RE.test(item.rewritePrompt), `banned claim in prompt: ${item.rewritePrompt}`);
  }
}

test("pack script passes security/English validation and keeps web-ui pack loading intact", async () => {
  const packDir = path.join(BUILTIN_PACKS_ROOT, "common", "modality", "web-ui");
  const validation = validatePackPath(packDir, { enforceEnglishOnly: true });
  assert.equal(validation.ok, true, JSON.stringify(validation.violations));
  const pack = await loadSinglePack("common/modality/web-ui");
  const scripts = await pack.loadScripts();
  assert.ok(scripts.length >= 1);
});

test("defensive empty inputs and pure non-mutating execution", () => {
  assert.deepEqual(reviewViewport(null), []);
  assert.deepEqual(reviewViewport({}), []);
  assert.deepEqual(reviewViewport({ width: 1200, height: 800, elements: [] }), []);

  const input = snap([
    el({ tag: "main", selector: "main", rect: { x: 0, y: 0, width: 1200, height: 800 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Unlock your creative potential",
      rect: { x: 120, y: 80, width: 760, height: 56 },
      backgroundImage: "linear-gradient(90deg, rgb(14, 165, 233), rgb(16, 185, 129))",
      backgroundClip: "text",
      color: "rgba(0, 0, 0, 0)",
      fontSize: 48,
      fontWeight: 800,
      parent: "main",
    }),
  ]);
  const frozen = JSON.stringify(input);
  const res = reviewViewport(input);
  assert.equal(JSON.stringify(input), frozen);
  assert.equal(res.length, 1);
  res[0].rect.x = 9999;
  assert.equal(input.elements[1].rect.x, 120);
});

test("decorative-gradient-headline catches arbitrary gradient colors and keeps brand marks or solid headings", () => {
  for (const gradient of [
    "linear-gradient(90deg, rgb(112, 34, 223), rgb(222, 32, 123))",
    "linear-gradient(115deg, hsl(18, 72%, 52%), hsl(42, 88%, 55%))",
    "linear-gradient(90deg, oklch(0.62 0.19 250), oklch(0.72 0.17 160))",
  ]) {
    const s = snap([
      el({ tag: "main", selector: "main", rect: { x: 60, y: 32, width: 800, height: 600 } }),
      el({
        tag: "h1",
        selector: "main > h1",
        text: "Storage built for teams",
        rect: { x: 80, y: 96, width: 640, height: 54 },
        backgroundImage: gradient,
        backgroundClip: "text",
        color: "rgba(0, 0, 0, 0)",
        fontSize: 46,
        fontWeight: 700,
        parent: "main",
      }),
    ]);
    const out = reviewViewport(s);
    assertValidBriefs(out, s);
    assert.deepEqual(
      out.map((f) => [f.ruleId, f.selector, f.priority]),
      [["decorative-gradient-headline", "main > h1", "strong"]],
    );
  }

  // Nested gradient span inside h1 (-webkit-text-fill-color case where computed color stays dark)
  const nested = snap([
    el({ tag: "header", selector: "header.hero", rect: { x: 0, y: 68, width: 1440, height: 520 } }),
    el({
      tag: "h1",
      selector: "header.hero > h1",
      text: "Product analytics that just works",
      rect: { x: 260, y: 150, width: 920, height: 68 },
      fontSize: 56,
      fontWeight: 800,
      parent: "header.hero",
    }),
    el({
      tag: "span",
      selector: "header.hero > h1 > span.accent",
      text: "just works",
      rect: { x: 780, y: 150, width: 290, height: 68 },
      backgroundImage: "linear-gradient(110deg, #0f766e, #f59e0b)",
      backgroundClip: "text",
      color: "rgb(15, 23, 42)",
      fontSize: 56,
      fontWeight: 800,
      parent: "header.hero > h1",
    }),
  ]);
  const nestedOut = reviewViewport(nested);
  assertValidBriefs(nestedOut, nested);
  assert.deepEqual(
    nestedOut.map((f) => [f.ruleId, f.selector]),
    [["decorative-gradient-headline", "header.hero > h1 > span.accent"]],
  );

  // Negative controls: compact top-bar brand wordmark, solid h1 over gradient hero, and monochrome gradient
  const cleanBrandAndSolidHero = snap([
    el({ tag: "header", selector: "header.top", rect: { x: 0, y: 0, width: 1440, height: 68 } }),
    el({
      tag: "a",
      selector: "header.top > a.brand",
      text: "Proofroom",
      rect: { x: 40, y: 20, width: 118, height: 28 },
      backgroundImage: "linear-gradient(90deg, #1d4ed8, #0ea5e9)",
      backgroundClip: "text",
      color: "transparent",
      fontSize: 20,
      fontWeight: 800,
      parent: "header.top",
    }),
    el({
      tag: "section",
      selector: "section.hero",
      rect: { x: 0, y: 68, width: 1440, height: 420 },
      backgroundImage: "linear-gradient(135deg, #0f172a, #1e293b)",
    }),
    el({
      tag: "h1",
      selector: "section.hero > h1",
      text: "Pick a photo storage plan",
      rect: { x: 120, y: 140, width: 640, height: 52 },
      backgroundImage: "linear-gradient(90deg, #ffffff, #ffffff)",
      backgroundClip: "text",
      color: "rgb(255, 255, 255)",
      fontSize: 44,
      fontWeight: 700,
      parent: "section.hero",
    }),
  ]);
  assert.deepEqual(reviewViewport(cleanBrandAndSolidHero), []);
});

test("unlabeled-chart-figure flags CSS bars, conic donuts, and bare SVG/canvas charts while passing labeled data", () => {
  const barHeights = [72, 104, 88, 132, 118, 160];
  const unlabeledDashboardCharts = snap([
    el({ tag: "main", selector: "main", rect: { x: 0, y: 0, width: 1440, height: 900 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Workspace overview",
      rect: { x: 40, y: 28, width: 480, height: 46 },
      fontSize: 38,
      fontWeight: 800,
      parent: "main",
    }),
    el({
      tag: "div",
      selector: ".chart-bars-card",
      text: "Overview Monthly active users",
      rect: { x: 40, y: 110, width: 640, height: 280 },
      backgroundColor: "rgb(255, 255, 255)",
      borderRadius: 12,
      parent: "main",
    }),
    el({
      tag: "h3",
      selector: ".chart-bars-card > h3",
      text: "Overview",
      rect: { x: 58, y: 128, width: 140, height: 22 },
      fontSize: 16,
      fontWeight: 600,
      parent: ".chart-bars-card",
    }),
    el({
      tag: "div",
      selector: ".bars",
      rect: { x: 58, y: 180, width: 600, height: 180 },
      display: "flex",
      parent: ".chart-bars-card",
    }),
    ...barHeights.map((h, i) =>
      el({
        tag: "i",
        selector: `.bars > i:nth-of-type(${i + 1})`,
        rect: { x: 58 + i * 100, y: 360 - h, width: 76, height: h },
        backgroundImage: "linear-gradient(180deg, #a855f7, #6366f1)",
        borderRadius: 8,
        parent: ".bars",
      }),
    ),
    el({
      tag: "div",
      selector: ".donut-card",
      text: "Traffic Sources Where your users come from",
      rect: { x: 700, y: 110, width: 340, height: 280 },
      backgroundColor: "rgb(255, 255, 255)",
      borderRadius: 12,
      parent: "main",
    }),
    el({
      tag: "h3",
      selector: ".donut-card > h3",
      text: "Traffic Sources",
      rect: { x: 718, y: 128, width: 160, height: 22 },
      fontSize: 16,
      fontWeight: 600,
      parent: ".donut-card",
    }),
    el({
      tag: "div",
      selector: ".donut",
      rect: { x: 795, y: 190, width: 150, height: 150 },
      backgroundImage: "conic-gradient(#6366f1 0 46%, #a855f7 46% 74%, #ec4899 74% 90%, #e2e8f0 90%)",
      borderRadius: 75,
      parent: ".donut-card",
    }),
  ]);

  const out = reviewViewport(unlabeledDashboardCharts);
  assertValidBriefs(out, unlabeledDashboardCharts);
  assert.deepEqual(
    out.map((f) => [f.ruleId, f.selector]),
    [
      ["unlabeled-chart-figure", ".bars"],
      ["unlabeled-chart-figure", ".donut"],
    ],
  );

  // Bare <figure><svg> chart without ticks or values
  const bareSvgFigure = snap([
    el({ tag: "main", selector: "main", rect: { x: 0, y: 0, width: 1280, height: 800 } }),
    el({
      tag: "h1",
      selector: "h1",
      text: "Weekly retention",
      rect: { x: 40, y: 32, width: 420, height: 44 },
      fontSize: 36,
      fontWeight: 700,
      parent: "main",
    }),
    el({
      tag: "figure",
      selector: "figure.retention-plot",
      text: "Retention trend",
      rect: { x: 40, y: 100, width: 680, height: 280 },
      parent: "main",
    }),
    el({
      tag: "svg",
      selector: "figure.retention-plot > svg",
      rect: { x: 40, y: 130, width: 680, height: 240 },
      parent: "figure.retention-plot",
    }),
  ]);
  const svgOut = reviewViewport(bareSvgFigure);
  assertValidBriefs(svgOut, bareSvgFigure);
  assert.deepEqual(
    svgOut.map((f) => [f.ruleId, f.selector]),
    [["unlabeled-chart-figure", "figure.retention-plot"]],
  );

  // Negative controls: small brand SVG, cohort table + equal-size legend swatches, and SVG chart with axis ticks
  const labeledCharts = snap([
    el({ tag: "header", selector: "header", rect: { x: 0, y: 0, width: 1440, height: 68 } }),
    el({
      tag: "svg",
      selector: "header svg.logo",
      rect: { x: 40, y: 23, width: 22, height: 22 },
      parent: "header",
    }),
    el({ tag: "main", selector: "main", rect: { x: 0, y: 68, width: 1440, height: 820 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Did last week's signups stick?",
      rect: { x: 40, y: 104, width: 620, height: 44 },
      fontSize: 40,
      fontWeight: 800,
      parent: "main",
    }),
    el({
      tag: "figure",
      selector: "figure.cohort",
      rect: { x: 40, y: 180, width: 680, height: 340 },
      backgroundColor: "rgb(255, 255, 255)",
      borderRadius: 10,
      parent: "main",
    }),
    el({
      tag: "table",
      selector: "figure.cohort > table",
      text: "Weekly retention by signup week Signed up Week 0 1 2 Jul 7 100% 71% 58% Aug 18 100% 79%",
      rect: { x: 60, y: 200, width: 640, height: 260 },
      parent: "figure.cohort",
    }),
    el({
      tag: "div",
      selector: "figure.cohort > .key",
      text: "Below typical Above typical",
      rect: { x: 60, y: 472, width: 280, height: 20 },
      parent: "figure.cohort",
    }),
    ...[0, 1, 2, 3, 4].map((i) =>
      el({
        tag: "i",
        selector: `.key > i:nth-of-type(${i + 1})`,
        rect: { x: 140 + i * 22, y: 478, width: 18, height: 8 },
        backgroundColor: "rgb(47, 109, 181)",
        borderRadius: 2,
        parent: "figure.cohort > .key",
      }),
    ),
    el({
      tag: "div",
      selector: ".revenue-panel",
      text: "Net revenue $0 $25k $50k Jan Feb Mar Apr",
      rect: { x: 760, y: 180, width: 520, height: 260 },
      parent: "main",
    }),
    el({
      tag: "canvas",
      selector: ".revenue-panel > canvas",
      rect: { x: 780, y: 220, width: 480, height: 190 },
      parent: ".revenue-panel",
    }),
  ]);
  assert.deepEqual(reviewViewport(labeledCharts), []);
});

test("repetitive-decorative-cards flags uniform template triads (including warm-cream) but keeps real comparisons and controls", () => {
  // Warm-cream & terracotta 3-card feature triad without controls or comparison specs
  const creamTriad = snap([
    el({
      tag: "body",
      selector: "body",
      rect: { x: 0, y: 0, width: 1440, height: 900 },
      backgroundColor: "rgb(250, 246, 240)",
    }),
    el({ tag: "main", selector: "main", rect: { x: 120, y: 40, width: 1200, height: 760 }, parent: "body" }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Client proofing for studio photographers",
      rect: { x: 120, y: 64, width: 760, height: 48 },
      fontSize: 42,
      fontWeight: 700,
      parent: "main",
    }),
    el({
      tag: "div",
      selector: "section.features > .cards",
      rect: { x: 120, y: 180, width: 1128, height: 220 },
      display: "grid",
      parent: "main",
    }),
    ...[
      ["Live galleries", "Review shoots in browser tabs without zip downloads."],
      ["Color notes", "Pin crop marks directly onto RAW previews."],
      ["Archive sync", "Mirror approved selects to local studio drives."],
    ].map(([title, copy], idx) => [
      el({
        tag: "div",
        selector: `.cards > .card-${idx + 1}`,
        text: `${title} ${copy}`,
        rect: { x: 120 + idx * 384, y: 180, width: 360, height: 210 },
        backgroundColor: "rgb(255, 253, 249)",
        borderRadius: 18,
        boxShadow: "rgba(64, 42, 28, 0.08) 0px 12px 28px 0px",
        parent: "section.features > .cards",
      }),
      el({
        tag: "div",
        selector: `.cards > .card-${idx + 1} > .icon`,
        rect: { x: 148 + idx * 384, y: 208, width: 48, height: 48 },
        backgroundColor: "rgba(204, 92, 69, 0.14)",
        borderRadius: 12,
        parent: `.cards > .card-${idx + 1}`,
      }),
      el({
        tag: "h3",
        selector: `.cards > .card-${idx + 1} > h3`,
        text: title,
        rect: { x: 148 + idx * 384, y: 272, width: 240, height: 24 },
        fontSize: 20,
        fontWeight: 700,
        parent: `.cards > .card-${idx + 1}`,
      }),
      el({
        tag: "p",
        selector: `.cards > .card-${idx + 1} > p`,
        text: copy,
        rect: { x: 148 + idx * 384, y: 306, width: 300, height: 48 },
        fontSize: 15,
        parent: `.cards > .card-${idx + 1}`,
      }),
    ]).flat(),
  ]);

  const out = reviewViewport(creamTriad);
  assertValidBriefs(out, creamTriad);
  assert.deepEqual(
    out.map((f) => [f.ruleId, f.selector]),
    [["repetitive-decorative-cards", "section.features > .cards"]],
  );

  // Negative control 1: 3-tier pricing comparison with prices, annual conditions, and distinct CTAs
  const threeTierPricing = snap([
    el({ tag: "main", selector: "main", rect: { x: 80, y: 32, width: 1200, height: 760 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Pick a photo storage plan",
      rect: { x: 80, y: 48, width: 640, height: 52 },
      fontSize: 44,
      fontWeight: 800,
      parent: "main",
    }),
    el({
      tag: "section",
      selector: "section.pricing",
      rect: { x: 80, y: 140, width: 1140, height: 340 },
      display: "grid",
      parent: "main",
    }),
    ...[
      ["Solo", "$12 / month", "100 GB for one photographer. Billed annually at $144.", "Choose Solo", "#solo"],
      ["Studio", "$39 / month", "1 TB for a team of five. Billed annually at $468.", "Choose Studio", "#studio"],
      ["Agency", "$99 / month", "5 TB with client proof domains. Billed annually at $1,188.", "Choose Agency", "#agency"],
    ].map(([tier, price, cond, cta], idx) => [
      el({
        tag: "article",
        selector: `section.pricing > article:nth-of-type(${idx + 1})`,
        text: `${tier} ${price} ${cond} ${cta}`,
        rect: { x: 80 + idx * 388, y: 140, width: 364, height: 320 },
        backgroundColor: "rgb(255, 255, 255)",
        borderRadius: 18,
        boxShadow: "rgba(15, 23, 42, 0.08) 0px 10px 24px 0px",
        parent: "section.pricing",
      }),
      el({
        tag: "h2",
        selector: `section.pricing > article:nth-of-type(${idx + 1}) > h2`,
        text: tier,
        rect: { x: 104 + idx * 388, y: 164, width: 180, height: 28 },
        fontSize: 22,
        fontWeight: 700,
        parent: `section.pricing > article:nth-of-type(${idx + 1})`,
      }),
      el({
        tag: "strong",
        selector: `section.pricing > article:nth-of-type(${idx + 1}) > strong`,
        text: price,
        rect: { x: 104 + idx * 388, y: 204, width: 200, height: 38 },
        fontSize: 32,
        fontWeight: 800,
        parent: `section.pricing > article:nth-of-type(${idx + 1})`,
      }),
      el({
        tag: "p",
        selector: `section.pricing > article:nth-of-type(${idx + 1}) > p`,
        text: cond,
        rect: { x: 104 + idx * 388, y: 252, width: 300, height: 48 },
        fontSize: 15,
        parent: `section.pricing > article:nth-of-type(${idx + 1})`,
      }),
      el({
        tag: "a",
        selector: `section.pricing > article:nth-of-type(${idx + 1}) > a`,
        text: cta,
        rect: { x: 104 + idx * 388, y: 390, width: 150, height: 42 },
        backgroundColor: "rgb(20, 90, 73)",
        color: "rgb(255, 255, 255)",
        fontWeight: 600,
        borderRadius: 6,
        role: "link",
        parent: `section.pricing > article:nth-of-type(${idx + 1})`,
      }),
    ]).flat(),
  ]);
  assert.deepEqual(reviewViewport(threeTierPricing), []);

  // Negative control 2: low-radius plain operational panels and interactive cards with links
  const actionableDirectory = snap([
    el({ tag: "main", selector: "main", rect: { x: 40, y: 24, width: 1200, height: 640 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Connected storage targets",
      rect: { x: 40, y: 32, width: 520, height: 44 },
      fontSize: 36,
      fontWeight: 700,
      parent: "main",
    }),
    el({
      tag: "div",
      selector: ".targets",
      rect: { x: 40, y: 110, width: 1140, height: 180 },
      parent: "main",
    }),
    ...["S3 Frankfurt", "Backblaze US-West", "Local NAS"].map((name, idx) => [
      el({
        tag: "div",
        selector: `.targets > .item-${idx + 1}`,
        text: `${name} Healthy Configure`,
        rect: { x: 40 + idx * 384, y: 110, width: 360, height: 160 },
        backgroundColor: "rgb(255, 255, 255)",
        borderRadius: 16,
        boxShadow: "rgba(15, 23, 42, 0.06) 0px 4px 12px 0px",
        parent: ".targets",
      }),
      el({
        tag: "button",
        selector: `.targets > .item-${idx + 1} > button`,
        text: "Configure",
        rect: { x: 64 + idx * 384, y: 214, width: 110, height: 34 },
        borderRadius: 6,
        parent: `.targets > .item-${idx + 1}`,
      }),
    ]).flat(),
  ]);
  assert.deepEqual(reviewViewport(actionableDirectory), []);
});

test("flat-first-screen-hierarchy flags outranked dashboard headings while keeping mobile pricing and dark-mode hero clean", () => {
  // Dashboard where 26px greeting h1 is outranked by four equal 28px KPI tiles
  const flatDashboard = snap([
    el({
      tag: "body",
      selector: "body",
      rect: { x: 0, y: 0, width: 1440, height: 900 },
      backgroundColor: "rgb(248, 250, 252)",
    }),
    el({ tag: "main", selector: "main", rect: { x: 248, y: 0, width: 1192, height: 900 }, parent: "body" }),
    el({
      tag: "h1",
      selector: "main .head h1",
      text: "Welcome back, John",
      rect: { x: 280, y: 28, width: 320, height: 34 },
      fontSize: 26,
      fontWeight: 700,
      parent: "main",
    }),
    el({
      tag: "div",
      selector: "main .kpis",
      rect: { x: 280, y: 96, width: 1120, height: 126 },
      display: "grid",
      parent: "main",
    }),
    ...[
      ["Total Users", "48,210", "+20.1% from last month"],
      ["Active Sessions", "12,394", "+12.5% from last month"],
      ["Conversion Rate", "3.4%", "+0.6% from last month"],
      ["Events Today", "312,408", "-4.2% from last month"],
    ].map(([label, num, delta], idx) => [
      el({
        tag: "div",
        selector: `.kpis > .kpi-${idx + 1}`,
        text: `${label} ${num} ${delta}`,
        rect: { x: 280 + idx * 284, y: 96, width: 268, height: 126 },
        backgroundColor: "rgb(255, 255, 255)",
        borderRadius: 16,
        boxShadow: "rgba(15, 23, 42, 0.06) 0px 4px 14px 0px",
        parent: "main .kpis",
      }),
      el({
        tag: "b",
        selector: `.kpis > .kpi-${idx + 1} > b`,
        text: num,
        rect: { x: 298 + idx * 284, y: 140, width: 160, height: 34 },
        fontSize: 28,
        fontWeight: 700,
        parent: `.kpis > .kpi-${idx + 1}`,
      }),
    ]).flat(),
  ]);

  const out = reviewViewport(flatDashboard);
  assertValidBriefs(out, flatDashboard);
  assert.deepEqual(
    out.map((f) => [f.ruleId, f.selector]),
    [
      ["flat-first-screen-hierarchy", "main .head h1"],
      ["repetitive-decorative-cards", "main .kpis"],
    ],
  );

  // Negative control A: mobile 390x844 clean pricing page where h1 is 30px and 2 plan prices are 32px
  const mobileClearPricing = snap(
    [
      el({ tag: "main", selector: "main", rect: { x: 20, y: 18, width: 350, height: 620 } }),
      el({
        tag: "h1",
        selector: "main > h1",
        text: "Pick a photo storage plan",
        rect: { x: 20, y: 56, width: 350, height: 66 },
        fontSize: 30,
        fontWeight: 700,
        parent: "main",
      }),
      el({
        tag: "article",
        selector: "article.solo",
        text: "Solo 100 GB for one photographer $12 / month Billed annually at $144. Choose Solo",
        rect: { x: 20, y: 142, width: 350, height: 210 },
        parent: "main",
      }),
      el({
        tag: "strong",
        selector: "article.solo > strong",
        text: "$12 / month",
        rect: { x: 20, y: 210, width: 180, height: 38 },
        fontSize: 32,
        fontWeight: 700,
        parent: "article.solo",
      }),
      el({
        tag: "a",
        selector: "article.solo > a",
        text: "Choose Solo",
        rect: { x: 20, y: 292, width: 132, height: 42 },
        backgroundColor: "rgb(20, 90, 73)",
        color: "rgb(255, 255, 255)",
        fontWeight: 600,
        borderRadius: 6,
        parent: "article.solo",
      }),
      el({
        tag: "article",
        selector: "article.studio",
        text: "Studio 1 TB for a team of five $39 / month Billed annually at $468. Choose Studio",
        rect: { x: 20, y: 370, width: 350, height: 210 },
        parent: "main",
      }),
      el({
        tag: "strong",
        selector: "article.studio > strong",
        text: "$39 / month",
        rect: { x: 20, y: 438, width: 180, height: 38 },
        fontSize: 32,
        fontWeight: 700,
        parent: "article.studio",
      }),
      el({
        tag: "a",
        selector: "article.studio > a",
        text: "Choose Studio",
        rect: { x: 20, y: 520, width: 142, height: 42 },
        backgroundColor: "rgb(20, 90, 73)",
        color: "rgb(255, 255, 255)",
        fontWeight: 600,
        borderRadius: 6,
        parent: "article.studio",
      }),
    ],
    { width: 390, height: 844, scrollHeight: 844 },
  );
  assert.deepEqual(reviewViewport(mobileClearPricing), []);

  // Negative control B: dark-mode hero with 1 nav CTA, 1 primary white CTA, and 1 dark ghost button
  const darkHero = snap([
    el({
      tag: "body",
      selector: "body",
      rect: { x: 0, y: 0, width: 1440, height: 900 },
      backgroundColor: "rgb(14, 16, 18)",
    }),
    el({
      tag: "a",
      selector: "nav a.cta",
      text: "Sign in",
      rect: { x: 1280, y: 18, width: 108, height: 36 },
      backgroundColor: "rgb(29, 33, 39)",
      color: "rgb(255, 255, 255)",
      fontWeight: 600,
      borderRadius: 6,
      parent: "body",
    }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Check drafts before release",
      rect: { x: 120, y: 160, width: 680, height: 54 },
      color: "rgb(255, 255, 255)",
      fontSize: 46,
      fontWeight: 800,
      parent: "body",
    }),
    el({
      tag: "a",
      selector: "main a.primary",
      text: "Install CLI",
      rect: { x: 120, y: 250, width: 148, height: 44 },
      backgroundColor: "rgb(255, 255, 255)",
      color: "rgb(14, 16, 18)",
      fontWeight: 700,
      borderRadius: 6,
      parent: "body",
    }),
    el({
      tag: "a",
      selector: "main a.secondary",
      text: "Read docs",
      rect: { x: 284, y: 250, width: 136, height: 44 },
      backgroundColor: "rgb(29, 33, 39)",
      color: "rgb(226, 232, 240)",
      fontWeight: 600,
      borderRadius: 6,
      parent: "body",
    }),
  ]);
  assert.deepEqual(reviewViewport(darkHero), []);
});

test("flat-first-screen-hierarchy catches competing primary CTAs and blank wireframe showcases", () => {
  const competingCtas = snap([
    el({
      tag: "body",
      selector: "body",
      rect: { x: 0, y: 0, width: 1280, height: 800 },
      backgroundColor: "rgb(255, 255, 255)",
    }),
    el({ tag: "main", selector: "main", rect: { x: 80, y: 40, width: 1120, height: 680 }, parent: "body" }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Release review workbench",
      rect: { x: 80, y: 80, width: 620, height: 52 },
      fontSize: 44,
      fontWeight: 800,
      parent: "main",
    }),
    ...["Start trial", "Book demo", "Launch cloud", "Join waitlist"].map((label, idx) =>
      el({
        tag: "a",
        selector: `main a.btn-${idx + 1}`,
        text: label,
        rect: { x: 80 + idx * 164, y: 170, width: 148, height: 44 },
        backgroundImage: "linear-gradient(135deg, #4f46e5, #9333ea)",
        color: "rgb(255, 255, 255)",
        fontWeight: 700,
        borderRadius: 999,
        parent: "main",
      }),
    ),
  ]);
  const ctaOut = reviewViewport(competingCtas);
  assertValidBriefs(ctaOut, competingCtas);
  assert.deepEqual(
    ctaOut.map((f) => [f.ruleId, f.selector, f.priority]),
    [["flat-first-screen-hierarchy", "main", "moderate"]],
  );

  const blankShowcase = snap([
    el({ tag: "main", selector: "main", rect: { x: 0, y: 0, width: 1280, height: 800 } }),
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Analytics for every release",
      rect: { x: 240, y: 72, width: 800, height: 56 },
      fontSize: 48,
      fontWeight: 800,
      parent: "main",
    }),
    el({
      tag: "div",
      selector: ".hero-mock",
      rect: { x: 180, y: 180, width: 920, height: 320 },
      backgroundColor: "rgb(255, 255, 255)",
      borderRadius: 18,
      parent: "main",
    }),
    ...[0, 1, 2, 3, 4].map((idx) =>
      el({
        tag: "div",
        selector: `.hero-mock > .skeleton-${idx + 1}`,
        rect: { x: 210, y: 210 + idx * 24, width: 220 - idx * 18, height: 10 },
        backgroundColor: "rgb(226, 232, 240)",
        borderRadius: 5,
        parent: ".hero-mock",
      }),
    ),
  ]);
  const mockOut = reviewViewport(blankShowcase);
  assertValidBriefs(mockOut, blankShowcase);
  assert.deepEqual(
    mockOut.map((f) => [f.ruleId, f.selector]),
    [["flat-first-screen-hierarchy", ".hero-mock"]],
  );
});

test("hidden ancestors, banner stat callouts, and collapsed heading-to-body scale behave deterministically", () => {
  const s = snap([
    el({ tag: "main", selector: "main", rect: { x: 0, y: 0, width: 1280, height: 900 } }),
    // Collapsed h1 (19px) over 16px body prose
    el({
      tag: "h1",
      selector: "main > h1",
      text: "Storage overview",
      rect: { x: 80, y: 48, width: 420, height: 26 },
      fontSize: 19,
      fontWeight: 700,
      parent: "main",
    }),
    el({
      tag: "p",
      selector: "main > p.lead",
      text: "Review active client folders and archive retention schedules across teams.",
      rect: { x: 80, y: 86, width: 640, height: 24 },
      fontSize: 16,
      parent: "main",
    }),
    // Decorative rounded gradient banner with 4 unattributed gradient stat numbers
    el({
      tag: "div",
      selector: ".stats-band",
      rect: { x: 80, y: 160, width: 1120, height: 164 },
      backgroundImage: "linear-gradient(135deg, #eef2ff, #faf5ff)",
      borderRadius: 20,
      display: "grid",
      parent: "main",
    }),
    ...[
      ["12,000+", "Teams onboard"],
      ["8B", "Events monthly"],
      ["4.9", "Average score"],
      ["99.99%", "Uptime SLA"],
    ].map(([num, label], idx) => [
      el({
        tag: "div",
        selector: `.stats-band > .cell-${idx + 1}`,
        text: `${num} ${label}`,
        rect: { x: 110 + idx * 270, y: 196, width: 240, height: 92 },
        parent: ".stats-band",
      }),
      el({
        tag: "div",
        selector: `.stats-band > .cell-${idx + 1} > .num`,
        text: num,
        rect: { x: 110 + idx * 270, y: 196, width: 240, height: 48 },
        backgroundImage: "linear-gradient(90deg, #6366f1, #ec4899)",
        backgroundClip: "text",
        color: "transparent",
        fontSize: 42,
        fontWeight: 800,
        parent: `.stats-band > .cell-${idx + 1}`,
      }),
    ]).flat(),
    // Hidden drawer containing a gradient h2 and bare canvas must be ignored
    el({
      tag: "aside",
      selector: "aside.drawer",
      rect: { x: 0, y: 0, width: 420, height: 800 },
      display: "none",
      parent: "main",
    }),
    el({
      tag: "h2",
      selector: "aside.drawer > h2",
      text: "Hidden gradient drawer heading",
      rect: { x: 24, y: 24, width: 360, height: 40 },
      backgroundImage: "linear-gradient(90deg, #7022df, #de207b)",
      backgroundClip: "text",
      color: "transparent",
      fontSize: 32,
      fontWeight: 800,
      parent: "aside.drawer",
    }),
    el({
      tag: "canvas",
      selector: "aside.drawer > canvas",
      rect: { x: 24, y: 90, width: 360, height: 200 },
      parent: "aside.drawer",
    }),
  ]);

  const out = reviewViewport(s);
  assertValidBriefs(out, s);
  assert.deepEqual(
    out.map((f) => [f.ruleId, f.selector, f.priority]),
    [
      ["flat-first-screen-hierarchy", "main > h1", "strong"],
      ["repetitive-decorative-cards", ".stats-band", "moderate"],
    ],
  );
});
