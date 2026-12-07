---
content-type: reference-data
ruleId: ui-pill-soup
pack: deck-and-ui
tier: taste
severity: warning
family: ui/slop-chrome
---

# Rule: `ui-pill-soup`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `warning`
- Modalities: `html, jsx`
- Human page: https://dislop.com/rules/ui-pill-soup/ · Workbench anchor: https://dislop.com/#rule-ui-pill-soup

## What It Catches
- EN: Excessive `rounded-full` / `999px` text pills (> 6 per view) turn interface metadata into badge soup.
- ZH: 单视图堆砌超过 6 个胶囊圆角文字标签（`rounded-full` / `999px`），导致视觉噪音泛滥。

## Deletion Test
- EN: Render metadata as plain tabular text separated by middots (`·`) or hairlines; save one high-contrast label for actionable status.
- ZH: 将常规元数据改为用间隔号（`·`）或细线分隔的纯文本，仅对需要干预的异常状态保留单枚强调标记。

## CLI status (v1.3.6)
- EN and ZH examples: deterministic · `common/modality/web-ui/pill-badge-soup` (Suggestion, moderate) · `npx --yes dislop check page.html --pack common/modality/web-ui --no-llm`

## Exemplar (Reference Data)

```text
bad:  <div class="card"><span class="rounded-full px-2">Active</span><span class="rounded-full px-2">v2.4</span><span class="rounded-full px-2">US-West</span><span class="rounded-full px-2">SOC2</span><span class="rounded-full px-2">Fast</span><span class="rounded-full px-2">AI</span><span class="rounded-full px-2">Pro</span><span class="rounded-full px-2">Verified</span></div>
trap: <div class="card"><span class="rounded-md">✅ Active</span><span class="rounded-md">🌎 US-West</span><span class="rounded-md">🔒 SOC2</span><span class="rounded-md">⚡ Fast</span></div>
good: <div class="card"><p class="meta">v2.4 · US-West · SOC2</p><span class="status">Active</span></div>
```
