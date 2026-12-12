---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Check for AI slop before you share your work

[Open the browser workbench](https://dislop.com/#workbench) or [read this page in Chinese](https://dislop.com/zh/index.md).

Check an email before you send it or open a report, a web page or a slide deck. To [cut AI slop from a draft](https://dislop.com/guides/remove-ai-slop-writing/), try deleting a stock phrase. In the recording policy example, readers can skip the introductory phrase. They need to know that unpinned recordings expire 90 days after the meeting and only the host can pin one.

The free local check runs in this tab without a login or upload. Select a note to review the wording. You decide what to cut. An empty link such as `[Help]()` needs a destination. The check cannot establish who wrote the text.

After editing pasted text, open “Compare with original”. The workbench underlines numbers, times and links it found in only one version. Read both drafts to catch changes in meaning, such as a reversed condition.

Copy the revised text before leaving. The original file on disk stays unchanged. You can copy just the review notes for someone with the original. Anyone who has a link created with “Copy link with text” can read the whole draft.

## Check a file from the terminal

With Node.js 20 or later, try `npx --yes dislop demo`. To check your own file, replace `draft.md` in this command. `npx` may download the package.

```bash
npx --yes dislop check draft.md --no-llm
```

The default CLI check fails on an error. Add `--fail-on warning` to fail on warnings too. Suggestions alone return `0`. The [CLI tutorial](https://dislop.com/guides/agent-cli-mcp-tutorial/) shows how to compare a revision with the source and run the same check in GitHub Actions.

## Supported files

- In Markdown and plain text, review stock openings and forced contrasts as well as unfilled fields. Use `--genre` for an optional genre-specific review.
- In HTML, CSS, JSX, TSX and SVG, review rows of pill labels, decorative gradients and missing link targets. Try the interactions in a browser as well.
- Check Word and PowerPoint for unrendered Markdown. The browser also checks text in PowerPoint tables and flags slides that refer to missing chart files.
- The browser checks readable PDF text and empty links by page. See the [Office and PDF guide](https://dislop.com/guides/deslop-pptx-docx/).
- Check PNG, JPEG and WebP metadata for prompts and generation settings.

The CLI includes 17 packs. The browser uses a separate set of [rules](https://dislop.com/rules/). A report with no matches cannot confirm factual accuracy. Compare dates and exceptions against the original.

## Further reading

- [Agent setup](https://dislop.com/tools/index.md) and [privacy](https://dislop.com/privacy.md). Hosted tools receive your inputs, even on the free plan. For private files, use the installed CLI with `--no-llm` outside your agent.
- [Examples](https://dislop.com/cases/index.md) and [editing guidance](https://dislop.com/methodology/index.md)
- [Related tools](https://dislop.com/awesome/) and [project roadmap](https://dislop.com/roadmap.md)
- [Agent index](https://dislop.com/llms.txt) and [resource catalog](https://dislop.com/catalog.json)
