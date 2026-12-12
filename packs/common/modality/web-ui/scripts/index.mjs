import { definePackScripts } from "dislop/sdk";

function resolveSignalLine(signal) {
  return typeof signal?.line === "number" && signal.line > 0 ? { line: signal.line } : {};
}

// Count siblings, not badges scattered across rows, filters or separate components.
function largestBadgeRun(badges, source) {
  let run = [];
  let longest = [];
  for (const badge of badges) {
    const px = badge.borderRadius?.match(/^(\d+)px$/i);
    const otherRadius = badge.borderRadius && (!px || Number(px[1]) < 999);
    if (otherRadius || badge.inControl || /\b(?:role|aria-pressed|aria-selected|aria-checked|tabindex|onclick)\s*=/i.test(badge.text)) {
      run = [];
      continue;
    }
    const last = run.at(-1);
    if (last && source) {
      const gap = source.slice(last.offset + last.text.length, badge.offset).trim();
      if (gap && !/^<\/li>\s*<li(?:\s+class(?:Name)?=["'][^"']*["'])?>$/i.test(gap)) run = [];
    }
    run.push(badge);
    if (run.length > longest.length) longest = run;
  }
  return longest;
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
        reason: "This gradient pairs purple or indigo with pink or cyan. Check what the contrast highlights.",
        rewritePrompt:
          "Keep brand colors and data scales. Compare a quieter background only if the gradient competes with the main text or action.",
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
        reason: "Gradient text can lose contrast at the lighter end of the headline.",
        rewritePrompt:
          "Confirm whether gradient headline typography belongs to the brand system; otherwise switch to solid high-contrast heading text.",
      });
    }

    const firstGlow = (ui.glowBlobs || []).find((item) =>
      item.referenced !== false && !/\bin\s*=\s*["']SourceAlpha["']/i.test(item.text)
    );
    if (firstGlow) {
      ctx.reportSuggestion({
        ruleId: "glow-blob-backdrop",
        priority: "hint",
        ...resolveSignalLine(firstGlow),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(firstGlow.text || "").slice(0, 100),
        reason: "A large blur may draw attention away from foreground content.",
        rewritePrompt:
          "Compare the render with this effect hidden. Keep shadows, artwork and depth cues that help distinguish the subject.",
      });
    }

    const badges = largestBadgeRun(ui.pillBadges || [], doc.rawSource);
    if (badges.length >= 4) {
      const first = badges[0];
      ctx.reportSuggestion({
        ruleId: "pill-badge-soup",
        priority: "moderate",
        ...resolveSignalLine(first),
        fixSafety: "manual",
        actionType: "prompt",
        originalQuote: String(first.text || "").slice(0, 100),
        reason: `${badges.length} adjacent rounded labels appear in the source. Check which ones need emphasis in the render.`,
        rewritePrompt:
          "Keep states, filters and useful categories. Compare the group without labels that merely repeat the heading.",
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
        reason: `Found ${ui.eyebrowKickers.length} uppercase labels above headings. Check whether they repeat the heading or help readers navigate.`,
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
        reason: `Found ${ui.backdropBlurCount} backdrop blur declarations. Check the rendered text over these surfaces.`,
        rewritePrompt:
          "Confirm whether stacked backdrop-blur panels match the project's design system; reserve blur for intentional surfaces or overlays, or disable this rule in .dislop.json.",
      });
    }
  },
});
