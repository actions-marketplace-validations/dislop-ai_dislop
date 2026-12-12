---
content-type: reference-data
ruleId: literary-negation-pivot
pack: literary-essay
tier: taste
severity: warning
family: frame/negation-pivot
---

# Rule: `literary-negation-pivot`

- Workbench preset: [`literary-essay`](/packs/literary-essay.md) · Tier: `taste` · Severity: `warning`
- Modalities: `markdown, text, html, docx`
- Human page: https://dislop.com/rules/literary-negation-pivot/ · Workbench anchor: https://dislop.com/#rule-literary-negation-pivot

## What It Catches
- EN: Formulaic `Not X, but Y` / `不是 A，而是 B` aphorism interrupts narrative texture.
- ZH: 套路化`不是 A，而是 B`金句打断叙事质感。

## Deletion Test
- EN: Replace the abstract contrast with what the person actually did, said, or noticed.
- ZH: 删掉抽象对比金句，改写人物实际做出的动作或看到的细节。

## CLI status (v1.3.8)
- EN example: semantic, needs a model · prompt rule `en/core/prose/unprompted-negation` · `npx --yes dislop check draft.md --pack en/core/prose --engine byok`
- ZH example: semantic, needs a model · prompt rule `zh/core/prose/unprompted-negation` · `npx --yes dislop check draft.md --pack zh/core/prose --engine byok`

## Exemplar (Reference Data)

```text
bad:  His grandfather's beechwood plane, its iron sharpened down to half its original length, wasn't just a tool — it was a quiet testament to patience.
trap: Wood remembers. Hands speak.
good: The iron in his grandfather’s beechwood plane had been sharpened down to half its original length.
```

```text
bad:  老周退休那天把用了二十年的旧刨子收进樟木箱底。那把刨子不是工具，而是手艺人的尊严。
trap: 一把旧刨子。半生木工活。满手老茧。
good: 老周退休那天把用了二十年的旧刨子收进了樟木箱底。
```
