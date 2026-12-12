import { definePackScripts } from "dislop/sdk";

export default definePackScripts({
  check(doc, ctx) {
    const deck = doc.artifacts?.deckSignals;
    if (deck?.slides) {
      for (const slide of deck.slides) {
        if (slide.autofitFontScale < 80) {
          ctx.reportDefect({
            ruleId: "slide-autofit-shrink",
            severity: "warning",
            targetId: slide.firstSegmentId,
            originalQuote: slide.title || `Slide ${slide.index}`,
            fixSafety: "manual",
            actionType: "prompt",
            reason: `Slide ${slide.index} shrinks body text to ${slide.autofitFontScale}% via normAutofit to force overflowing copy onto one slide.`,
            rewritePrompt: `Trim copy on Slide ${slide.index} or split across two slides so text renders at 100% scale.`,
          });
        }

        const words = slide.wordCount - (slide.tableWordCount || 0);
        const cjk = slide.cjkCount - (slide.tableCjkCount || 0);
        const isEnWall = words > 120;
        const isStrongCjkWall = cjk > 540;
        const isModerateCjkWall = !isEnWall && !isStrongCjkWall && cjk > 380;
        if (isEnWall || isStrongCjkWall || isModerateCjkWall) {
          ctx.reportSuggestion({
            ruleId: "slide-word-wall",
            priority: isEnWall || isStrongCjkWall ? "strong" : "moderate",
            fixSafety: "manual",
            actionType: "prompt",
            targetId: slide.firstSegmentId,
            originalQuote: slide.title || `Slide ${slide.index}`,
            reason: `Slide ${slide.index} has ${words} words (${cjk} CJK characters)${slide.tableWordCount ? " outside native tables" : ""}. Check whether the main point is easy to find.`,
            rewritePrompt: `Cut repeated explanations on slide ${slide.index}. Keep comparisons and their units together. Check the rendered slide at its intended size.`,
          });
        }

        if (slide.bulletCount > 6) {
          ctx.reportSuggestion({
            ruleId: "slide-bullet-overload",
            priority: "moderate",
            fixSafety: "manual",
            actionType: "prompt",
            targetId: slide.firstSegmentId,
            originalQuote: slide.title || `Slide ${slide.index}`,
            reason: `Slide ${slide.index} stacks ${slide.bulletCount} bullet items (> 6 recommended maximum).`,
            rewritePrompt: `Group or trim bullets on Slide ${slide.index} to at most 4-5 distinct points.`,
          });
        }
      }
    }

    const ooxml = doc.ooxmlSignals || doc.artifacts?.ooxmlSignals;
    if (ooxml) {
      for (const ph of ooxml.unreplacedPlaceholders || []) {
        if (!ph?.text) continue;
        const slideLabel = ph.slideIndex ? `Slide ${ph.slideIndex}` : ph.location || "slide";
        ctx.reportDefect({
          ruleId: "pptx-unreplaced-placeholder",
          severity: "error",
          targetId: null,
          ...(ph.slideIndex ? { line: ph.slideIndex } : {}),
          originalQuote: String(ph.text).slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Default slide placeholder ('${ph.text}') left unreplaced on ${slideLabel}.`,
          rewritePrompt: `Check the source for ${slideLabel}. Fill only verified details and ask about missing ones separately. Remove a frame only if it is unused.`,
        });
      }

      for (const ov of ooxml.shapeOverflows || []) {
        if (!ov) continue;
        const slideLabel = ov.slideIndex ? `Slide ${ov.slideIndex}` : "slide";
        ctx.reportDefect({
          ruleId: "pptx-shape-bounds-overflow",
          severity: "warning",
          targetId: null,
          ...(ov.slideIndex ? { line: ov.slideIndex } : {}),
          originalQuote: String(ov.text || slideLabel).slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason:
            ov.reason || `Text shape on ${slideLabel} extends outside the slide canvas bounds.`,
          rewritePrompt: `Adjust shape coordinates or size on ${slideLabel} so text remains inside the slide frame.`,
        });
      }
    }

    const media = doc.artifacts?.mediaSignals;
    if (media?.aiWorkflowResidue) {
      ctx.reportDefect({
        ruleId: "image-ai-workflow-residue",
        severity: "warning",
        originalQuote: doc.filePath,
        fixSafety: "manual",
        actionType: "prompt",
        reason: "Image contains unstripped ComfyUI / Automatic1111 generation prompt parameters in metadata.",
        rewritePrompt: "Strip embedded generation workflow chunks from the image before publishing.",
      });
    }
  },
});
