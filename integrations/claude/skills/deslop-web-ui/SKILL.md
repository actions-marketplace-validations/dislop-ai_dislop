---
name: deslop-web-ui
description: Inspect HTML, CSS, JSX, TSX, and SVG files for dead placeholder links, unexplained disabled buttons, pill-badge soup, and stock neon gradients.
---

# deslop-web-ui

Use when reviewing or cleaning frontend components, landing pages, dashboards, or SVGs.

## Workflow

1. Run `dislop_check` (passing `filename` or `modality` for HTML/CSS/JSX/SVG) or an installed local `dislop check <ui-dir-or-file> --format agent` (omit `--pack common/modality/web-ui` alone so default `common/core/artifact-qa` dead-link checks still run).
2. Clear all `DEFECT` items first: empty links, `<a href="#">` placeholder links, placeholder UI copy (`error`), unexplained `<button disabled>` controls, and missing `<svg viewBox>` (`warning`).
3. Review `SUGGESTION` items (`common/modality/web-ui`, `en/modality/web-ui`, `zh/modality/web-ui`) against the project's existing design system and selected visual references: trim unmotivated purple-pink/cyan neon gradients, blur-orb backdrops, `4+` non-table `rounded-full` pills, stacked non-overlay `backdrop-blur` panels, and hollow hype copy. Disable intentional brand or status-table rules per directory in `.dislop.json` `overrides`.
4. Re-run `dislop_check` (or `dislop_visual_review` on a rendered page) before committing.
