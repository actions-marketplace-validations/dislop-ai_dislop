---
content-type: reference-data
ruleId: slide-bullet-overload
pack: deck-and-ui
tier: taste
severity: warning
family: deck/density
---

# Rule: `slide-bullet-overload`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `warning`
- Modalities: `pptx`
- Human page: https://dislop.com/rules/slide-bullet-overload/ · Workbench anchor: https://dislop.com/#rule-slide-bullet-overload

## What It Catches
- EN: Slide contains more than 6 bullet items (`maxSlideBullets`), fragmenting visual hierarchy.
- ZH: 单页幻灯片项目符号超过 6 条（`maxSlideBullets`），视觉层级碎裂。

## Deletion Test
- EN: Group related bullets into 2–3 structured columns or split across two slides.
- ZH: 将零散条目归并为 2–3 组结构化分栏，或拆分为两页演示。

## CLI status (v1.3.3)
- EN and ZH examples: file check (.pptx) · `common/modality/slide-deck/slide-bullet-overload` (Suggestion, moderate) · `npx --yes dislop check deck.pptx --pack common/modality/slide-deck --no-llm`

## Exemplar (Reference Data)

```text
bad:  Slide lists 9 separate top-level bullets covering pricing, onboarding, compliance, SLA, and billing.
trap: Slide wraps 9 bullets into 9 tiny pill badges.
good: Split into two slides, commercial terms (pricing, billing, SLA) and rollout (onboarding, compliance), each with a short list.
```
