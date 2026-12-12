---
name: deslop-web-ui
description: Inspect HTML, CSS, JSX, TSX, and SVG files for delivery defects and visual clutter. Inspect rendered UI, posters and diagrams.
---

# deslop-web-ui

Use when reviewing or cleaning frontend components, landing pages, dashboards, or SVGs.

## Review the actual design

1. Identify the task, the viewing size and the project’s existing style. Open the screen or graphic. Use the installed local `dislop check <path> --no-llm --format agent` or an authorized `dislop_check` with default packs. Remove chat replies from visible copy. Express the condition alongside the claim it limits. Confirm placeholder values against the source or flag them separately before publication. Test links, disabled states and SVG sizing in the render.
2. For each visual `SUGGESTION`, locate what gets harder to read or do. Compare one change at the same size. Remove badges that repeat a heading and crowd out choices. Preserve useful grouping, filters, status cues, brand colors and diagram edges.
3. Check posters at thumbnail and reading size. For UI, follow the main action on a narrow screen and try a recovery state. Source checks cannot see all CSS, dynamic content or pixels.
4. Edit the source, repeat the check and run `dislop verify <before> <after>`. Inspect the render and confirm actual links, labels and behavior.
