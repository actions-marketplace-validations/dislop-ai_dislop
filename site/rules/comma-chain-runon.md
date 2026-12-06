---
content-type: reference-data
ruleId: comma-chain-runon
pack: business-brief
tier: taste
severity: info
family: punctuation/comma-chain
---

# Rule: `comma-chain-runon`

- Workbench preset: [`business-brief`](/packs/business-brief.md) · Tier: `taste` · Severity: `info`
- Modalities: `markdown, text, html, docx`
- Human page: https://dislop.com/rules/comma-chain-runon/ · Workbench anchor: https://dislop.com/#rule-comma-chain-runon

## What It Catches
- EN: Single sentence chains 5+ comma clauses in breathless LLM cadence.
- ZH: 单句内连续串接 5 个及以上逗号分句，节奏平铺拖沓。

## Deletion Test
- EN: Split into 2–3 shorter sentences with a clear main verb in each, and drop redundant parallel clauses.
- ZH: 拆成 2 到 3 句主干清晰的短句，顺手删掉凑排比的空分句。

## CLI status (v1.3.2)
- EN example: semantic, needs a model · prompt rule `en/genre/essay/comma-chain-runon` · `npx --yes dislop check draft.md --pack en/genre/essay --engine byok`
- ZH example: deterministic · `zh/genre/essay/comma-chain-runon` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack zh/genre/essay --no-llm`

## Exemplar (Reference Data)

```text
bad:  通过建立健全跨部门的常态化沟通协调机制，进一步明确每周二评审与每周五发版两个关键节点，持续优化内部评审流程的各个环节，切实加强各类文档的沉淀与管理工作，不断完善核心接口的超时预警体系，同步推进自动化检查的全面落地，我们最终让整个团队的交付过程变得更加平稳可控。
trap: 建机制。明节点。优评审。强沉淀。
good: 我们固定了周二评审和周五发版两个节点，并补齐了接口超时预警和自动化检查，交付过程稳定多了。
```
