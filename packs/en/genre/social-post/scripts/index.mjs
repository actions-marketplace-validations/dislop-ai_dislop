import { definePackScripts, maskInlineCode } from "dislop/sdk";

const NO_JUST_STACCATO_RE =
  /(?:^|\n|\.\s+)(?:No\s+[^.!?\n]{2,45}[.,]\s*(?:No\s+[^.!?\n]{2,45}[.,]\s*)?Just\s+[^.!?\n]{2,65}|No\s+more\s+[^.!?\n]{3,55}\.\s*No\s+more\s+[^.!?\n]{3,55}|Not\s+(?:a\s+|an\s+|the\s+)?[a-z][a-z0-9 -]{1,28}\.\s+(?:Just|It's|It is)\s+[^.!?\n]{2,65})/i;

const TWO_SENTENCE_ANTITHESIS_RE =
  /(?:\b(?:doesn't|does not|didn't|did not|isn't|is not|wasn't|was not|aren't|are not)\s+just\s+[^.!?\n]{3,65}\.\s*(?:It|They|He|She|We|That|This)\b|\b(?:worst|hardest|best|craziest|scariest|weirdest|real)\s+(?:part|thing)\s+(?:isn't|is not|wasn't|was not)\s+[^.!?\n]{2,55}\.\s*It(?:'s| is| was)\s+)/i;

const LABEL_COLON_LINE_RE =
  /(?:^|\n|\.\s+)(?:Result|Results|The fix|The catch|The takeaway|Key takeaway|Verdict|The verdict|The reality|Plot twist|Spoiler alert|The lesson(?: for [a-z]+)?|The bottom line|Training data|Hard truth|The twist)\s*:\s*\S/i;

const BROCHURE_HOOK_OPENER_RE =
  /^(?:The #1 (?:reason|mistake|thing|way)|What if I told you|Stop [a-z]+ing [^.!?\n]{2,40}\.\s*Start )/i;

const BROCHURE_MICDROP_CLOSER_RE =
  /^(?:More [a-z]+ should [a-z]+ like this\.|Let that sink in\.|Read that again\.|Think about that\.|And that(?:'s| is) the (?:whole )?point\.|That(?:'s| is) the game\.|That changes everything\.|Welcome to the future\.|Everything else is noise\.|Act accordingly\.|Plan accordingly\.|Ignore [A-Za-z0-9 ]+ at your own peril\.|The future is (?:already )?here\.)$/i;

const STACCATO_PUNCH_PAIR_RE =
  /^[A-Z][a-z]+(?:-[a-z]+)?(?:\s+[a-z]+(?:-[a-z]+)?){1,2}\.\s+[A-Z][a-z]+(?:-[a-z]+)?(?:\s+[a-z]+(?:-[a-z]+)?){1,2}\.(?:\s+[A-Z][a-z]+(?:-[a-z]+)?(?:\s+[a-z]+(?:-[a-z]+)?){1,2}\.)?$/;

const ARROW_BULLET_LINE_RE = /^\s*[\u2192\u27A1]\s+\S/;

const SECOND_ORDER_SOCIAL_SLOP_RE =
  /(?:\bNo\s+[^.!?\n]{2,35}\.\s*Just\s+|\b(?:isn't|is not)\s+just\b[\s\S]{1,50}\bit(?:'s| is)\b)/i;

function maskQuotedSpans(text) {
  return maskInlineCode(text).replace(/"[^"\n]{1,60}"/g, (m) => " ".repeat(m.length));
}

export default definePackScripts({
  check(doc, ctx) {
    const segById = new Map((doc.segments || []).map((s) => [s.id, s]));
    const proseParas = [];

    for (const para of doc.paragraphs || []) {
      const segIds = para.segmentIds || [];
      const segs = segIds.map((id) => segById.get(id)).filter(Boolean);
      if (segs.length > 0 && segs.every((s) => s.meta?.isCodeStyle || s.blockKind === "heading")) {
        continue;
      }
      const rawText = String(para.text || "").trim();
      if (!rawText) continue;
      proseParas.push({ para, anchorSeg: segs[0] || null, text: rawText });
    }

    let arrowLines = [];
    let arrowAnchor = null;
    const flushArrows = () => {
      if (arrowLines.length >= 3 && arrowAnchor) {
        ctx.reportSuggestion({
          ruleId: "arrow-bullet-pitch",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: arrowAnchor.targetId,
          line: arrowAnchor.line,
          originalQuote: arrowLines.slice(0, 3).join("\n"),
          reason: `${arrowLines.length} consecutive arrow-bullet lines create a stock AI product-pitch post layout.`,
          rewritePrompt: "State the concrete details in direct prose or plain list items without arrow-bullet pitch formatting.",
        });
      }
      arrowLines = [];
      arrowAnchor = null;
    };

    for (let idx = 0; idx < proseParas.length; idx += 1) {
      const { para, anchorSeg, text } = proseParas[idx];
      const targetId = anchorSeg?.id || null;
      const line = anchorSeg?.line || para.line || 1;
      const masked = maskQuotedSpans(text);

      // Track consecutive arrow-bullet lines within or across adjacent paragraphs
      const lines = text.split("\n");
      for (const rawLine of lines) {
        if (ARROW_BULLET_LINE_RE.test(rawLine)) {
          if (!arrowAnchor) arrowAnchor = { targetId, line };
          arrowLines.push(rawLine.trim());
        } else if (rawLine.trim() !== "") {
          flushArrows();
        }
      }

      if (idx === 0) {
        const hookMatch = masked.match(BROCHURE_HOOK_OPENER_RE);
        if (hookMatch) {
          ctx.reportSuggestion({
            ruleId: "brochure-hook-closer",
            priority: "strong",
            fixSafety: "manual",
            actionType: "prompt",
            targetId,
            line,
            originalQuote: text.slice(hookMatch.index, Math.min(text.length, hookMatch.index + 100)).trim(),
            reason: "Growth-bro copywriter hook opener reads like templated social media bait.",
            rewritePrompt: "Open directly with the concrete observation, build detail, or measured result.",
          });
        }
      }

      if (idx === proseParas.length - 1 && proseParas.length >= 2) {
        if (BROCHURE_MICDROP_CLOSER_RE.test(masked)) {
          ctx.reportSuggestion({
            ruleId: "brochure-hook-closer",
            priority: "strong",
            fixSafety: "review",
            actionType: "delete",
            targetId,
            line,
            originalQuote: text,
            suggestedReplacement: "",
            reason: "Stock social-post mic-drop closer adds theatrical posture without new facts.",
          });
        }
      }

      const noJustMatch = masked.match(NO_JUST_STACCATO_RE);
      if (noJustMatch) {
        const rawMatch = text.slice(noJustMatch.index, noJustMatch.index + noJustMatch[0].length).replace(/^\.\s+/, "").trim();
        ctx.reportSuggestion({
          ruleId: "no-just-staccato",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId,
          line,
          originalQuote: rawMatch,
          reason: "Formulaic 'No X. Just Y.' / 'No more X. No more Y.' staccato negation cadence is a frequent short-form LLM tell.",
          rewritePrompt: "State what changed or what remains directly without theatrical 'No X. Just Y.' framing.",
        });
      }

      const twoSentMatch = masked.match(TWO_SENTENCE_ANTITHESIS_RE);
      if (twoSentMatch) {
        const rawMatch = text.slice(twoSentMatch.index, twoSentMatch.index + twoSentMatch[0].length).trim();
        ctx.reportSuggestion({
          ruleId: "two-sentence-antithesis",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId,
          line,
          originalQuote: rawMatch,
          reason: "Two-sentence 'doesn't just X. It Y.' or 'worst part isn't X. It's Y.' antithesis pivot mimics AI copywriting cadence.",
          rewritePrompt: "Merge into one direct claim stating the actual behavior or outcome.",
        });
      }

      const labelMatch = masked.match(LABEL_COLON_LINE_RE);
      if (labelMatch) {
        const rawMatch = text.slice(labelMatch.index, labelMatch.index + labelMatch[0].length).replace(/^\.\s+/, "").trim();
        ctx.reportSuggestion({
          ruleId: "label-colon-line",
          priority: "strong",
          fixSafety: "manual",
          actionType: "prompt",
          targetId,
          line,
          originalQuote: rawMatch,
          reason: "Inline label-colon crutch ('Result:', 'Training data:', 'The catch:', 'Verdict:') reads like structured assistant prose pasted into a social post.",
          rewritePrompt: "Drop the label prefix and integrate the fact directly into a normal sentence.",
        });
      }

      for (const rawLine of lines) {
        const trimmedLine = rawLine.trim();
        if (!trimmedLine) continue;
        const maskedLine = maskQuotedSpans(trimmedLine);
        if (
          STACCATO_PUNCH_PAIR_RE.test(maskedLine) &&
          !NO_JUST_STACCATO_RE.test(maskedLine)
        ) {
          ctx.reportSuggestion({
            ruleId: "staccato-punch-pair",
            priority: "moderate",
            fixSafety: "manual",
            actionType: "prompt",
            targetId,
            line,
            originalQuote: trimmedLine,
            reason: "Standalone pair of choppy 2-to-3-word sentences creates a stock AI slogan cadence.",
            rewritePrompt: "Expand or combine the clipped pair into one concrete statement.",
          });
          break;
        }
      }
    }

    flushArrows();
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && SECOND_ORDER_SOCIAL_SLOP_RE.test(candidateText)) {
      return {
        ok: false,
        reason: "Replacement introduced a second-order social-post contrast shell ('No X. Just Y.' / 'not just X, it's Y').",
      };
    }
    return { ok: true };
  },
});
