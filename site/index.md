---
content-type: reference-data
version: 1.4.0
snapshot: 2026-12-14
---

# Check for AI slop before you share your work

[Review a rendered page](https://dislop.com/web/) at 390 and 1440 pixels. For a trusted local preview, run `npx --yes dislop@1.4.0 web http://localhost:3000/` in a project with Playwright and Chromium or Chrome.

[Open the browser workbench](https://dislop.com/#workbench) or [read this page in Chinese](https://dislop.com/zh/index.md).

Use dislop to [remove AI slop](https://dislop.com/guides/remove-ai-slop-writing/) from emails, reports, slides and web pages before you share them. It flags chatbot replies, filler and unfilled placeholders. Checks run for free in this tab without a login or upload. The results cannot establish authorship.

## How an agent revises your draft

1. Give the agent access to the original and tell it who will read the revision. The agent runs dislop on the file. With the installed CLI, it uses `dislop check draft.md --no-llm --format agent`.
2. The agent edits a copy using the results. It fixes defects, applies suggestions that fit the context and fills gaps only from verified sources. It lists open questions separately.
3. The agent rechecks the revision, runs `dislop verify draft.md revised.md` and compares figures, conditions and exceptions with the original.

## Check in the browser

The workbench opens with an example. Select “After” to see the revision. To check your own work, choose “My work” from the same menu and paste text, or open a file. Switching examples in the same tab keeps your draft.

Select a note to see the proposed change. If your agent cannot run dislop, “Copy instructions for your agent” copies file names, locations and advice without the draft. Anyone with a link created using “Copy link with text” can read the whole draft.

Paste revised text into the same editor and open “Compare with original” to see changes to numbers, times and links. Copy the revision before leaving. The original file on disk stays unchanged.

In the recording policy example, only the host can pin a recording. Unpinned recordings expire 90 days after the meeting. Ask the support team for its address before publishing the policy.

## Check a file from the terminal

With Node.js 20 or later, try `npx --yes dislop demo`. To check your own file, replace `draft.md` in this command. `npx` may download the package.

```bash
npx --yes dislop check draft.md --no-llm
```

The default CLI check fails on an error. Add `--fail-on warning` to fail on warnings too. Suggestions alone return `0`. The [CLI tutorial](https://dislop.com/guides/agent-cli-mcp-tutorial/) shows how to compare a revision with the source and run the same check in GitHub Actions.

## Supported files

- In Markdown and plain text, review stock openings and forced contrasts as well as unfilled fields. Use `--genre` for an optional genre-specific review.
- The workbench accepts HTML, CSS, JSX, TSX and SVG. In this [help page example](https://dislop.com/guides/fix-ai-slop-web-ui/), compare the export limit with the condition that triggers it.
- Check Word and PowerPoint for unfilled fields and unrendered Markdown. The browser also checks text in PowerPoint tables.
- Check readable PDF text by page and open the original to review the flagged passages. See the [Office and PDF guide](https://dislop.com/guides/deslop-pptx-docx/).

- Check PNG, JPEG and WebP metadata for prompts and generation settings.

The CLI includes 17 packs. The browser uses a separate set of [rules](https://dislop.com/rules/). A report with no matches cannot confirm factual accuracy. Compare dates and exceptions against the original.

## Further reading

- [Agent setup](https://dislop.com/tools/index.md) and [privacy](https://dislop.com/privacy.md). Hosted tools receive your inputs, even on the free plan. For private files, use the installed CLI with `--no-llm` outside your agent.
- [Examples](https://dislop.com/cases/index.md) and [editing guidance](https://dislop.com/methodology/index.md)
- [Related tools](https://dislop.com/awesome/) and [project roadmap](https://dislop.com/roadmap.md)
- [Agent index](https://dislop.com/llms.txt) and [resource catalog](https://dislop.com/catalog.json)
