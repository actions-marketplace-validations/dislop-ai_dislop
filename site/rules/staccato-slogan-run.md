---
content-type: reference-data
ruleId: staccato-slogan-run
pack: business-brief
tier: taste
severity: warning
family: frame/staccato
---

# Rule: `staccato-slogan-run`

- Workbench preset: [`business-brief`](/packs/business-brief.md) · Tier: `taste` · Severity: `warning`
- Modalities: `markdown, text, html, docx, pptx`
- Human page: https://dislop.com/rules/staccato-slogan-run/ · Workbench anchor: https://dislop.com/#rule-staccato-slogan-run

## What It Catches
- EN: Three or more consecutive ultra-short slogan fragments mimic dramatic copywriting cadence.
- ZH: 连续三个及以上超短断句口号（第二代 AI 戏剧化腔调）。

## Deletion Test
- EN: Combine the fragments into one factual sentence naming the cause and effect, or cut purely decorative rhythm beats.
- ZH: 把零碎口号合并为一句交代因果与边界的完整陈述，删去纯节奏铺陈。

## CLI status (v1.3.6)
- EN and ZH examples: deterministic · `en/core/prose/staccato-slogan-run` (Suggestion, hint) · `npx --yes dislop check draft.md --pack en/core/prose --no-llm`

## Exemplar (Reference Data)

```text
bad:  Signals drop. Work continues. Inspections proceed. In basement vaults without cell service, offline sync queues up to 120 inspection photos locally until reconnection.
trap: Offline sync isn't a fallback — it's field resilience for 120 photos.
good: When cellular coverage drops in basement vaults, offline sync queues up to 120 inspection photos locally until reconnection.
```
