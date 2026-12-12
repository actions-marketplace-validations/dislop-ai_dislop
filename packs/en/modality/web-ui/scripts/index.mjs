import { definePackScripts, maskInlineCode } from "dislop/sdk";

const EN_PLACEHOLDER_UI_COPY =
  /^(?:Card Title|Feature (?:One|Two|Three|Title)|Short description goes here\.?|Your tagline here\.?|Button Text|Enter your text here\.?)$/i;

const EN_PROMPT_ECHO_HERO_RE =
  /\b(?:AI-Powered|Next-Gen(?:eration)? AI)\b|(?:^(?:Supercharge|Unleash|Revolutionize) Your (?:Workflow|Productivity|Business)\b)/i;

const LEADING_EMOJI_RE = /^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?\s+[A-Z]/u;

const EN_FAKE_TESTIMONIAL_RE =
  /\bcompletely transformed how our team (?:works|operates|collaborates)\b/i;

const EN_UI_SLOGAN_REGRESSION_RE =
  /\b(?:supercharge|unleash|next-gen|game-changer|revolutionize|seamless(?:ly)?)\b/i;

export default definePackScripts({
  check(doc, ctx) {
    const emojiPrefixedSegs = [];

    for (const seg of doc.segments) {
      const text = seg.text.trim();
      const masked = maskInlineCode(text);
      const isStatusGlyph = /^[\u2705\u2713-\u2718\u274C\u274E\u26A0\u2610-\u2612\u{1F7E0}-\u{1F7EB}\u{1F534}\u{1F535}]/u.test(text);

      if (EN_PLACEHOLDER_UI_COPY.test(masked)) {
        ctx.reportDefect({
          ruleId: "placeholder-ui-copy",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "manual",
          actionType: "prompt",
          reason: "Unreplaced English UI scaffold label left inside rendered markup.",
          rewritePrompt: "Name the action the control actually performs. If its purpose is unclear, keep the control and ask the product owner separately.",
        });
        continue;
      }

      if (EN_PROMPT_ECHO_HERO_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "prompt-echo-copy",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason:
            "Stock 'AI-Powered / Supercharge Your Workflow' copy echoes the generation prompt instead of stating what the product actually does.",
          rewritePrompt:
            "Describe what the user can do and what happens next. Check the actual flow and state any conditions. Claim a time saving only if it was measured.",
        });
      }

      if (EN_FAKE_TESTIMONIAL_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "synthetic-testimonial-cliche",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason: "Generic AI-generated testimonial phrasing signals synthetic social proof.",
          rewritePrompt:
            "Check the original quote and permission to attribute it. If either is missing, ask the author and hold the quote back from publication.",
        });
      }

      if (
        seg.blockKind !== "table-cell" &&
        !seg.inTableCell &&
        !isStatusGlyph &&
        LEADING_EMOJI_RE.test(text) &&
        text.length <= 60
      ) {
        emojiPrefixedSegs.push(seg);
      }
    }

    if (emojiPrefixedSegs.length >= 3) {
      const first = emojiPrefixedSegs[0];
      ctx.reportSuggestion({
        ruleId: "emoji-feature-grid",
        priority: "hint",
        fixSafety: "manual",
        actionType: "prompt",
        targetId: first.id,
        line: first.line,
        originalQuote: first.text,
        reason: `${emojiPrefixedSegs.length} labels start with emoji. Check whether the symbols compete with the text.`,
        rewritePrompt:
          "Keep symbols that identify a state or help readers scan. Try removing one decorative prefix and compare the headings.",
      });
    }
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && EN_UI_SLOGAN_REGRESSION_RE.test(candidateText)) {
      return {
        ok: false,
        reason:
          "UI copy replacement introduced generic AI marketing hype ('supercharge' / 'unleash' / 'next-gen' / 'seamless').",
      };
    }
    return { ok: true };
  },
});
