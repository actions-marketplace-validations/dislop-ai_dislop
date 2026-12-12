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
- EN: Fill the gap from a verified source. Otherwise, ask for the missing detail separately. Preserve known deadlines and exceptions.
- ZH: 用有出处的信息补全。没有依据就把缺项单列为待确认的问题，保留同句里的期限和例外。

## CLI status (v1.3.8)
- EN example: deterministic · `en/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack en/core/artifact-qa --no-llm`
- ZH example: deterministic · `zh/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack zh/core/artifact-qa --no-llm`

## Exemplar (Reference Data)

```text
bad:  The Q3 settlement test covered 14 gateways. The report lists p95 latency as [insert p95 latency].
good: The Q3 settlement test covered 14 gateways. The p95 latency still needs confirmation.
```
