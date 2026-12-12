import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseDocumentFile, parseDocumentText } from "../src/kernel/document-model.mjs";
import { buildZipArchive } from "../src/kernel/ooxml-binary.mjs";
import {
  loadSinglePack,
  resolveActivePacks,
  runDeterministicPackChecks,
} from "../src/kernel/pack-loader.mjs";
import { validatePackPath } from "../src/kernel/pack-validator.mjs";

function makeSyntheticDoc(overrides = {}) {
  return {
    filePath: "fixture.md",
    format: "md",
    modality: "prose",
    language: "en",
    segments: [],
    paragraphs: [],
    artifacts: {
      links: [],
      codeBlocks: [],
      rawFormattingLeaks: [],
    },
    ...overrides,
  };
}

test("v1.2.0 artifact-qa: empty hydrated anchors, [ALL_CAPS] domain acronyms, informal lmk, PDF & DOCX hygiene", async () => {
  // 1. Empty hydrated anchor skipped; visible dead link still flagged
  const hydratedDoc = makeSyntheticDoc({
    filePath: "app.html",
    format: "html",
    modality: "web-ui",
    links: [
      {
        url: "#",
        label: "",
        raw: '<a class="mono" id="release-version-link" href="#"></a>',
        line: 1,
        isEmptyHydratedAnchor: true,
      },
      {
        url: "#",
        label: "Read the full security report",
        raw: '<a href="#">Read the full security report</a>',
        line: 2,
        isEmptyHydratedAnchor: false,
      },
    ],
  });
  const commonQa = await loadSinglePack("common/core/artifact-qa");
  const hydratedFindings = await runDeterministicPackChecks(hydratedDoc, [commonQa]);
  const deadLinks = hydratedFindings.filter((f) => f.ruleId === "common/core/artifact-qa/placeholder-dead-link");
  assert.equal(deadLinks.length, 1);
  assert.equal(deadLinks[0].line, 2);

  // 2. Domain acronym brackets are never flagged, while explicit [ALL_CAPS] template slots are flagged
  const cleanAcronyms = parseDocumentText(
    "Log [INFO] [HTTP] [GET] /health returned [OK] with [JSON] per [RFC] for [API] [SQL] [POST].",
    "ops.md",
    "md",
  );
  const enPacks = await resolveActivePacks(cleanAcronyms);
  assert.equal((await runDeterministicPackChecks(cleanAcronyms, enPacks)).length, 0);

  const slotDoc = parseDocumentText("Contact [YOUR_NAME] at [COMPANY_NAME] or [INSERT_URL].", "draft.md", "md");
  const slotFindings = await runDeterministicPackChecks(slotDoc, enPacks);
  assert.ok(slotFindings.some((f) => f.ruleId === "common/core/artifact-qa/unfilled-placeholder"));

  // 3. Informal "let me know" / "lmk" exempt; chatbot residue caught
  const informalDoc = parseDocumentText(
    "Pushed the fix to staging.\n\nLet me know if Tuesday works.\n\nlmk what you think.",
    "chat.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(informalDoc, enPacks)).length, 0);

  const botDoc = parseDocumentText(
    "Migration finished.\n\nLet me know if you need anything else!\n\nHope this helps!",
    "bot.md",
    "md",
  );
  const botFindings = await runDeterministicPackChecks(botDoc, enPacks);
  assert.equal(
    botFindings.filter((f) => f.ruleId === "en/core/artifact-qa/chatbot-artifact").length,
    2,
  );

  // 4. PDF hygiene checks consuming doc.pdfSignals
  const badPdfDoc = makeSyntheticDoc({
    filePath: "export.pdf",
    format: "pdf",
    modality: "document",
    pdfSignals: {
      pageCount: 3,
      isSlideDeck: false,
      externalActions: [
        { type: "GoToR", target: "appendix.pdf", page: 1 },
        { type: "Launch", target: "/usr/local/bin/open", page: 2 },
      ],
      type3Fonts: [{ name: "F9-Bitmap", page: 1, hasUnmappedGlyphs: true }],
      titleMetadata: "http://localhost:3000/preview",
      mojibakePages: [{ page: 2, count: 4, sample: "\uFFFD\uFFFD\uFFFD\uFFFD" }],
      emptyPages: [],
      trailingOrphanPage: { page: 3, wordCount: 4, sample: "Page 3" },
    },
  });
  const pdfFindings = await runDeterministicPackChecks(badPdfDoc, [commonQa]);
  const byRule = new Map(pdfFindings.map((f) => [f.ruleId, f]));
  assert.equal(byRule.get("common/core/artifact-qa/pdf-external-file-action")?.severity, "error");
  assert.equal(
    pdfFindings.filter((f) => f.ruleId === "common/core/artifact-qa/pdf-external-file-action").length,
    2,
  );
  assert.equal(byRule.get("common/core/artifact-qa/pdf-mojibake-or-tofu")?.severity, "error");
  assert.equal(byRule.get("common/core/artifact-qa/pdf-type3-font")?.severity, "warning");
  assert.equal(byRule.get("common/core/artifact-qa/pdf-generic-metadata-leak")?.severity, "warning");
  assert.equal(byRule.get("common/core/artifact-qa/pdf-trailing-orphan-page")?.severity, "warning");

  // Clean PDF signals produce 0 defects
  const cleanPdfDoc = makeSyntheticDoc({
    filePath: "clean.pdf",
    format: "pdf",
    modality: "document",
    pdfSignals: {
      pageCount: 2,
      isSlideDeck: false,
      externalActions: [],
      type3Fonts: [],
      titleMetadata: "Q3 Latency Review",
      mojibakePages: [],
      emptyPages: [],
      trailingOrphanPage: null,
    },
  });
  assert.equal((await runDeterministicPackChecks(cleanPdfDoc, [commonQa])).length, 0);

  // 5. DOCX hygiene checks via ooxmlSignals + real DOCX paragraphs (broken field ref, header/footer, raw MD table & fence)
  const badDocxSignals = makeSyntheticDoc({
    filePath: "spec.docx",
    format: "docx",
    modality: "document",
    ooxmlSignals: {
      unreplacedPlaceholders: [],
      shapeOverflows: [],
      brokenFieldRefs: [{ text: "Error! Reference source not found.", location: "word/document.xml" }],
      headerFooterPlaceholders: [{ text: "[Company Name] - Draft", location: "word/header1.xml" }],
    },
    segments: [
      { id: "P1-S1", paragraphId: "P1", line: 1, text: "| Service | p95 |\n| --- | --- |\n| API | 18ms |" },
      { id: "P2-S1", paragraphId: "P2", line: 4, text: "```json\n{\"ok\": true}\n```" },
    ],
  });
  const docxFindings = await runDeterministicPackChecks(badDocxSignals, [commonQa]);
  const docxRuleIds = docxFindings.map((f) => f.ruleId);
  assert.ok(docxRuleIds.includes("common/core/artifact-qa/docx-broken-field-ref"));
  assert.ok(docxRuleIds.includes("common/core/artifact-qa/docx-header-footer-placeholder"));
  assert.equal(
    docxFindings.filter((f) => f.ruleId === "common/core/artifact-qa/raw-markdown-leak").length,
    2,
  );
});

test("v1.2.0 web-ui: exempt disabled buttons, exact line numbers, and 4 new zero-browser rules", async () => {
  const webUiPack = await loadSinglePack("common/modality/web-ui");

  const uiDoc = makeSyntheticDoc({
    filePath: "landing.html",
    format: "html",
    modality: "web-ui",
    uiSignals: {
      missingSvgViewBox: true,
      missingSvgViewBoxLine: 3,
      disabledButtons: [
        { text: '<button id="h" hidden disabled>Hidden</button>', line: 5, isHidden: true },
        { text: '<button data-allow-disabled="in-flight" disabled>Saving</button>', line: 6, allowDisabled: true },
        { text: '<button aria-disabled="true" title="Attach file">Send</button>', line: 7, hasAriaDisabledWithTitle: true },
        { text: '<button type="button" disabled>Create ticket</button>', line: 8 },
      ],
      fakeFormSubmits: [{ text: "<form onSubmit={e => { e.preventDefault(); setMsg('Thank you'); }}>", line: 12 }],
      placeholderMedia: [{ text: '<img src="https://placehold.co/600x400">', src: "https://placehold.co/600x400", line: 18 }],
      purplePinkGradients: [{ text: "from-purple-500 to-pink-500", line: 21 }],
      gradientHeadlines: [{ text: '<h1 class="bg-clip-text text-transparent bg-gradient-to-r">', line: 24 }],
      glowBlobs: [{ text: "blur-3xl rounded-full", line: 27 }],
      pillBadges: [
        { text: "Fast", line: 30 },
        { text: "Safe", line: 31 },
        { text: "Open", line: 32 },
        { text: "Cloud", line: 33 },
      ],
      eyebrowKickers: [
        { text: "FEATURES", line: 35 },
        { text: "SECURITY", line: 45 },
        { text: "PRICING", line: 55 },
      ],
      backdropBlurCount: 3,
      backdropBlurLine: 60,
    },
  });

  const findings = await runDeterministicPackChecks(uiDoc, [webUiPack]);
  const map = new Map(findings.map((f) => [f.ruleId, f]));

  assert.equal(findings.filter((f) => f.ruleId === "common/modality/web-ui/unexplained-disabled-button").length, 1);
  assert.equal(map.get("common/modality/web-ui/unexplained-disabled-button")?.line, 8);
  assert.equal(map.get("common/modality/web-ui/svg-missing-viewbox")?.line, 3);
  assert.equal(map.get("common/modality/web-ui/fake-form-submit")?.severity, "warning");
  assert.equal(map.get("common/modality/web-ui/fake-form-submit")?.line, 12);
  assert.equal(map.get("common/modality/web-ui/placeholder-media-src")?.severity, "error");
  assert.equal(map.get("common/modality/web-ui/placeholder-media-src")?.line, 18);
  assert.equal(map.get("common/modality/web-ui/neon-ai-gradient")?.line, 21);
  assert.equal(map.get("common/modality/web-ui/gradient-text-headline")?.priority, "moderate");
  assert.equal(map.get("common/modality/web-ui/gradient-text-headline")?.line, 24);
  assert.equal(map.get("common/modality/web-ui/glow-blob-backdrop")?.line, 27);
  assert.equal(map.get("common/modality/web-ui/pill-badge-soup")?.line, 30);
  assert.equal(map.get("common/modality/web-ui/eyebrow-kicker-spam")?.priority, "hint");
  assert.equal(map.get("common/modality/web-ui/eyebrow-kicker-spam")?.line, 35);
  assert.equal(map.get("common/modality/web-ui/glassmorphism-overuse")?.line, 60);

  // Two eyebrow kickers must NOT fire (< 3 threshold)
  const twoKickersDoc = makeSyntheticDoc({
    filePath: "clean.html",
    format: "html",
    modality: "web-ui",
    uiSignals: {
      eyebrowKickers: [
        { text: "OVERVIEW", line: 10 },
        { text: "METRICS", line: 20 },
      ],
    },
  });
  assert.equal((await runDeterministicPackChecks(twoKickersDoc, [webUiPack])).length, 0);
});

test("v1.2.0 slide-deck: CJK word-wall calibration, PPTX ooxmlSignals, and speaker-note directive checks", async () => {
  const commonDeck = await loadSinglePack("common/modality/slide-deck");
  const enDeck = await loadSinglePack("en/modality/slide-deck");
  const zhDeck = await loadSinglePack("zh/modality/slide-deck");

  const calibratedDeckDoc = makeSyntheticDoc({
    filePath: "briefing.pptx",
    format: "pptx",
    modality: "slide-deck",
    language: "zh",
    artifacts: {
      links: [],
      codeBlocks: [],
      rawFormattingLeaks: [],
      deckSignals: {
        slideCount: 4,
        slides: [
          { index: 1, firstSegmentId: "P1-S1", title: "Normal CJK Read-Ahead", wordCount: 25, cjkCount: 320, bulletCount: 3, autofitFontScale: 100 },
          { index: 2, firstSegmentId: "P2-S1", title: "Dense CJK Slide", wordCount: 30, cjkCount: 430, bulletCount: 2, autofitFontScale: 100 },
          { index: 3, firstSegmentId: "P3-S1", title: "Unreadable CJK Wall", wordCount: 40, cjkCount: 580, bulletCount: 2, autofitFontScale: 100 },
          { index: 4, firstSegmentId: "P4-S1", title: "EN Word Wall", wordCount: 135, cjkCount: 0, bulletCount: 2, autofitFontScale: 100 },
        ],
      },
    },
    ooxmlSignals: {
      unreplacedPlaceholders: [{ slideIndex: 1, text: "Click to add subtitle", location: "ppt/slides/slide1.xml" }],
      shapeOverflows: [{ slideIndex: 2, text: "Q3 Revenue Breakdown", reason: "Shape extends past right edge (x+cx > slideCx*1.02)." }],
      brokenFieldRefs: [],
      headerFooterPlaceholders: [],
    },
  });

  const deckFindings = await runDeterministicPackChecks(calibratedDeckDoc, [commonDeck]);
  const walls = deckFindings.filter((f) => f.ruleId === "common/modality/slide-deck/slide-word-wall");
  assert.equal(walls.length, 3);
  assert.equal(walls[0].originalQuote, "Dense CJK Slide");
  assert.equal(walls[0].priority, "moderate");
  assert.equal(walls[1].originalQuote, "Unreadable CJK Wall");
  assert.equal(walls[1].priority, "strong");
  assert.equal(walls[2].originalQuote, "EN Word Wall");
  assert.equal(walls[2].priority, "strong");

  assert.equal(
    deckFindings.find((f) => f.ruleId === "common/modality/slide-deck/pptx-unreplaced-placeholder")?.severity,
    "error",
  );
  assert.equal(
    deckFindings.find((f) => f.ruleId === "common/modality/slide-deck/pptx-shape-bounds-overflow")?.severity,
    "warning",
  );

  // Speaker notes inspected for leaked-slide-directive (EN & ZH) without misfiring buzzword-slide-headline
  const enNotesDoc = makeSyntheticDoc({
    filePath: "deck.pptx",
    format: "pptx",
    modality: "slide-deck",
    language: "en",
    segments: [
      { id: "S1-N1", paragraphId: "P1", line: 1, text: "Here are the speaker notes: walk through Q3 numbers.", meta: { isSpeakerNote: true, slideIndex: 1 } },
      { id: "S1-N2", paragraphId: "P2", line: 1, text: "[Pause for audience]", meta: { isSpeakerNote: true, slideIndex: 1 } },
      { id: "S1-N3", paragraphId: "P3", line: 1, text: "Unlocking Synergies", meta: { isSpeakerNote: true, slideIndex: 1 } },
    ],
  });
  const enNotesFindings = await runDeterministicPackChecks(enNotesDoc, [enDeck]);
  assert.equal(
    enNotesFindings.filter((f) => f.ruleId === "en/modality/slide-deck/leaked-slide-directive").length,
    2,
  );
  assert.equal(
    enNotesFindings.some((f) => f.ruleId === "en/modality/slide-deck/buzzword-slide-headline"),
    false,
  );

  const zhNotesDoc = makeSyntheticDoc({
    filePath: "deck-zh.pptx",
    format: "pptx",
    modality: "slide-deck",
    language: "zh",
    segments: [
      { id: "S1-N1", paragraphId: "P1", line: 1, text: "以下是本页演讲者备注：重点强调延迟下降。", meta: { isSpeakerNote: true, slideIndex: 1 } },
      { id: "S1-N2", paragraphId: "P2", line: 1, text: "【停顿两秒】", meta: { isSpeakerNote: true, slideIndex: 1 } },
    ],
  });
  const zhNotesFindings = await runDeterministicPackChecks(zhNotesDoc, [zhDeck]);
  assert.equal(
    zhNotesFindings.filter((f) => f.ruleId === "zh/modality/slide-deck/leaked-slide-directive").length,
    2,
  );
});

test("slide title advice keeps units and uses a topic when a result lacks evidence", async () => {
  for (const [language, text, advice] of [
    ["en", "Unlocking Synergies", /units.*topic/],
    ["zh", "顶层设计与生态赋能", /单位.*议题/],
  ]) {
    const doc = makeSyntheticDoc({
      format: "pptx", modality: "slide-deck", language,
      segments: [{ id: "S1", paragraphId: "P1", line: 1, text, meta: { slideIndex: 1 } }],
    });
    const pack = await loadSinglePack(`${language}/modality/slide-deck`);
    const [item] = await runDeterministicPackChecks(doc, [pack]);
    assert.ok(item.ruleId.endsWith("/buzzword-slide-headline"));
    assert.match(item.rewritePrompt, advice);
    assert.doesNotMatch(item.rewritePrompt, /\[.+\]/);
  }
});

test("v1.2.0 prose & genre: isCodeStyle skip, EN meta-narration/bold UI labels, ZH 公众号 & anti-trap restraint, and 16th pack zh/genre/wechat-im", async () => {
  // 1. isCodeStyle segments skipped across prose & genre packs
  const codeStyledDoc = makeSyntheticDoc({
    filePath: "spec.docx",
    format: "docx",
    modality: "document",
    language: "en",
    segments: [
      {
        id: "P1-S1",
        paragraphId: "P1",
        line: 1,
        text: "It is worth noting that the cache is 5x faster and never fails.",
        meta: { isCodeStyle: true },
      },
    ],
  });
  const enAll = await resolveActivePacks(codeStyledDoc, { languages: ["en"], genres: ["tech-doc", "essay"] });
  assert.equal((await runDeterministicPackChecks(codeStyledDoc, enAll)).length, 0);

  // 2. EN meta-narration (>= 2 hits) & bold UI label exemption
  const singleMeta = parseDocumentText(
    "In this article we'll explore WAL recovery. Replicas replay frames in 18ms.",
    "one.md",
    "md",
  );
  const enCore = await resolveActivePacks(singleMeta);
  assert.equal(
    (await runDeterministicPackChecks(singleMeta, enCore)).some((f) => f.ruleId === "en/core/prose/meta-narration"),
    false,
  );

  const doubleMeta = parseDocumentText(
    "In this article we'll explore WAL recovery.\n\nAs we've seen above, quorum commits prevent split-brain.",
    "two.md",
    "md",
  );
  assert.ok(
    (await runDeterministicPackChecks(doubleMeta, enCore)).some((f) => f.ruleId === "en/core/prose/meta-narration"),
  );

  const uiLabelList = parseDocumentText(
    [
      "- **Settings > Privacy**: Toggle telemetry off.",
      "- **Note**: Restart the daemon after editing ports.",
      "- **File -> Export**: Choose CSV format.",
      "- **Warning**: Keep WAL files intact.",
    ].join("\n"),
    "ui-guide.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(uiLabelList, enCore)).length, 0);

  // 3. ZH Specimen 4 Hit vs Clean + conclusion-announcing-colon + reader-flattery + anti-trap verification
  const zhSpec4Hit = parseDocumentText(
    "在数字化浪潮席卷全球的今天，如何打破数据孤岛已成为每个团队绕不开的核心命题。这不仅是一次工具升级，更是一场组织认知的深度重塑。综上所述，唯有拥抱变化，方能行稳致远。你怎么看？欢迎在评论区留言讨论！",
    "mp-hit.md",
    "md",
  );
  const zhEssayPacks = await resolveActivePacks(zhSpec4Hit, { languages: ["zh"], genres: ["essay"] });
  const zhSpec4Rules = (await runDeterministicPackChecks(zhSpec4Hit, zhEssayPacks)).map((f) => f.ruleId);
  assert.ok(zhSpec4Rules.includes("zh/core/prose/hollow-transition"));
  assert.ok(zhSpec4Rules.includes("zh/core/prose/grand-contrast-shell"));
  assert.ok(zhSpec4Rules.includes("zh/genre/essay/forced-philosophical-ending"));
  assert.ok(zhSpec4Rules.includes("zh/genre/essay/engagement-bait-closer"));

  const zhSpec4Clean = parseDocumentText(
    "我们把夜间批处理从单机脚本迁到队列调度后，平均失败重试次数从 11 次降到 1 次。这不只是换了调度器，而是把超时重试和幂等键拆成了两个独立步骤。下周会补上导出对账脚本的耗时统计。",
    "mp-clean.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(zhSpec4Clean, zhEssayPacks)).length, 0);

  // Anti-trap: single buzzword / 首先/其次 / 这意味着 must NOT be flagged
  const zhOverturnedMyths = parseDocumentText(
    "首先说明本次排查背景，其次给出接口耗时数据。这意味着夜间批处理已经稳定，工具能够赋能研发日常排障。",
    "clean-zh.md",
    "md",
  );
  const zhCorePacks = await resolveActivePacks(zhOverturnedMyths);
  assert.equal((await runDeterministicPackChecks(zhOverturnedMyths, zhCorePacks)).length, 0);

  // 4. 16th built-in pack: zh/genre/wechat-im (Specimens 5 & 6 Hit + Clean)
  const wechatValidation = validatePackPath("packs/zh/genre/wechat-im");
  assert.equal(wechatValidation.ok, true, JSON.stringify(wechatValidation.violations));

  const spec5Hit = parseDocumentText(
    "收到，关于行情接口的联调情况，我这边已完成初步实测，核心结论如下：① 旧测试账号已于月底过期（报错码 -1010）；② 标准「基础行情 API」并不包含「历史复权正文」——若需接入，烦请您那边拉群对接商务。有任何问题随时发我，多谢。",
    "wc5-hit.md",
    "md",
  );
  const wechatPacks = await resolveActivePacks(spec5Hit, { languages: ["zh"], genres: ["wechat-im"] });
  assert.ok(wechatPacks.some((p) => p.name === "zh/genre/wechat-im"));
  const spec5Rules = (await runDeterministicPackChecks(spec5Hit, wechatPacks)).map((f) => f.ruleId);
  assert.ok(spec5Rules.includes("zh/genre/wechat-im/im-service-wrapper"));
  assert.ok(spec5Rules.includes("zh/genre/wechat-im/im-decorative-punctuation"));

  const spec5Clean = parseDocumentText(
    "行情接口我刚拿旧测试号试了下已经过期了 报错 -1010 另外标准基础包里没有历史复权正文\n\n拉群后主要跟对方确认这两件事：\n- 给个新的机构版测试号和接口文档\n- 确认历史复权正文和展示授权怎么计费",
    "wc5-clean.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(spec5Clean, wechatPacks)).length, 0);

  const spec6Hit = parseDocumentText(
    "亲，您好！✨非常感谢您对本店的关注与支持！📦这款商品品相绝佳，现货秒发，绝对物超所值～有任何问题随时联系小店，祝您使用愉快，期待您的宝贵好评哦！🙏",
    "wc6-hit.md",
    "md",
  );
  const spec6Rules = (await runDeterministicPackChecks(spec6Hit, wechatPacks)).map((f) => f.ruleId);
  assert.ok(spec6Rules.includes("zh/genre/wechat-im/im-service-wrapper"));
  assert.ok(spec6Rules.includes("zh/genre/wechat-im/im-decorative-punctuation"));
  assert.ok(spec6Rules.includes("zh/genre/wechat-im/im-emoji-cluster"));

  const spec6Clean = parseDocumentText(
    "还在的 成色跟图里一样 没有拆过 今天五点前拍下能发顺丰",
    "wc6-clean.md",
    "md",
  );
  assert.equal((await runDeterministicPackChecks(spec6Clean, wechatPacks)).length, 0);
});

test("v1.2.0 1-character perturbation stability: stray NBSP, ZWSP, whitespace, or punctuation never flips clean human fixtures to flagged", async () => {
  const cleanFixtures = [
    {
      name: "en-engineering-note.md",
      format: "md",
      lang: "en",
      genres: ["tech-doc"],
      text: "PostgreSQL p95 latency dropped from 142ms to 18ms across 4 read replicas. Let me know if Tuesday works.",
    },
    {
      name: "zh-engineering-essay.md",
      format: "md",
      lang: "zh",
      genres: ["essay"],
      text: "我们把夜间批处理从单机脚本迁到队列调度后，平均失败重试次数从 11 次降到 1 次。这不只是换了调度器，而是把超时重试和幂等键拆成了两个独立步骤。",
    },
    {
      name: "zh-wechat-reply.md",
      format: "md",
      lang: "zh",
      genres: ["wechat-im"],
      text: "还在的 成色跟图里一样 没有拆过 今天五点前拍下能发顺丰",
    },
    {
      name: "en-card.html",
      format: "html",
      lang: "en",
      genres: [],
      text: '<article class="border p-4"><h2>Queue Depth</h2><p>Worker latency stayed at 14ms.</p><button type="button">Refresh</button></article>',
    },
  ];

  const perturbations = [
    (s) => `${s}\u00A0`,
    (s) => ` ${s}`,
    (s) => `${s} `,
    (s) => s.replace(" ", "\u00A0"),
    (s) => `${s}\n`,
    (s) => (s.includes(".") ? s.replace(".", "..") : `${s}.`),
    (s) => `${s.slice(0, Math.floor(s.length / 2))}\u200B${s.slice(Math.floor(s.length / 2))}`,
  ];

  for (const fx of cleanFixtures) {
    const baseDoc = parseDocumentText(fx.text, fx.name, fx.format);
    const packs = await resolveActivePacks(baseDoc, { languages: [fx.lang], genres: fx.genres });
    assert.equal(
      (await runDeterministicPackChecks(baseDoc, packs)).length,
      0,
      `Baseline fixture '${fx.name}' should be clean`,
    );

    for (let idx = 0; idx < perturbations.length; idx++) {
      const mutated = perturbations[idx](fx.text);
      const mutDoc = parseDocumentText(mutated, fx.name, fx.format);
      const mutFindings = await runDeterministicPackChecks(mutDoc, packs);
      assert.equal(
        mutFindings.length,
        0,
        `1-char perturbation #${idx} on '${fx.name}' unexpectedly triggered: ${mutFindings.map((f) => f.ruleId).join(", ")}`,
      );
    }
  }
});

test("v1.2.0 real DOCX ZIP integration: broken field refs and raw Markdown tables detected end-to-end", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dislop-docx-v120-"));
  try {
    const docxPath = path.join(tmpDir, "broken.docx");
    fs.writeFileSync(
      docxPath,
      buildZipArchive({
        "word/document.xml":
          '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Refer to Error! Bookmark not defined. for details.</w:t></w:r></w:p><w:p><w:r><w:t>| Column A | Column B |</w:t></w:r></w:p><w:p><w:r><w:t>| --- | --- |</w:t></w:r></w:p></w:body></w:document>',
      }),
    );
    const doc = parseDocumentFile(docxPath);
    const packs = await resolveActivePacks(doc);
    const findings = await runDeterministicPackChecks(doc, packs);
    const rules = findings.map((f) => f.ruleId);
    assert.ok(rules.includes("common/core/artifact-qa/docx-broken-field-ref"));
    assert.equal(
      rules.filter((r) => r === "common/core/artifact-qa/raw-markdown-leak").length,
      1,
      "DOCX raw Markdown table separator should emit exactly 1 raw-markdown-leak finding (no duplicate)",
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.2.0 cross-track HTML integration: WeChat sections, JSON HTML, exempt controls, exact lines, and readable placeholder-media reasons", async () => {
  const html = [
    "<!doctype html><html><body>",
    "<section>Draft note [TODO: confirm date]</section>",
    '<script type="application/json">{"html":"<section>Appendix [TODO: add metric]</section>"}</script>',
    "<button hidden disabled>Hidden Action</button>",
    '<a id="anchor-hook" href="#"></a>',
    "<button disabled>Submit Order</button>",
    '<span class="eyebrow">ARCHITECTURE</span><h2>Overview</h2>',
    '<span class="eyebrow">BENCHMARKS</span><h2>Results</h2>',
    '<span class="eyebrow">SECURITY</span><h2>Trust Model</h2>',
    '<h1 class="bg-gradient-to-r bg-clip-text text-transparent">Ship Faster</h1>',
    '<img src="https://via.placeholder.com/600x400" alt="hero" />',
    '<form onsubmit="event.preventDefault(); this.innerHTML=\'Thank you for subscribing!\'"><button type="submit">Join</button></form>',
    "</body></html>",
    "",
  ].join("\n");

  const doc = parseDocumentText(html, "landing.html", "html");
  const packs = await resolveActivePacks(doc);
  const findings = await runDeterministicPackChecks(doc, packs);

  const todos = findings.filter((f) => f.ruleId === "common/core/artifact-qa/unfilled-placeholder");
  assert.equal(todos.length, 2, "Should catch [TODO] in both <section> and JSON-embedded HTML");
  assert.equal(
    findings.filter((f) => f.ruleId === "common/core/artifact-qa/placeholder-dead-link").length,
    0,
    "Empty hydrated anchor with id should not trigger placeholder-dead-link",
  );

  const disabledBtns = findings.filter((f) => f.ruleId === "common/modality/web-ui/unexplained-disabled-button");
  assert.equal(disabledBtns.length, 1, "Hidden disabled button must be exempt while visible button is flagged");
  assert.equal(disabledBtns[0].line, 6);

  const media = findings.find((f) => f.ruleId === "common/modality/web-ui/placeholder-media-src");
  assert.ok(media);
  assert.equal(media.line, 11);
  assert.match(media.reason, /placeholder media service URL/i);
  assert.notEqual(media.reason, "placeholder-service");

  const fakeForm = findings.find((f) => f.ruleId === "common/modality/web-ui/fake-form-submit");
  assert.ok(fakeForm);
  assert.equal(fakeForm.line, 12);

  const grad = findings.find((f) => f.ruleId === "common/modality/web-ui/gradient-text-headline");
  assert.ok(grad);
  assert.equal(grad.line, 10);

  const eyebrow = findings.find((f) => f.ruleId === "common/modality/web-ui/eyebrow-kicker-spam");
  assert.ok(eyebrow);
  assert.equal(eyebrow.line, 7);
});
