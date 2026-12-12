---
name: deslop-slides-docx
description: Review Word, PowerPoint, PDF and image exports. Check placeholders, compare claims with source data and inspect the rendered result.
---

# deslop-slides-docx

Use when preparing, inspecting, or cleaning `.docx`, `.pptx`, `.pdf`, or image deliverables before sharing.

## Workflow

1. Scan the original with the installed `dislop check <file> --no-llm --format agent`. Use `dislop_office` only when the connection is approved for this file. A hosted tool receives the submitted content.
2. Inspect the paragraph or slide at each reported location. Replace chat replies with the reader’s next step. Check fields against the source table, preserving units and footnotes. Ask for unknown values separately. Resolve formatting and metadata defects in the source.
3. For a density `SUGGESTION`, trim repeated explanations. Keep a comparison together. Native PPTX table cells are excluded from prose density. Check cell size and clipping in the render.
4. View the export at delivery size. Check the main claim against its evidence. For a poster, test the image or lettering at thumbnail size first. Preserve distinctive imagery, data labels, units and sources.
5. Edit the source, export again and rerun the check. Use `dislop verify <before> <after>` on comparable text. Compare critical facts against the original. Inspect the rendered result separately.
