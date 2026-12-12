---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# dislop checks AI drafts before publication

[Open the browser workbench](https://dislop.com/#workbench) or [read this page in Chinese](https://dislop.com/zh/index.md).

Paste a draft or open a file. The free local check runs in this tab without an account. An empty link such as `[Help]()` needs a destination. A wording suggestion asks for your judgment. Selecting a note takes you to the relevant text.

After editing pasted text, open “Compare with original”. The workbench underlines figures and links it found in only one version. Read both drafts to catch changes in meaning, such as a reversed condition.

Copy the revised text before leaving. The original file on disk stays unchanged. You can copy just the review notes for someone with the original. Anyone who has a link created with “Copy link with text” can read the whole draft.

## Check a file from the terminal

With Node.js 20 or later, try `npx --yes dislop demo`. To check your own file, replace `draft.md` in this command. `npx` may download the package.

```bash
npx --yes dislop check draft.md --no-llm
```

The default CLI check fails on an error. Add `--fail-on warning` to fail on warnings too. Suggestions alone return `0`. The [CLI tutorial](https://dislop.com/guides/agent-cli-mcp-tutorial/) shows how to compare a revision with the source and run the same check in GitHub Actions.

## What the CLI checks

- Markdown and plain text can contain stray chat replies or unfilled placeholders. Use `--genre` for an optional genre-specific review.
- For HTML, CSS, JSX, TSX and SVG, check for placeholder links and controls without labels. Try the interactions in a browser as well.
- For Word and PowerPoint, look for unrendered Markdown and text that shrank to fit a slide.
- PDF checks use embedded text. Inspect scans, skipped pages and layout in the rendered document. See the [Office and PDF guide](https://dislop.com/guides/deslop-pptx-docx/).

The CLI includes 17 packs. The browser uses a separate set of [rules](https://dislop.com/rules/). A report with no matches cannot confirm factual accuracy. Compare dates and exceptions against the original.

## Further reading

- [Agent setup](https://dislop.com/tools/index.md) and [privacy](https://dislop.com/privacy.md). Hosted tools receive your inputs, even on the free plan. For private files, use the installed CLI with `--no-llm` outside your agent.
- [Examples](https://dislop.com/cases/index.md) and [editing guidance](https://dislop.com/methodology/index.md)
- [Related tools](https://dislop.com/awesome/) and [project roadmap](https://dislop.com/roadmap.md)
- [Agent index](https://dislop.com/llms.txt) and [resource catalog](https://dislop.com/catalog.json)
