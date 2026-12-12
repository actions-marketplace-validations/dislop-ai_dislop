# Word (`.docx`), PowerPoint (`.pptx`), PDF & Graphic Layouts

Scope: Word proposals and reports (`.docx`), executive decks (`.pptx`), PDFs (`.pdf`), print/graphic layouts, slide outlines, and Office XML or document-API edits.
CLI check: `dislop check <file.docx-pptx-or-pdf> --format agent` (mounts `slide-deck` + `artifact-qa` + `prose` automatically).

## Rules & Fixes

1. **Strip leaked Markdown, chat wrappers & placeholders (`raw-markdown-leak`, `chatbot-artifact`, `unfilled-placeholder`, `leaked-slide-directive`)**: Remove `**bold**`, `## Heading`, backticks, placeholder tags, `[Image suggestion: ...]`, and conversational wrapper sentences. Delete wrapper nouns whole—never glue partial headings onto body sentences.
2. **Keep XML structure, document-API styles & grammar intact**: Preserve valid XML tags (`<w:document>`, `<p:sld>`), document-API paragraph styles, tracked changes (`<w:ins>`, `<w:del>`), comments, and tables. Leave existing text runs and split numbers intact (for example `$18.` + `5M`) unless merging is necessary; after cutting hype modifiers (`Their faultless backup cluster`), keep determiner grammar intact (`Their backup cluster`).
3. **Write finding headlines (`buzzword-slide-headline`, `vague-slide-headline`, `closing-slide-slogan`)**: Replace generic headings (`"Overview"`, `"Strategic Synergy"`) with the specific finding and source number (`"North Pier Pump Drew $42k Excess Power"`), and drop closing slogan slides.
4. **Check reading size.** A `slide-word-wall` hint counts prose outside native PPTX tables. Trim redundant prose first. Keep a comparison and its units together. Inspect the actual table for small type, clipping and `slide-autofit-shrink`.
5. **Let the content guide the layout.** Use shared structure to compare related pages. If identical bullet lists hide a trend, show how the values change. Preserve the source, scale and units.
6. **Inspect the export.** Check text, links and embedded workflow metadata. Render the delivered pages and examine contrast, line breaks and reading order. For posters, check what the image or lettering conveys at thumbnail size. Edit the source, re-export and run `dislop verify`. Compare key facts with the original, including text inside images.

## Contrast

- **Original (`slide1.xml`)**: ``Title: Project Overview | Body: Happy to assist! Below is the slide copy. **Finding**: North pier pump drew $42k excess power in May, needing 4x stronger governance.``
- **Overcorrected**: ``Title: Pumping Reimagined | Body: Summary. This isn't an energy bill — it's an efficiency reset.``
- **Clean**: ``Title: North Pier Pump Drew $42k Excess Power in May``

## Keep These Intact

- Existing Word tracked changes, comments, tables, document-API formatting, and split run boundaries.
- Structural labels (`Timeline:`), numbers, units, bounds, and hedging words when deleting adjacent hype.
