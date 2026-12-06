import { definePackScripts, maskInlineCode } from "dislop/sdk";

const EN_PLACEHOLDER_PATTERNS = [
  /(?<![A-Za-z])(?:lorem ipsum|dolor sit amet)(?![A-Za-z])/i,
  /\[(?:insert|add|your|placeholder|enter|fill in)\s+[^\][\n]{1,60}\](?!\s*\()/i,
  /\[(?:Company Name|Recipient Name|Client Name|Author Name|Project Name|Date|Metric|Link)\](?!\s*\()/i,
  /(?:Click to add (?:title|subtitle|text|notes))/i,
];

const EN_CHATBOT_DELIVERY_TAIL =
  "(?:(?:Here(?:'s| is)\\s+(?:a|the|your|an)|Below is\\s+(?:a|the|your|an))\\s+(?:(?:revised|updated|polished|rewritten|concise|cleaned-up|clean|requested|formatted)\\s+(?:(?:Q[1-4]\\s+)?(?:[A-Za-z0-9_.-]+\\s+){0,3})?(?:draft|version|copy|text|post|summary|note|notes|memo|update|report|postmortem|outline|email|message|response|reply|rewrite|checklist|specimen|RFC)\\b(?:\\s+(?:of|for)\\s+(?:(?:the|your|a|an)\\s+)?(?:(?:Q[1-4]\\s+)?(?:[A-Za-z0-9_.-]+\\s+){0,5}[A-Za-z0-9_.-]+))?[.!?:]|(?:(?:Q[1-4]\\s+)?(?:engineering\\s+|launch\\s+|release\\s+)?(?:draft|rewrite|note|notes|update|summary|checklist|specimen)\\b)[.!?:]|(?:revised|updated|polished|rewritten|concise|cleaned-up|requested|formatted)\\b[^.!?:]*:)|Here it is[:.!]?|Let me\\s+(?:break (?:this|that|it) down|walk you through (?:this|that|it)|summarize (?:this|that|the key points)|outline (?:this|the steps)|draft (?:that|this) for you)\\b[^.!?:]*[.!?:]|I(?:'ve| have)\\s+(?:revised|rewritten|polished|drafted|generated|prepared|summarized|cleaned up)\\s+(?:the|your|this|a)\\s+(?:draft|version|copy|text|post|summary|report|postmortem|outline|email|message|response)\\b[^.!?:]*[.!?:])";

const EN_CHATBOT_WRAPPER_SENTENCES = [
  new RegExp(
    `^(?:(?:Certainly!|Sure!|Of course!|Absolutely!|Great question!|Happy to help!|Glad to help!)(?:\\s+${EN_CHATBOT_DELIVERY_TAIL})?|(?:Certainly|Sure|Of course|Absolutely|Great question|Happy to help|Glad to help)[,.:]\\s+${EN_CHATBOT_DELIVERY_TAIL})$`,
    "i",
  ),
  /^Here(?:'s| is) (?:a|the|your|an) (?:(?:revised|updated|draft|polished|rewritten|concise|cleaned-up|clean)\s+(?:(?:Q[1-4]\s+)?(?:[A-Za-z0-9_.-]+\s+){0,3})?(?:draft|version|copy|text|summary|postmortem|rewrite|response|note|notes|memo|update|report|email|outline|checklist)\b[^.!?:]*[:.]|(?:revised|updated|draft|polished|rewritten|concise|cleaned-up)\b[^.!?:]*:)$/i,
  /^As an AI (?:language model|assistant)\b[\s\S]*$|^As an AI,\s*I\s+(?:cannot|can't|do not|don't|am unable|have no|lack)\b[\s\S]*$/i,
  /^(?:I hope this helps!?|Hope this helps!?|(?:Please )?let me know if you(?:'d| would) like (?:any )?(?:further |more |additional )?(?:changes|adjustments|edits|modifications|revisions)(?:\s+to\s+(?:this|it|the\s+draft))?[.!?]?|(?:Please )?let me know if you need (?:any(?:thing)? else|any further (?:assistance|help|changes|edits))[.!?]?)$/i,
  /^Feel free to (?:ask|reach out) if you need (?:any(?:thing)? else|further assistance)[.!?]?$/i,
  /^Would you like me to (?:expand on|refine|adjust|tailor) (?:the tone|the style|any section|this draft|this|the draft|this response|this further|any of these|the length|the format)\b[^?\n]*\?$/i,
];

const EN_PLAIN_INFORMAL_LMK_RE =
  /^(?:please\s+)?(?:let me know|lmk)(?:\s+(?:what you think|if\s+(?:that|this|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today)\b[^!]*|when\s+[^!]*))?[.!?]?$/i;

const EN_REFUSAL_OR_CUTOFF_RE =
  /\b(?:As of my (?:last )?knowledge cutoff|I cannot fulfill this request|I'm sorry, but as an AI)\b/i;

const EN_CHATBOT_PREFIX_RE =
  /^(?:(?:Certainly|Sure|Of course|Absolutely|Great question|Happy to help|Glad to help)[!,.:]\s+)?(?:Here(?:'s| is)|Below is)\s+(?:a|the|your|an)\s+(?:(?:revised|updated|polished|rewritten|concise|cleaned-up|clean|requested|formatted)\s+)?(?:(?:Q[1-4]\s+)?(?:[A-Za-z0-9_.-]+\s+){0,3})?(?:draft|version|copy|text|post|summary|note|notes|memo|update|report|postmortem|outline|email|message|response|reply|rewrite|checklist|specimen|RFC)(?:\s+(?:draft|note|memo|summary|update|report))?\s*[:.]\s+(?=\S)/i;

const EN_WRAPPER_REGRESSION_RE =
  /^(?:(?:Certainly|Sure|Absolutely|Great question)[!,]\s+(?:here(?:'s| is)|below is|let me)|Certainly!|Sure!|Here(?:'s| is) (?:the|your|a) (?:revised|updated|polished|Q[1-4]|release|draft|clean)|I hope this helps)/i;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      const text = seg.text.trim();
      const proseOnly = maskInlineCode(text);

      for (const re of EN_PLACEHOLDER_PATTERNS) {
        const m = proseOnly.match(re);
        if (m) {
          const hitQuote = text.slice(m.index, m.index + m[0].length);
          ctx.reportDefect({
            ruleId: "unfilled-placeholder",
            severity: "error",
            targetId: seg.id,
            line: seg.line,
            originalQuote: hitQuote,
            fixSafety: "manual",
            actionType: "prompt",
            reason: "Unfilled English template placeholder or dummy Latin copy left in deliverable.",
            rewritePrompt: `Supply the real copy in place of '${hitQuote}', or delete the unfinished sentence.`,
          });
          break;
        }
      }

      if (
        !EN_PLAIN_INFORMAL_LMK_RE.test(proseOnly) &&
        EN_CHATBOT_WRAPPER_SENTENCES.some((re) => re.test(proseOnly))
      ) {
        ctx.reportDefect({
          ruleId: "chatbot-artifact",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "safe",
          actionType: "delete",
          suggestedReplacement: "",
          reason: "Conversational English assistant wrapper left in the deliverable; safe to delete.",
        });
        continue;
      }

      const prefixMatch = !EN_PLAIN_INFORMAL_LMK_RE.test(proseOnly) ? proseOnly.match(EN_CHATBOT_PREFIX_RE) : null;
      if (prefixMatch) {
        const prefixQuote = text.slice(0, prefixMatch[0].length);
        const hasProtectedFact = /\d|°[CF]|%|https?:\/\//i.test(prefixQuote);
        ctx.reportDefect({
          ruleId: "chatbot-artifact",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: prefixQuote,
          fixSafety: hasProtectedFact ? "manual" : "safe",
          actionType: hasProtectedFact ? "prompt" : "delete",
          ...(hasProtectedFact
            ? {
                rewritePrompt: `Remove the assistant wrapper prefix while preserving any concrete title or identifier in '${prefixQuote.trim()}'.`,
              }
            : { suggestedReplacement: "" }),
          reason: hasProtectedFact
            ? "Leading conversational assistant wrapper contains a concrete number/identifier; review before deleting."
            : "Leading conversational assistant wrapper left before real copy; safe to delete prefix.",
        });
      }

      if (EN_REFUSAL_OR_CUTOFF_RE.test(proseOnly)) {
        ctx.reportDefect({
          ruleId: "chatbot-cutoff-leak",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "manual",
          actionType: "prompt",
          reason: "AI refusal or knowledge-cutoff disclaimer pasted into document.",
          rewritePrompt: "Remove the pasted AI disclaimer and supply verified current information.",
        });
      }
    }
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && EN_WRAPPER_REGRESSION_RE.test(candidateText.trim())) {
      return {
        ok: false,
        reason: "Replacement still contains conversational assistant wrapper phrasing.",
      };
    }
    return { ok: true };
  },
});
