---
name: deslop-slides-docx
description: Check Word (.docx), PowerPoint (.pptx), PDF, and raster image deliverables offline for raw Markdown leaks, placeholders, and slide overflow.
---

# deslop-slides-docx

Use when preparing, inspecting, or cleaning `.docx`, `.pptx`, `.pdf`, or image deliverables before sharing.

## Workflow

1. Scan the Office or slide file locally (`0` network uploads by default):
   ```bash
   dislop check <file> --no-llm --format agent
   ```
2. Fix `DEFECT` items first: unrendered `**bold**` Markdown syntax leaked into OOXML runs, stray AI chat wrappers, unfilled placeholders, `normAutofit` font shrink below `80%`, and unstripped ComfyUI/A1111 workflow metadata in images.
3. For a density `SUGGESTION`, trim repeated explanations. Keep a comparison together. Native PPTX table cells are excluded from prose density. Check cell size and clipping in the render.
4. View the export at delivery size. Check the main claim against its evidence. For a poster, test the image or lettering at thumbnail size first. Preserve distinctive imagery, data labels, units and sources.
5. Edit the source, export again and rerun the check. Run `dislop verify <before> <after>` and compare critical facts against the original. Inspect the rendered result separately.
