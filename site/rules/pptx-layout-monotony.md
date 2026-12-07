---
content-type: reference-data
ruleId: pptx-layout-monotony
pack: executive-deck
tier: taste
severity: info
family: deck/cadence
---

# Rule: `pptx-layout-monotony`

- Workbench preset: [`executive-deck`](/packs/executive-deck.md) · Tier: `taste` · Severity: `info`
- Modalities: `pptx`
- Human page: https://dislop.com/rules/pptx-layout-monotony/ · Workbench anchor: https://dislop.com/#rule-pptx-layout-monotony

## What It Catches
- EN: Four or more consecutive slides repeat the exact same plain text-box skeleton without tables, charts, or visual variation.
- ZH: 连续 4 页及以上幻灯片重复完全相同的纯文字要点骨架（无表格、图表或版式变化），容易引发审阅疲劳。

## Deletion Test
- EN: Convert comparative bullet slides into a structured table, timeline, or metric chart to break monotonous pacing.
- ZH: 把其中对比或趋势类的要点页改成双栏对照表、流程图或数据图表，打破连页同版式。

## CLI status (v1.3.6)
- EN and ZH examples: file check (.pptx), semantic, needs a model · prompt rule `common/modality/slide-deck/repetitive-slide-skeleton` · `npx --yes dislop check deck.pptx --pack common/modality/slide-deck --engine byok`

## Exemplar (Reference Data)

```text
bad:  Slides 2–5 all use identical 'Title + 4 plain bullets' boxes with zero tables, charts, or diagrams.
trap: Slides 2–5 keep the exact same 4 bullets per slide and add decorative stock icons.
good: Slides 2–5 vary the layout: one keeps the bullet list, and the others present the same points as a table, a chart, or a diagram.
```
