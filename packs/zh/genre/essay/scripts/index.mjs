import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_SEMICOLON_TRICOLON_RE =
  /^[^；;\n]{6,45}[；;]\s*[^；;\n]{6,45}[；;]\s*[^；;\n]{6,45}[。！？]?$/;

const ZH_FORCED_ELEVATION_RE =
  /^(?:(?:这或许就是|或许，这正是|也许这正是)[^。！？\n]{4,60}(?:真正的意义所在|最动人的地方|最珍贵的底色|留住的本心)|(?:综上所述|总而言之|归根结底)[，,]\s*唯有[^。！？\n]{2,36}[，,]\s*(?:方能|才能)(?:行稳致远|立于不败之地|赢得未来|破浪前行))[。！]?$/;

const ZH_ENGAGEMENT_BAIT_CLOSER_RE =
  /(?:欢迎在评论区(?:留言|聊聊|分享|讨论|说说你的看法)|(?:你|您)怎么看[？?]\s*欢迎(?:在评论区)?(?:留言|讨论|分享)|如果觉得(?:有用|有收获|写得不错)[，,]?\s*(?:别忘了|欢迎|请)?(?:点赞|在看|转发|收藏|一键三连))/;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      if (seg.blockKind === "heading" || seg.meta?.isCodeStyle) continue;
      const text = seg.text.trim();
      const masked = maskInlineCode(text);

      if (ZH_FORCED_ELEVATION_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "forced-philosophical-ending",
          priority: "strong",
          fixSafety: "review",
          actionType: "delete",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          suggestedReplacement: "",
          reason: "结尾强行抽象升华或套用“综上所述，唯有…方能行稳致远”口号，削弱现场感；停在最后一个具体动作或事实更自然。",
        });
        continue;
      }

      if (ZH_ENGAGEMENT_BAIT_CLOSER_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "engagement-bait-closer",
          priority: "moderate",
          fixSafety: "review",
          actionType: "delete",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          suggestedReplacement: "",
          reason: "文末套用公众号互动引导话术（如“欢迎在评论区留言”），与正文叙述脱节，删去更干净。",
        });
        continue;
      }

      if (ZH_SEMICOLON_TRICOLON_RE.test(masked)) {
        const rawParts = masked.split(/[；;]/).map((p) => p.trim());
        const parts = rawParts.map((p) => p.replace(/\s+/g, "").length);
        const minLen = Math.min(...parts);
        const maxLen = Math.max(...parts);
        const isOrderedTemplateTricolon =
          rawParts.length === 3 &&
          /^(?:首先|第一)[，,]?/.test(rawParts[0]) &&
          /^(?:其次|第二)[，,]?/.test(rawParts[1]) &&
          /^(?:最后|第三)[，,]?/.test(rawParts[2]);
        const withinLengthSymmetry = isOrderedTemplateTricolon
          ? minLen >= 6 && maxLen <= 28 && maxLen - minLen <= 8
          : minLen >= 6 && maxLen <= 24 && maxLen - minLen <= 4;
        if (withinLengthSymmetry) {
          ctx.reportSuggestion({
            ruleId: "semicolon-tricolon",
            priority: "hint",
            fixSafety: "manual",
            actionType: "prompt",
            targetId: seg.id,
            line: seg.line,
            originalQuote: seg.text,
            reason: "字数高度工整的三段分号排比句带有明显的模型生成腔。",
            rewritePrompt: "打破对称节奏，按自然叙述拆句或错落长短。",
          });
        }
      }

      const commas = masked.match(/，/g);
      const charCount = masked.replace(/\s+/g, "").length;
      if (commas && commas.length >= 6 && charCount >= 110) {
        ctx.reportSuggestion({
          ruleId: "comma-chain-runon",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason: `单句连续出现 ${commas.length} 个逗号且超过百字，主语与节奏容易失焦。`,
          rewritePrompt: "保留原有细节，按事件或主语拆成 2 到 3 个清晰短句。",
        });
      }
    }
  },
});
