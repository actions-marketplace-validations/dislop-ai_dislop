import { definePackScripts } from "dislop/sdk";

function resolveSignalLine(signal) {
  return typeof signal?.line === "number" && signal.line > 0 ? { line: signal.line } : {};
}

export default definePackScripts({
  check(doc, ctx) {
    const ui = doc.uiSignals || doc.artifacts?.uiSignals;
    if (!ui) return;

    if (ui.missingSvgViewBox) {
      const svgLine =
        typeof ui.missingSvgViewBox === "object" && ui.missingSvgViewBox?.line
          ? ui.missingSvgViewBox.line
          : ui.missingSvgViewBoxLine || ui.svgLine || 1;
      ctx.reportDefect({
        ruleId: "svg-missing-viewbox",
        severity: "warning",
        line: svgLine,
        originalQuote: "<svg>",
        fixSafety: "manual",
        actionType: "prompt",
        reason: "SVG root element omits a 'viewBox' attribute, breaking responsive scaling.",
        rewritePrompt: "Add an explicit viewBox=\"0 0 <width> <height>\" on the root <svg> element.",
      });
    }

    const disabledButtons = Array.isArray(ui.disabledButtons)
      ? ui.disabledButtons
      : ui.disabledButtonsWithoutTitle || [];
    for (const btn of disabledButtons) {
      if (!btn) continue;
      if (btn.isHidden || btn.allowDisabled || btn.hasAriaDisabledWithTitle) continue;
      const rawBtn = String(btn.text || "");
      if (
        /\bhidden(?:\s*=\s*["'](?:hidden|true|)["'])?(?=[\s>])/i.test(rawBtn) ||
        /\btype\s*=\s*["']hidden["']/i.test(rawBtn) ||
        /\bdata-allow-disabled\b/i.test(rawBtn) ||
        (/\baria-disabled\s*=\s*["']true["']/i.test(rawBtn) &&
          /\b(?:title|aria-label|aria-describedby)\s*=/i.test(rawBtn))
      ) {
        continue;
      }
      ctx.reportDefect({
        ruleId: "unexplained-disabled-button",
        severity: "warning",
        ...resolveSignalLine(btn),
        originalQuote: rawBtn.slice(0, 100),
        fixSafety: "manual",
        actionType: "prompt",
        reason: "Disabled <button> has no title or aria-label explaining why it is inactive.",
        rewritePrompt: "Wire the button handler, remove the dead control, or add an explanatory title/aria-label.",
      });
    }

    for (const form of ui.fakeFormSubmits || []) {
      if (!form) continue;
      ctx.reportDefect({
        ruleId: "fake-form-submit",
        severity: "warning",
        ...resolveSignalLine(form),
        originalQuote: String(form.text || "<form>").slice(0, 100),
        fixSafety: "manual",
        actionType: "prompt",
        reason:
          form.reason ||
          "Form intercepts submit and renders static success copy without an action URL or network/server submission.",
        rewritePrompt:
          "Wire a real form action or backend submission handler, or label the control clearly as a non-submitting preview.",
      });
    }

    for (const media of ui.placeholderMedia || []) {
      if (!media) continue;
      const srcStr = String(media.src || "");
      let mediaReason;
      if (media.reason === "empty-src") {
        mediaReason = "Image has an empty src attribute.";
      } else if (media.reason === "placeholder-service") {
        mediaReason = `Image uses a placeholder media service URL ('${srcStr}').`;
      } else if (media.reason === "blank-svg-data-uri") {
        mediaReason = "Image uses a blank or placeholder SVG data URI.";
      } else if (media.reason === "duplicate-stock-photo") {
        mediaReason = `Stock photo URL ('${srcStr}') is repeated ${media.count || "3+"} times across the page.`;
      } else {
        mediaReason =
          media.reason ||
          `Image uses a placeholder or empty media source ('${srcStr}').`;
      }
      ctx.reportDefect({
        ruleId: "placeholder-media-src",
        severity: "error",
        ...resolveSignalLine(media),
        originalQuote: String(media.text || media.src || "<img>").slice(0, 100),
        fixSafety: "manual",
        actionType: "prompt",
        reason: mediaReason,
        rewritePrompt:
          "Replace placeholder image URLs or empty src attributes with real bundled or hosted assets.",
      });
    }

    if ((ui.purplePinkGradients || []).length > 0) {
      const first = ui.purplePinkGradients[0];
      ctx.reportSuggestion({
        ruleId: "neon-ai-gradient",
        priority: "moderate",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "").slice(0, 100),
        reason: "Stock purple-to-pink gradient strongly signals default AI-generated landing page chrome.",
        rewritePrompt:
          "Verify whether this purple-pink/cyan gradient belongs to the project's design system; if decorative boilerplate, align it with existing brand tokens or disable this rule in .dislop.json.",
      });
    }

    if ((ui.gradientHeadlines || []).length > 0) {
      const first = ui.gradientHeadlines[0];
      ctx.reportSuggestion({
        ruleId: "gradient-text-headline",
        priority: "moderate",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "bg-clip-text text-transparent").slice(0, 100),
        reason: "Gradient-clipped transparent headline text is a recognizable stock AI landing-page trope.",
        rewritePrompt:
          "Confirm whether gradient headline typography belongs to the brand system; otherwise switch to solid high-contrast heading text.",
      });
    }

    if ((ui.glowBlobs || []).length > 0) {
      const first = ui.glowBlobs[0];
      ctx.reportSuggestion({
        ruleId: "glow-blob-backdrop",
        priority: "hint",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "").slice(0, 100),
        reason: "Blurred floating glow-orb backdrop is a recognizable stock AI UI trope.",
        rewritePrompt:
          "Verify whether this blurred backdrop orb belongs to the brand system; remove decorative boilerplate or disable this rule in .dislop.json.",
      });
    }

    if ((ui.pillBadges || []).length >= 4) {
      const first = ui.pillBadges[0];
      ctx.reportSuggestion({
        ruleId: "pill-badge-soup",
        priority: "moderate",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "").slice(0, 100),
        reason: `Dense cluster of ${ui.pillBadges.length} rounded-full pill badges creates visual clutter.`,
        rewritePrompt:
          "Confirm whether each rounded-full badge carries distinct semantic state; simplify decorative tags into plain typography or disable this rule for status-heavy directories in .dislop.json.",
      });
    }

    if ((ui.eyebrowKickers || []).length >= 3) {
      const first = ui.eyebrowKickers[0];
      ctx.reportSuggestion({
        ruleId: "eyebrow-kicker-spam",
        priority: "hint",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "uppercase tracking-wider").slice(0, 100),
        reason: `Page repeats ${ui.eyebrowKickers.length} uppercase tracked eyebrow kickers above section headings, creating stock AI landing-page chrome.`,
        rewritePrompt:
          "Drop decorative eyebrow kickers where the heading already states the section topic; keep only meaningful metadata or numbering.",
      });
    }

    if ((ui.backdropBlurCount || 0) >= 3) {
      const blurLine =
        typeof ui.backdropBlurLine === "number" && ui.backdropBlurLine > 0
          ? { line: ui.backdropBlurLine }
          : resolveSignalLine(ui.backdropBlurs?.[0]);
      ctx.reportSuggestion({
        ruleId: "glassmorphism-overuse",
        priority: "hint",
        ...blurLine,
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: `backdrop-blur (${ui.backdropBlurCount} regions)`,
        reason: `Page stacks ${ui.backdropBlurCount} frosted-glass backdrop-blur panels, a common AI UI template default.`,
        rewritePrompt:
          "Confirm whether stacked backdrop-blur panels match the project's design system; reserve blur for intentional surfaces or overlays, or disable this rule in .dislop.json.",
      });
    }
  },
});
