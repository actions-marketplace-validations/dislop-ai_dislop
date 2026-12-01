import { definePackScripts, maskInlineCode } from "dislop/sdk";

const UNANCHORED_MULTIPLIER_RE =
  /\b(?:\d+(?:\.\d+)?x|10x|order[- ]of[- ]magnitude)\s+(?:faster|slower|higher|lower|more\s+efficient|speed(?:\s+gain|up)?|throughput|improvement|reduction)\b/i;

const BASELINE_ANCHOR_RE =
  /\b(?:from\s+\d|vs\.?|versus|compared\s+(?:to|with)|baseline|benchmark|measured|p9[059]|ms\b|s\b|req\/s|qps|mb\/s|gb\/s)\b/i;

const ABSOLUTE_CLAIM_RE =
  /\b(?:always\s+guaranteed|100%\s+(?:bug[- ]free|uptime|guaranteed|secure|reliable)|never\s+fails|zero\s+downtime\s+guaranteed|completely\s+(?:fail[- ]safe|unbreakable|immune))\b/i;

const UNSOURCED_ATTRIBUTION_RE =
  /\b(?:studies\s+show|research\s+shows|experts\s+agree|industry\s+leaders\s+agree|it\s+is\s+widely\s+known\s+that|many\s+engineers\s+agree)\b/i;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      if (seg.blockKind === "heading" || seg.meta?.isCodeStyle) continue;
      const text = seg.text.trim();
      const masked = maskInlineCode(text);

      const multMatch = masked.match(UNANCHORED_MULTIPLIER_RE);
      if (multMatch && !BASELINE_ANCHOR_RE.test(masked)) {
        const quote = text.slice(multMatch.index, multMatch.index + multMatch[0].length);
        ctx.reportSuggestion({
          ruleId: "unanchored-multiplier",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: quote,
          reason:
            "Bare performance multiplier without a named baseline, workload, or before/after measurement.",
          rewritePrompt:
            "Cite the measured before/after baseline and workload for this claim, or remove the multiplier.",
        });
      }

      const absMatch = masked.match(ABSOLUTE_CLAIM_RE);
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
          reason:
            "Unqualified absolute reliability or security claim reads as marketing filler in technical docs.",
          rewritePrompt:
            "State the concrete failure boundary, SLA target, or test coverage instead of an absolute guarantee.",
        });
      }

      const attrMatch = masked.match(UNSOURCED_ATTRIBUTION_RE);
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
          reason:
            "Vague appeals to unnamed studies or consensus weaken engineering credibility.",
          rewritePrompt:
            "Cite the specific benchmark, RFC, or incident report, or state the technical rationale directly.",
        });
      }
    }
  },
});
