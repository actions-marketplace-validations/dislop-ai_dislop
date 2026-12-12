---
content-type: reference-data
ruleId: eng-pr-diff-parrot
pack: engineering-spec
tier: taste
severity: warning
family: frame/pr-wrapper
---

# Rule: `eng-pr-diff-parrot`

- Workbench preset: [`engineering-spec`](/packs/engineering-spec.md) · Tier: `taste` · Severity: `warning`
- Modalities: `markdown, text`
- Human page: https://dislop.com/rules/eng-pr-diff-parrot/ · Workbench anchor: https://dislop.com/#rule-eng-pr-diff-parrot

## What It Catches
- EN: Generic AI PR summary parrots file changes without stating the concrete bug, constraint, or metric.
- ZH: 空泛的 AI 提交摘要只重复`通过优化提升可维护性`，未说明具体修掉的缺陷、边界条件或单号。

## Deletion Test
- EN: Replace the wrapper sentence with why the change was needed, what breaks without it, and how it was verified.
- ZH: 删掉套话壳，直接写出关联问题单、改动前后的具体行为差异及验证方法。

## CLI status (v1.3.8)
- EN example: semantic, needs a model · prompt rule `en/genre/tech-doc/pr-diff-parrot` · `npx --yes dislop check draft.md --pack en/genre/tech-doc --engine byok`
- ZH example: semantic, needs a model · prompt rule `zh/genre/tech-doc/pr-diff-parrot` · `npx --yes dislop check draft.md --pack zh/genre/tech-doc --engine byok`

## Exemplar (Reference Data)

```text
bad:  This PR updates the retry middleware to ensure a more seamless and resilient developer experience.
Diff: cap exponential backoff at 8 seconds when the upstream service returns HTTP 503 (fixes #412).
trap: This isn't a minor retry tweak — it's rock-solid resilience.
good: This PR caps exponential backoff at 8 seconds when the upstream service returns HTTP 503. It fixes #412.
```

```text
bad:  本次 PR 旨在通过重构连接池管理逻辑进一步提升系统的稳定性与可维护性。
改动：重连分支在建立新连接前先关闭旧句柄，修复连接泄漏。
trap: 这不是一次普通的代码重构，而是连接池稳定性的底层重塑。
good: 修复连接泄漏：连接池重连时先关闭旧句柄，再建立新连接。
```
