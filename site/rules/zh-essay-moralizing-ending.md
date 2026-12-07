---
content-type: reference-data
ruleId: zh-essay-moralizing-ending
pack: literary-essay
tier: taste
severity: warning
family: frame/ending
---

# Rule: `zh-essay-moralizing-ending`

- Workbench preset: [`literary-essay`](/packs/literary-essay.md) · Tier: `taste` · Severity: `warning`
- Modalities: `markdown, text, html, docx`
- Human page: https://dislop.com/zh/rules/zh-essay-moralizing-ending/ · Workbench anchor: https://dislop.com/zh/#rule-zh-essay-moralizing-ending

## What It Catches
- EN: Moralizing summary formula flattens concrete scene observation at the end of a passage.
- ZH: 段尾出现说教升华套句，冲淡了前文的具体细节。

## Deletion Test
- EN: Cut the final moralizing sentence completely and stop on the concrete physical detail right before it.
- ZH: 直接删去最后一句升华总结，在它前面的具体动作或画面处收尾。

## CLI status (v1.3.6)
- ZH example: deterministic · `zh/core/prose/moralizing-closer` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack zh/core/prose --no-llm`

## Exemplar (Reference Data)

```text
bad:  傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。这或许就是慢工出细活在喧嚣时代真正的意义所在。
trap: 傍晚六点半，三枚铜齿轮泡进煤油皿。这不是修表，而是与时间的对话。
good: 傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。
```
