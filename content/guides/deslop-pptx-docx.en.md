---
slug: "deslop-pptx-docx"
lang: "en"
title: "Check Word, PowerPoint and PDF files locally"
navTitle: "Clean Up PPTX & DOCX"
description: "Ask an agent to fill in an annual fee from an approved price list and keep the renewal terms. Compare the exported PDF with the original Word or PowerPoint file."
summary: "Save the original before editing. Open a file in the browser workbench or run the installed CLI with `--no-llm`. If dislop can’t read the text, inspect the pages yourself."
category: "Docs & Decks"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 4
keywords: ["check Word documents", "PPTX pricing placeholders", "scanned PDF", "raw Markdown", "dislop verify"]
relatedRules: ["unfilled-placeholder", "chatbot-artifact", "markdown-leak", "slide-weak-topic-title"]
relatedGuides: ["what-is-ai-slop", "remove-ai-slop-writing", "agent-cli-mcp-tutorial"]
sources: []
faqs:
  - q: "Does opening a Word or PowerPoint file upload it?"
    a: "The workbench checks the file in your browser tab. Cloud review and rewriting send the Office file to the server. For confidential work, stay with local checks."
  - q: "Why did a scanned PDF return exit code 0?"
    a: "CLI v1.3.8 can finish a container check without extracting any text. Look for coverage.status set to container-only. Inspect the pages or export a copy with selectable text."
  - q: "Can verify check a chart or a screenshot?"
    a: "It compares text dislop can extract. For a figure embedded in an image, compare the rendered page with the source data yourself."
---

## 1. Check one document in your browser

Choose “Open file” in the [workbench](https://dislop.com/#workbench) and open a PowerPoint proposal. The workbench checks table cells. If the annual fee still reads `[TODO]`, the note tells you which slide to open.

Select “Copy instructions for your agent” and paste the result into your agent’s chat. The instructions include the filename, issue locations and editing guidance. They leave out the draft text. Make sure your agent can read the original and the approved price list. Add any terms that apply to this proposal.

**Example · Pricing instructions**

> Match each plan to the approved price list and fill in the annual fee and currency. Keep “New customers only” and “Renewals follow the existing contract.” If the price is missing, flag the proposal as incomplete and ask for the approved rate. Never borrow another plan’s price. Return the revision first, then list open questions by slide and plan name.

To try the Word check, paste `**Retention**` as plain text into a paragraph and save a `.docx`. The local check flags the asterisks. Ask your agent to remove them, apply Word’s Bold formatting and keep the metric name and value unchanged.

For a quarterly deck, open “Rules” and choose “Exec decks” after loading the file. This preset can flag a title such as “Analysis of Q3 retention” and four consecutive slides with the same text layout. If the data supports it, use “Q3 retention rose from 88% to 94%” as the title.

The process-title check runs only in the workbench. CLI v1.3.8 needs a model for its separate review of repeated bullet structures. That review stays off with `--no-llm`.

Open the revised deck in the same tab to keep your settings. Copy the instructions again and compare the slide counts and settings at the top. In our test, slide 2 contained only a picture that needed a visual check. The warning disappeared when the deck went from 2 slides to 1. Check that the author meant to remove that slide.

If the workbench reports a missing chart file, reinsert the chart in PowerPoint and check the figures before exporting the PDF.

## 2. Check several files offline

For an offline run, install the CLI ahead of time. With Node.js 20 or later, `npm install --global dislop@1.3.8` installs the version used here. Installation and the first run of `npx` may need network access. Replace the filenames with your own.

```bash
dislop check report.docx board.pptx summary.pdf --no-llm
```

For the Word example above, CLI v1.3.8 reports `raw-markdown-leak` and exits with `1`. Apply bold in Word, save a copy and check it again.

### How to report a missing price

Suppose page 2 has no annual fee for the Standard plan. The approved price list covers only Pro. Ask the agent to keep the Standard row in the working copy and hold the quote until the price is confirmed.

Include a separate note to the reviewer. “Page 2 needs the annual fee and currency for Standard. Please provide the current Standard price list.” After filling the gap, check the plan and billing period. Keep new customer terms separate from renewal terms.

### Check what dislop could read in a PDF

```bash
dislop check scan.pdf --no-llm --format json
```

A two-page landscape PDF made of images returned `0` with `coverage.status` set to `container-only` and `segmentCount` set to `0`. The CLI read the file structure but could not check the words in the images.

The browser reported two image-only pages. Its [PDF layout rule](https://dislop.com/rules/pdf-visual-layout-slop/) runs only in the workbench. If you see “Coverage” or “Skipped”, inspect the affected pages. Try exporting selectable text from the original or use local OCR and proofread the result.

For PDF edits, give your agent the page number and ask it to revise the Word or PowerPoint source. Compare numbers in images with the original data. List any unverified figures separately.

## 3. Compare the edited file with the original

Save the edited deck as `revised.pptx`. Keep `board.pptx` unchanged.

```bash
dislop verify board.pptx revised.pptx
```

In our sample, changing 94% to 91% passed `check`. Comparing both files with `verify` caught the missing 94% and the new 91%. We reproduced this in DOCX, PPTX and a PDF with extractable text. On the image-only PDF, `verify` returned `2` because it had no text to compare.

Open the final export at the size your audience will see. Look for cropped labels and overlapping lines. Compare chart values and exceptions with the original even if `verify` passes.

## References

- [Slide checks in CLI v1.3.8](https://github.com/dislop-ai/dislop/blob/v1.3.8/packs/common/modality/slide-deck/scripts/index.mjs)
- [How verify reads files in CLI v1.3.8](https://github.com/dislop-ai/dislop/blob/v1.3.8/src/commands/verify.mjs)
