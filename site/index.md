---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Check for AI slop before you share your work

[Open the browser workbench](https://dislop.com/#workbench) or [read this page in Chinese](https://dislop.com/zh/index.md).

Use dislop to [remove AI slop](https://dislop.com/guides/remove-ai-slop-writing/) from emails, reports, slides and web pages before you share them. It flags chatbot replies, filler and unfilled placeholders. Checks run for free in this tab without a login or upload. The results cannot establish authorship.

## Give your agent the edit

1. Paste text or open a file. Select a note to see the location and proposed change. Fix defects first and decide which suggestions fit the context.
2. Select “Copy instructions for your agent” and paste them into a chat with an agent that has the original. The instructions include file names, locations and advice. They omit the draft. Anyone with a link created using “Copy link with text” can read the whole draft.
3. Ask for a separate revision. Have the agent fill gaps from verified sources and list open questions outside the copy.
4. Paste revised text back into the same editor and open “Compare with original”. The workbench underlines numbers, times and links that appear in only one draft. Read the conditions and exceptions in both. Copy the revision before leaving. The original file on disk stays unchanged.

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
