---
content-type: reference-data
ruleId: slide-word-wall
pack: deck-and-ui
tier: taste
severity: warning
family: deck/density
---

# Rule: `slide-word-wall`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `warning`
- Modalities: `pptx, pdf`
- Human page: https://dislop.com/rules/slide-word-wall/ · Workbench anchor: https://dislop.com/#rule-slide-word-wall

## What It Catches
- EN: The default workbench preset flags slides with more than 120 Latin words or 280 Chinese characters.
- ZH: 工作台默认在单页超过 120 个英文单词或 280 个汉字时提醒。

## Deletion Test
- EN: Move background narrative to speaker notes or an appendix doc; keep one takeaway headline and <= 3 supporting evidence points on the slide.
- ZH: 将长篇背景移入演讲者备注或配套文档，画面仅保留 1 句结论标题与不超过 3 条核心论据。

## CLI status (v1.3.8)
- EN and ZH examples: file check (.pptx) · `common/modality/slide-deck/slide-word-wall` (Suggestion for more than 120 whitespace-separated words or 380 Chinese characters, strong above 120 words or 540 Chinese characters) · `npx --yes dislop check deck.pptx --pack common/modality/slide-deck --no-llm`

## Exemplar (Reference Data)

```text
bad:  Slide 3 packs 215 words of full-sentence prose explaining migration history, rollback scripts, staffing, and Q4 SLA targets.
trap: Slide 3 shrinks body font to 9pt so all 215 words fit inside one rounded box.
good: Slide 3 keeps one headline and short rows for migration, rollback, staffing, and Q4 SLA targets; the full prose moves to speaker notes.
```
