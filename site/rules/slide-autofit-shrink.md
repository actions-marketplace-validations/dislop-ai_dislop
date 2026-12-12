---
content-type: reference-data
ruleId: slide-autofit-shrink
pack: deck-and-ui
tier: taste
severity: warning
family: deck/density
---

# Rule: `slide-autofit-shrink`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `warning`
- Modalities: `pptx`
- Human page: https://dislop.com/rules/slide-autofit-shrink/ · Workbench anchor: https://dislop.com/#rule-slide-autofit-shrink

## What It Catches
- EN: PowerPoint recorded an autofit scale below 80% (`fontScale < 80000`). Check the text at presentation size.
- ZH: PowerPoint 把字号缩到了原来的 80% 以下（`fontScale < 80000`）。请在放映时检查能否看清。

## Deletion Test
- EN: Trim the overflowing copy or enlarge the text frame so body type renders at 100% scale.
- ZH: 精简溢出文案或调大文本框尺寸，使正文按 100% 原始字号清晰排布。

## CLI status (v1.3.8)
- EN and ZH examples: file check (.pptx) · `common/modality/slide-deck/slide-autofit-shrink` (Defect, warning) · `npx --yes dislop check deck.pptx --pack common/modality/slide-deck --no-llm`

## Exemplar (Reference Data)

```text
bad:  <a:normAutofit fontScale="62500" lnSpcReduction="20000"/> on body placeholder
trap: Manually hardcode 10pt font so `normAutofit` disappears while text stays illegible.
good: <a:noAutofit/> on the body placeholder, with the copy trimmed so it fits at full size and full line spacing
```
