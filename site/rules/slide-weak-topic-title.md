---
content-type: reference-data
ruleId: slide-weak-topic-title
pack: deck-and-ui
tier: taste
severity: info
family: deck/density
---

# Rule: `slide-weak-topic-title`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `info`
- Modalities: `pptx`
- Human page: https://dislop.com/rules/slide-weak-topic-title/ · Workbench anchor: https://dislop.com/#rule-slide-weak-topic-title

## What It Catches
- EN: Content-heavy slide uses a generic topic label (`Overview`, `Background`, `背景`) instead of stating its takeaway.
- ZH: 正文密集的幻灯片使用`背景/概述/总结`等空泛名词做标题，未直接亮出本页结论。

## Deletion Test
- EN: Replace `Overview` with the one-sentence finding the audience should remember from this slide.
- ZH: 把`项目背景/数据概述`替换为听众看完本页应记住的一句具体结论。

## CLI status (v1.3.8)
- EN example: file check (.pptx), semantic, needs a model · prompt rule `en/modality/slide-deck/vague-slide-headline` · `npx --yes dislop check deck.pptx --pack en/modality/slide-deck --engine byok`
- ZH example: file check (.pptx), semantic, needs a model · prompt rule `zh/modality/slide-deck/vague-slide-headline` · `npx --yes dislop check deck.pptx --pack zh/modality/slide-deck --engine byok`

## Exemplar (Reference Data)

```text
bad:  Title: 'Background' (The slide reports that shoppers abandoned 38% of carts on mobile Safari.)
trap: Title: 'Mobile Safari accounts for 38% of all abandoned carts'
good: Title: 'Shoppers abandoned 38% of carts on mobile Safari'
```
