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
- EN: Delete the concluding reflection; let the preceding image or quote carry the ending.
- ZH: 删掉结尾抒情总结句，让前一句的具体意象或对话自然收束。

## CLI status (v1.3.7)
- EN and ZH examples: deterministic · `en/core/prose/moralizing-closer` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack en/core/prose --no-llm`

## Exemplar (Reference Data)

```text
bad:  At 6:15 a.m., the ferry deck smelled of wet rope and diesel. Ultimately, this reminds us that departures are always quieter than arrivals.
trap: Wet rope. Cold diesel. Quiet departures at 6:15 a.m.
good: At 6:15 a.m., the ferry deck smelled of wet rope and diesel.
```
