import { definePackScripts, maskInlineCode } from "dislop/sdk";

const SEMICOLON_TRICOLON_RE = /^[^;\n]{8,90};\s*[^;\n]{8,90};\s*[^;\n]{8,90}[.!?]$/;

const CLOSING_VERDICT_RESTATEMENT_RE =
  /^(?:Overall|Ultimately|In summary|Taken together),\s+(?:the (?:story|lesson|takeaway|picture|evidence|shift)|this (?:shows|demonstrates|highlights|proves|illustrates|reveals|means)|it (?:is|becomes) clear that|what matters most is)\b[\s\S]*[.!]$/i;

export default definePackScripts({
  check(doc, ctx) {
    const proseSegments = (doc.segments || []).filter(
      (s) => s.blockKind !== "heading" && !s.meta?.isCodeStyle,
    );
    const lastParagraphId =
      proseSegments.length >= 2 ? proseSegments[proseSegments.length - 1].paragraphId : null;

    for (const seg of doc.segments) {
      if (seg.blockKind === "heading" || seg.meta?.isCodeStyle) continue;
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

      if (
        lastParagraphId &&
        seg.paragraphId === lastParagraphId &&
        CLOSING_VERDICT_RESTATEMENT_RE.test(masked)
      ) {
        ctx.reportSuggestion({
          ruleId: "closing-verdict-restatement",
          priority: "moderate",
          fixSafety: "review",
          actionType: "delete",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          suggestedReplacement: "",
          reason:
            "Final-paragraph verdict restatement ('Overall,...' / 'Ultimately,...') summarizes the thesis instead of ending on concrete evidence or scene.",
        });
      }
    }
  },
});
