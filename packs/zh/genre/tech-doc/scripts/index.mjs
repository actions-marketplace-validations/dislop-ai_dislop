import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_UNANCHORED_MULTIPLIER_RE =
  /(?:提升|提速|加速|增长|降低|减少)(?:了)?\s*(?:数倍|十倍|百倍|\d+(?:\.\d+)?\s*倍)|倍速跃升|数量级(?:提升|跃升)/;

const ZH_BASELINE_ANCHOR_RE =
  /(?:从\s*\d|由\s*\d|相比|对比|基准|压测|实测|耗时|延迟|吞吐|ms\b|qps\b|rps\b|p9[059])/i;

const ZH_ABSOLUTE_CLAIM_RE =
  /(?:绝对安全|永不宕机|零故障保证|100%\s*(?:无故障|可靠|安全|零失误)|万无一失|彻底杜绝一切)/;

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

      const absMatch = masked.match(ZH_ABSOLUTE_CLAIM_RE);
      if (absMatch) {
        const quote = text.slice(absMatch.index, absMatch.index + absMatch[0].length);
        ctx.reportSuggestion({
          ruleId: "unsubstantiated-absolute",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: quote,
          reason: "技术文档中出现缺乏边界条件的绝对化可靠性或安全承诺。",
          rewritePrompt: "改写为具体的 SLA 目标、容错边界或测试覆盖范围。",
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
