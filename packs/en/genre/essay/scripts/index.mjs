import { definePackScripts, maskInlineCode } from "dislop/sdk";

const SEMICOLON_TRICOLON_RE = /^[^;\n]{8,90};\s*[^;\n]{8,90};\s*[^;\n]{8,90}[.!?]$/;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      if (seg.blockKind === "heading") continue;
      const text = seg.text.trim();
      const masked = maskInlineCode(text);

      const emDashMatches = masked.match(/\u2014|--/g);
      if (emDashMatches && emDashMatches.length >= 3) {
        ctx.reportSuggestion({
          ruleId: "excessive-em-dash",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason: `Sentence stacks ${emDashMatches.length} em-dashes, creating a breathless AI parenthetical cadence.`,
          rewritePrompt:
            "Replace stacked em-dashes with commas, periods, or a cleaner sentence split while keeping the exact details.",
        });
      }

      if (SEMICOLON_TRICOLON_RE.test(masked)) {
        const parts = masked.split(";").map((p) => p.trim().split(/\s+/).length);
        const minW = Math.min(...parts);
        const maxW = Math.max(...parts);
        if (minW >= 3 && maxW <= 12 && maxW - minW <= 3) {
          ctx.reportSuggestion({
            ruleId: "semicolon-tricolon",
            priority: "hint",
            fixSafety: "manual",
            actionType: "prompt",
            targetId: seg.id,
            line: seg.line,
            originalQuote: seg.text,
            reason:
              "Three near-identical semicolon-joined clauses create a mechanical AI tricolon cadence.",
            rewritePrompt:
              "Vary clause lengths or split into direct sentences without changing the observed facts.",
          });
        }
      }
    }
  },
});
