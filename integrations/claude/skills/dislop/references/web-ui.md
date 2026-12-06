# Web UI, Components & Interface Copy

Scope: Web pages, CSS, HTML, JSX/TSX components, dashboards, and browser interface copy.
CLI check: `dislop check <dir> --format agent` (do not pass `--pack common/modality/web-ui` alone, which replaces default packs and skips `common/core/artifact-qa` dead-link checks).

## Rules & Fixes

1. **Respect existing design systems & references**: Existing project design tokens, components, and selected visual references take precedence for aesthetic decisions. Clear all `Defect`s (`error` and `warning`), treat `Suggestion`s critically, and disable intentional brand or status-table rules per directory via `.dislop.json` `overrides`.
2. **Clear objective `Defect`s first**:
   - `error`: `placeholder-dead-link` (`<a href="#">`), `empty-link-target` (`href=""`), `placeholder-ui-copy`, `broken-local-link`, `local-path-leak`.
   - `warning`: `unexplained-disabled-button` (`<button disabled>` without `title`, `aria-label`, `aria-describedby`, or loading/script wiring) and `svg-missing-viewbox`.
3. **Cut unmotivated AI boilerplate (`Suggestion`)**: Avoid unprompted purple-pink/cyan neon gradients (`neon-ai-gradient`), floating `blur-3xl` glow orbs (`glow-blob-backdrop`), `4+` non-table `rounded-full` decorative pills (`pill-badge-soup`), `3+` stacked non-overlay `backdrop-blur` panels (`glassmorphism-overuse`), decorative emoji headings (`emoji-feature-grid`), and marketing fluff (`prompt-echo-copy`, `synthetic-testimonial-cliche`, `fabricated-stat-tile`, `redundant-feature-card-echo`, `verbose-cta-label`).
4. **Keep structure and opening views purposeful**: Open tools, dashboards, and docs directly on workspace or content rather than behind a full-screen marketing banner; verify long pages below the fold and at mobile widths. Align metrics with `tabular-nums`, keep working layout and tokens intact when editing existing UI, and never wrap a snippet prompt in a full `<!DOCTYPE html>` shell unless asked.
5. **Keep UI copy exact**: State only requested labels, counts, states, and existing routes without inventing headings or file names.
6. **Respect non-UI graphic deliverables (posters, infographics, architecture diagrams)**: Standalone posters are not slide decks—never recommend moving text to speaker notes; diagram connectors and cycle arrows are structural graph edges, never treat them as nested `box-in-box` UI chrome.

## Directory Override Example

```json
{
  "overrides": [
    {
      "files": ["src/app/**"],
      "rules": { "pill-badge-soup": "off", "neon-ai-gradient": "hint" }
    }
  ]
}
```

## Contrast

- **Original**: ``<div class="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"><span>AI-Powered</span><h2>4 cranes offline</h2><a href="#">Export Schedule</a></div>``
- **Overcorrected**: ``<div class="backdrop-blur-md bg-white/30 border-l-4 border-purple-500"><span class="rounded-full">Verified Live</span><a href="#">Export Schedule</a></div>``
- **Clean**: ``<section class="panel"><h2>4 cranes offline</h2><a href="/schedules/export">Export Schedule</a></section>``

## Keep These Intact

- Existing valid `href` / `src` targets, exact labels, counts, units, design tokens, and accessibility attributes (`aria-describedby`, `title`, `alt`).
- Clean layout CSS rules and responsive breakpoints already present in existing UI.
