# Word (`.docx`), PowerPoint (`.pptx`), PDF & Graphic Layouts

Scope: Word proposals and reports (`.docx`), executive decks (`.pptx`), PDFs (`.pdf`), print/graphic layouts, slide outlines, and Office XML or document-API edits.
CLI check: `dislop check <file.docx-pptx-or-pdf> --format agent` (mounts `slide-deck` + `artifact-qa` + `prose` automatically).

## Rules & Fixes

1. **Strip leaked Markdown, chat wrappers & placeholders (`raw-markdown-leak`, `chatbot-artifact`, `unfilled-placeholder`, `leaked-slide-directive`)**: Remove `**bold**`, `## Heading`, backticks, placeholder tags, `[Image suggestion: ...]`, and conversational wrapper sentences. Delete wrapper nouns whole—never glue partial headings onto body sentences.
2. **Keep XML structure, document-API styles & grammar intact**: Preserve valid XML tags (`<w:document>`, `<p:sld>`), document-API paragraph styles, tracked changes (`<w:ins>`, `<w:del>`), comments, and tables. Leave existing text runs and split numbers intact (for example `$18.` + `5M`) unless merging is necessary; after cutting hype modifiers (`Their faultless backup cluster`), keep determiner grammar intact (`Their backup cluster`).
3. **Write finding headlines (`buzzword-slide-headline`, `vague-slide-headline`, `closing-slide-slogan`)**: Replace generic headings (`"Overview"`, `"Strategic Synergy"`) with the specific finding and source number (`"North Pier Pump Drew $42k Excess Power"`), and drop closing slogan slides.
4. **Keep slides scannable without repeating numbers (`slide-word-wall`, `slide-bullet-overload`, `slide-autofit-shrink`, `slide-prose-dump`)**: When drafting slides, stay within 120 words and 5–6 bullets without `<a:normAutofit fontScale="65000"/>`, and avoid repeating the headline number inside bullets. When revising, keep all source facts intact.
5. **Break consecutive bullet skeletons (`repetitive-slide-skeleton`)**: Across 4+ slides, vary layouts with tables for comparisons and charts for trends, and strip image workflow metadata (`image-ai-workflow-residue`).
6. **Two-layer PDF copy and graphic layout pass**: Run `dislop check <file.pdf> --format agent` offline first to catch raw Markdown, placeholders, chat wrappers, broken `/URI` links, and page word density. Then render each PDF page to PNG (for example via `pdftoppm`) and inspect visual hierarchy, typography, contrast, margins, and stock AI chrome directly—or call Cloud MCP `dislop_visual_review` with the matching target type (`poster`, `infographic`, `slide`, or `print`; never tell standalone posters or reports to move text into speaker notes). Edit the source document, re-export, and run `dislop verify` so every number, unit, and URL stays intact.

## Contrast

- **Original (`slide1.xml`)**: ``Title: Project Overview | Body: Happy to assist! Below is the slide copy. **Finding**: North pier pump drew $42k excess power in May, needing 4x stronger governance.``
- **Overcorrected**: ``Title: Pumping Reimagined | Body: Summary. This isn't an energy bill — it's an efficiency reset.``
- **Clean**: ``Title: North Pier Pump Drew $42k Excess Power in May``

## Keep These Intact

- Existing Word tracked changes, comments, tables, document-API formatting, and split run boundaries.
- Structural labels (`Timeline:`), numbers, units, bounds, and hedging words when deleting adjacent hype.
