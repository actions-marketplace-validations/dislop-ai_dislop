---
content-type: reference-data
ruleId: unfilled-placeholder
pack: core
tier: invariant
severity: error
family: hygiene/placeholder
---

# Rule: `unfilled-placeholder`

- Workbench preset: [`core`](/packs/core.md) · Tier: `invariant` · Severity: `error`
- Modalities: `markdown, text, html, jsx, svg, docx, pptx, pdf`
- Human page: https://dislop.com/rules/unfilled-placeholder/ · Workbench anchor: https://dislop.com/#rule-unfilled-placeholder

## What It Catches
- EN: Unfilled AI template placeholder or dummy copy.
- ZH: 存在未替换的模板占位符或测试假文。

## Deletion Test
- EN: Supply the real value before sending, or delete the unfinished line instead of leaving a bracketed marker.
- ZH: 发稿前填入真实信息，或者直接删掉这一句，不要留括号占位。

## CLI status (v1.3.2)
- EN example: deterministic · `en/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack en/core/artifact-qa --no-llm`
- ZH example: deterministic · `zh/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack zh/core/artifact-qa --no-llm`

## Exemplar (Reference Data)

```text
bad:  Q3 settlement ran across 14 gateways; p95 latency was [insert p95 latency].
trap: Q3 settlement improved dramatically across 14 gateways.
good: Q3 settlement ran across 14 gateways. The p95 latency figure is not available yet.
```
