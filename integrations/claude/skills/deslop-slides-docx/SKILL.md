---
name: deslop-slides-docx
description: Check Word (.docx), PowerPoint (.pptx), PDF, and raster image deliverables for raw Markdown leaks, placeholders, and slide overflow.
---

# deslop-slides-docx

Use when preparing, inspecting, or cleaning `.docx`, `.pptx`, `.pdf`, or image deliverables before sharing.

## Workflow

1. Extract text segments for `dislop_office` (or scan the file with an installed local `dislop check <deck.pptx-or-doc.docx> --format agent`).
2. Fix `DEFECT` items first: unrendered `**bold**` Markdown syntax leaked into OOXML runs, stray AI chat wrappers, unfilled placeholders, `normAutofit` font shrink below `80%`, and unstripped ComfyUI/A1111 workflow metadata in images.
3. Address `SUGGESTION` items on overloaded slides (`> 120` words or `> 6` bullets) while keeping every metric, currency symbol, unit, and entity intact. For `.pdf` copy and graphic layout reviews, inspect rendered pages for visual hierarchy, typography, and contrast (or call `dislop_visual_review`), then edit the source file and re-export.
4. Re-run `dislop_office` or `dislop_verify` to confirm zero `DEFECT(error,...)` items and zero dropped facts remain.
