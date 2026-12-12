import { definePackScripts, maskInlineCode } from "dislop/sdk";

const EN_LEAKED_SLIDE_DIRECTIVE_RE =
  /^(?:\[(?:Slide\s+\d+|Visual|Image(?:\s+suggestion)?|Chart|Diagram|Speaker\s+Notes?)\s*:[^\]]*\]|Speaker Notes:\s+)/i;

const EN_SPEAKER_NOTE_LEAK_RE =
  /^(?:Here are the speaker notes\s*:|Slide\s+\d+\s+script\s*:|\[(?:Pause(?:\s+for\s+[^\]]+)?|Transition(?:\s+to\s+[^\]]+)?|Cue\s*:[^\]]*)\])/i;

const EN_BUZZWORD_SLIDE_HEADLINE_RE =
  /^(?:Unlocking Synergies|Charting the Path Forward|Navigating the (?:Evolving )?Landscape|A Holistic (?:Overview|Ecosystem)|Key Pillars of (?:Success|Excellence)|Driving Impactful Transformation)$/i;

const EN_CLOSING_SLOGAN_RE =
  /^(?:Together,\s*Let's Shape the Future|Let's Build Tomorrow,?\s*Today|The Future Starts Now)[.!]?$/i;

const EN_SLIDE_REGRESSION_RE =
  /\b(?:synergies|game-changer|paradigm shift|holistic ecosystem|unlocking)\b/i;

export default definePackScripts({
  check(doc, ctx) {
    for (const seg of doc.segments) {
      const text = seg.text.trim();
      const masked = maskInlineCode(text);
      const isSpeakerNote = seg.meta?.isSpeakerNote === true;

      if (
        EN_LEAKED_SLIDE_DIRECTIVE_RE.test(masked) ||
        (isSpeakerNote && EN_SPEAKER_NOTE_LEAK_RE.test(masked))
      ) {
        ctx.reportDefect({
          ruleId: "leaked-slide-directive",
          severity: isSpeakerNote ? "warning" : "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "manual",
          actionType: "prompt",
          reason: isSpeakerNote
            ? "AI stage direction or script wrapper leaked into slide speaker notes."
            : "AI slide-generator stage direction or speaker-note prefix leaked onto visible slide canvas.",
          rewritePrompt: isSpeakerNote
            ? "Remove AI script wrappers and stage cues from the speaker notes."
            : "Move speaker notes into the presentation notes pane and replace '[Visual: ...]' directives with the actual figure.",
        });
        continue;
      }

      if (isSpeakerNote) continue;

      if (EN_BUZZWORD_SLIDE_HEADLINE_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "buzzword-slide-headline",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason:
            "Formulaic executive-deck buzzword title carries zero takeaway information.",
          rewritePrompt:
            "Use a conclusion supported by this slide. Keep the period, figures and units. If the evidence is inconclusive, name the topic and list the open question separately.",
        });
      }

      if (EN_CLOSING_SLOGAN_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "closing-slide-slogan",
          priority: "hint",
          fixSafety: "safe",
          actionType: "delete",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          suggestedReplacement: "",
          reason:
            "Stock AI closing-slide slogan; safe to delete in favor of concrete next steps or Q&A contact details.",
        });
      }
    }
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && EN_SLIDE_REGRESSION_RE.test(candidateText)) {
      return {
        ok: false,
        reason:
          "Slide edit introduced executive buzzword filler ('synergies' / 'paradigm shift' / 'unlocking').",
      };
    }
    return { ok: true };
  },
});
