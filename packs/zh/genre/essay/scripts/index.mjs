import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_SEMICOLON_TRICOLON_RE =
  /^[^；;\n]{6,45}[；;]\s*[^；;\n]{6,45}[；;]\s*[^；;\n]{6,45}[。！？]?$/;

const ZH_FORCED_ELEVATION_RE =
  /^(?:这或许就是|或许，这正是|也许这正是)[^。！？\n]{4,60}(?:真正的意义所在|最动人的地方|最珍贵的底色|留住的本心)[。！]?$/;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      if (seg.blockKind === "heading") continue;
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
          reason: "结尾强行抽象升华，削弱现场感；停在最后一个具体动作或原话更自然。",
        });
        continue;
      }

      if (ZH_SEMICOLON_TRICOLON_RE.test(masked)) {
        const parts = masked.split(/[；;]/).map((p) => p.replace(/\s+/g, "").length);
        const minLen = Math.min(...parts);
        const maxLen = Math.max(...parts);
        if (minLen >= 6 && maxLen <= 24 && maxLen - minLen <= 4) {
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
