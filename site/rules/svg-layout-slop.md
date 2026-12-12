---
content-type: reference-data
ruleId: svg-layout-slop
pack: deck-and-ui
tier: taste
severity: warning
family: graphic/svg-structure
---

# Rule: `svg-layout-slop`

- Workbench preset: [`deck-and-ui`](/packs/deck-and-ui.md) · Tier: `taste` · Severity: `warning`
- Modalities: `svg`
- Human page: https://dislop.com/rules/svg-layout-slop/ · [中文版](https://dislop.com/zh/rules/svg-layout-slop/) · Workbench anchor: https://dislop.com/#rule-svg-layout-slop

## What It Catches
- EN: SVG graphic has structural generation defects: missing `viewBox` on a large canvas, overlapping `<text>` coordinates, or >= 2 orphaned `<defs>` entries.
- ZH: SVG 平面图形存在生成式结构缺陷：大画布缺失 `viewBox`、文字坐标重叠或 `<defs>` 中残留 2 处及以上孤立未用定义。

## Deletion Test
- EN: Add an explicit `viewBox`, separate `<text>` coordinates cleanly, and delete unused gradients or filters from `<defs>`.
- ZH: 补齐显式 `viewBox`，拉开重叠文字坐标，并清理 `<defs>` 里未被引用的冗余渐变与滤镜。

## CLI status (v1.3.8)
- EN and ZH examples: deterministic · `common/modality/web-ui/svg-missing-viewbox` (Defect, warning) · `npx --yes dislop check figure.svg --pack common/modality/web-ui --no-llm`
- EN: For this 640 × 360 SVG, the warning alone returns `0` or `1` with `--fail-on warning`. Adding only `viewBox` clears the CLI warning. The workbench still flags the two labels at `(40, 50)` and `(42, 52)`. Move the second to `(40, 96)` and inspect the rendered file.
- ZH: 在这张 640 × 360 的图中，只有该警告时默认返回 `0`，加上 `--fail-on warning` 返回 `1`。仅补 `viewBox` 可以消除命令行警告。工作台仍会提示 `(40, 50)` 和 `(42, 52)` 的标签过近。把第二个标签移到 `(40, 96)` 后，再打开成图核实。

## Exemplar (Reference Data)

```text
bad:  <svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><text x="40" y="50">Step 1</text><text x="42" y="52">Step 2</text></svg>
trap: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360"><text x="40" y="50">Step 1</text><text x="42" y="52">Step 2</text></svg>
good: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360"><text x="40" y="50">Step 1</text><text x="40" y="96">Step 2</text></svg>
```
