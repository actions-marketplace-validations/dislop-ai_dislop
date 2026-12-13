---
content-type: reference-data
ruleId: en-essay-moralizing-ending
pack: literary-essay
tier: taste
severity: warning
family: frame/ending
---

# Rule: `en-essay-moralizing-ending`

- Workbench preset: [`literary-essay`](/packs/literary-essay.md) · Tier: `taste` · Severity: `warning`
- Modalities: `markdown, text, html, docx`
- Human page: https://dislop.com/rules/en-essay-moralizing-ending/ · Workbench anchor: https://dislop.com/#rule-en-essay-moralizing-ending

## What It Catches
- EN: Formulaic wistful conclusion tells the reader what to feel instead of ending on the scene.
- ZH: 英文感伤升华结语直接替读者总结情绪，削弱了叙事余味。

## Deletion Test
- EN: If the ending only tells readers what to feel, stop at the last action or quote. Keep any new information or personal observation.
- ZH: 如果末句只是在讲大道理，试着停在最后一个动作或一句对话上。保留作者自己的感受和新信息。

## CLI status (v1.3.8)
- EN and ZH examples: deterministic · `en/core/prose/moralizing-closer` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack en/core/prose --no-llm`

## Exemplar (Reference Data)

```text
bad:  At 6:15 a.m., the ferry deck smelled of wet rope and diesel. Ultimately, this reminds us that departures are always quieter than arrivals.
good: At 6:15 a.m., the ferry deck smelled of wet rope and diesel.
```
