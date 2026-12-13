import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_UNANCHORED_MULTIPLIER_RE =
  /(?:提升|提速|加速|增长|降低|减少)(?:了)?\s*(?:数倍|十倍|百倍|\d+(?:\.\d+)?\s*倍)|倍速跃升|数量级(?:提升|跃升)/;

const ZH_BASELINE_ANCHOR_RE =
  /(?:从\s*\d|由\s*\d|相比|对比|基准|压测|实测|耗时|延迟|吞吐|ms\b|qps\b|rps\b|p9[059])/i;

const ZH_UNSOURCED_ATTRIBUTION_RE =
  /(?:业内普遍认为|业界普遍认为|大量研究表明|诸多专家指出|众所周知)/;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      if (seg.blockKind === "heading" || seg.meta?.isCodeStyle) continue;
      const text = seg.text.trim();
      const masked = maskInlineCode(text);

      const multMatch = masked.match(ZH_UNANCHORED_MULTIPLIER_RE);
      if (multMatch && !ZH_BASELINE_ANCHOR_RE.test(masked)) {
        const quote = text.slice(multMatch.index, multMatch.index + multMatch[0].length);
        ctx.reportSuggestion({
          ruleId: "unanchored-multiplier",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: quote,
          reason: "技术文档中出现无前后基线或压测口径支撑的悬空倍数宣称。",
          rewritePrompt: "补充改造前后的实测指标与负载条件，或删去悬空倍数表述。",
        });
      }

      const attrMatch = masked.match(ZH_UNSOURCED_ATTRIBUTION_RE);
      if (attrMatch) {
        const quote = text.slice(attrMatch.index, attrMatch.index + attrMatch[0].length);
        ctx.reportSuggestion({
          ruleId: "unsourced-attribution",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: quote,
          reason: "空泛引用未具名的“业内共识”或“大量研究”，削弱技术说明可信度。",
          rewritePrompt: "直接写出具体依据、标准或压测报告，或删去空壳背书。",
        });
      }
    }
  },
});
