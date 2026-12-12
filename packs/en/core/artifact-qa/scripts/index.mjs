import { definePackScripts, maskInlineCode } from "dislop/sdk";

const EN_PLACEHOLDER_PATTERNS = [
  /(?<![A-Za-z])(?:lorem ipsum|dolor sit amet)(?![A-Za-z])/gi,
  /\[(?:insert|add|your|placeholder|enter|fill in)\s+[^\][\n]{1,60}\](?!\s*\()/gi,
  /\[(?:Company Name|Recipient Name|Client Name|Author Name|Project Name|Date|Metric|Link)\](?!\s*\()/gi,
  /(?:Click to add (?:title|subtitle|text|notes))/gi,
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
  /^Would you like me to (?:expand on|refine|adjust|tailor) (?:the tone|the style|any section|this draft|this|the draft|this response|this further|any of these|the length|the format)\b[^?\n]*\?$/i,
];

// Only closed, context-free phrases are safe to remove in full. The broader
// patterns above find possible handoffs that may also carry a title or deadline.
const EN_GREETING_RE = /^(?:Certainly|Sure|Of course|Absolutely|Great question|Happy to help|Glad to help)[!,.:]\s+/i;
const EN_TITLED_UPDATE_RE = /^(?:Here(?:'s| is)|Below is) (?:the|your|a|an) (?:[a-z-]+ ){1,3}update[.!:]$/i;
const EN_GENERIC_DELIVERY_RE =
  /^(?:Here(?:'s| is)|Below is)\s+(?:a|the|your|an)\s+(?:(?:revised|updated|polished|rewritten|concise|cleaned-up|clean|requested|formatted)\s+)?(?:(?:engineering|launch|release|rollout)\s+)?(?:draft|version|copy|text|post|summary|note|notes|memo|update|report|postmortem|outline|email|message|response|reply|rewrite|checklist|specimen|RFC)[.!?:]$/i;
const EN_PLAIN_WRAPPERS = [
  /^(?:Certainly|Sure|Of course|Absolutely|Great question|Happy to help|Glad to help)!$/i,
  /^As an AI (?:language model|assistant), I (?:cannot|can't) access (?:live telemetry|live data|the internet)[.!]?$/i,
  /^Would you like me to (?:expand on|refine|adjust|tailor) (?:the tone|the style|any section|this draft|this|the draft|this response|this further|any of these|the length|the format)(?: of this draft)?\?$/i,
  /^(?:(?:I )?hope this helps[.!]?|(?:Please )?let me know if you(?:'d| would) like (?:any )?(?:further |more |additional )?(?:changes|adjustments|edits|modifications|revisions)(?:\s+to\s+(?:this|it|the\s+draft))?[.!?]?|(?:Please )?let me know if you need (?:any(?:thing)? else|any further (?:assistance|help|changes|edits))[.!?]?)$/i,
  /^Feel free to (?:ask|reach out) if you need (?:any(?:thing)? else|further assistance)[.!?]?$/i,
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
        for (const m of proseOnly.matchAll(re)) {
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
            rewritePrompt: "Fill this field only from a verified source. Keep deadlines, conditions and exceptions in the same sentence. If the value is unknown, list it separately and ask the author before publishing.",
          });
        }
      }

      if (EN_PLAIN_INFORMAL_LMK_RE.test(proseOnly)) continue;
      // Match whitespace on the original so a masked code span cannot become part of a deletion.
      const greeting = text.match(EN_GREETING_RE)?.[0] || "";
      const lead = text.match(EN_CHATBOT_PREFIX_RE)?.[0];
      // A label such as "Here is the renewal report:" can name the subject of a genuine email.
      const prefix = lead && (greeting || /\b(?:your|draft|revised|updated|polished|rewritten|cleaned-up|requested|formatted)\b/i.test(lead))
        ? lead : null;
      const plain = EN_PLAIN_WRAPPERS.some((re) => re.test(text));
      const delivery = (prefix || text).slice(greeting.length).trim();
      const titled = greeting && EN_TITLED_UPDATE_RE.test(delivery);
      if (prefix || plain || titled || EN_CHATBOT_WRAPPER_SENTENCES.some((re) => re.test(proseOnly))) {
        const generic = plain || EN_GENERIC_DELIVERY_RE.test(delivery) || /^Here it is[:.!]?$/i.test(delivery);
        // A qualified heading may carry the only mention of a release, owner or date.
        const removable = generic ? (prefix || seg.text) : (titled ? "" : greeting);
        ctx.reportDefect({
          ruleId: "chatbot-artifact",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: removable || prefix || seg.text,
          ...(removable ? {
            fixSafety: "safe",
            actionType: "delete",
            suggestedReplacement: "",
            reason: generic
              ? "Remove only the assistant's introduction or sign-off."
              : "Remove the greeting. Keep the subject and any deadline in the remaining text.",
          } : {
            fixSafety: "manual",
            actionType: "prompt",
            reason: "The assistant's reply may include information the reader needs.",
            rewritePrompt: "Remove only the aside to the writer. Name the subject in the opening fact or action. Keep names, deadlines, conditions and exceptions. List unknowns separately.",
          }),
        });
        continue;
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
          rewritePrompt: "Remove the model disclaimer. Keep confirmed facts. List any claims that still need a source separately.",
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
