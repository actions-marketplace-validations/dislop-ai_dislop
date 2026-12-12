---
content-type: reference-data
ruleId: ui-dead-control
pack: core
tier: invariant
severity: error
family: ui/dead-control
---

# Rule: `ui-dead-control`

- Workbench preset: [`core`](/packs/core.md) · Tier: `invariant` · Severity: `error`
- Modalities: `markdown, text, html, jsx`
- Human page: https://dislop.com/rules/ui-dead-control/ · Workbench anchor: https://dislop.com/#rule-ui-dead-control

## What It Catches
- EN: Checks for empty links, placeholder destinations such as `#`, and buttons missing a label or an explanation for being disabled.
- ZH: 检查空链接、只有 `#` 的占位地址，以及缺少名称或禁用说明的按钮。

## Deletion Test
- EN: Add a real URL or keep the label as plain text. For a button, give it a name and explain when it becomes available.
- ZH: 补上网址，或把链接文字改成普通正文。按钮要有名称，禁用时要说明何时可用。

## CLI status (v1.3.8)
- EN and ZH examples: deterministic · `common/core/artifact-qa/placeholder-dead-link` (Defect, error) · `npx --yes dislop check page.html --pack common/core/artifact-qa --no-llm`

In Markdown, `[Help]()` triggers a CLI error. `[Help](#)` triggers a warning. Use `--fail-on warning` to make either one fail CI. This check does not open the URL.

## Exemplar (Reference Data)

```text
bad:  <a href="#" class="btn">Download report</a>
trap: <button disabled class="btn">Download AI-Powered Insights</button>
good: <a href="./reports/report.pdf" class="btn">Download report (PDF)</a>
```
