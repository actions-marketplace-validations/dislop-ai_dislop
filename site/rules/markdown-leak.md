---
content-type: reference-data
ruleId: markdown-leak
pack: core
tier: invariant
severity: error
family: hygiene/markdown-leak
---

# Rule: `markdown-leak`

- Workbench preset: [`core`](/packs/core.md) · Tier: `invariant` · Severity: `error`
- Modalities: `docx, pptx, pdf`
- Human page: https://dislop.com/rules/markdown-leak/ · [中文版](https://dislop.com/zh/rules/markdown-leak/) · Workbench anchor: https://dislop.com/#rule-markdown-leak

## What It Catches
- EN: Raw Markdown syntax (`**bold**` or `## heading`) pasted unrendered into Word or PowerPoint.
- ZH: Word 或 PowerPoint 文本中残留未渲染的原始 Markdown 标记（如 `**加粗**` 或 `## 标题`）。

## Deletion Test
- EN: Convert the raw asterisks or hash marks into native Word/PowerPoint formatting.
- ZH: 去掉原始星号或井号，改用 Word/PowerPoint 原生样式或加粗格式。

## CLI status (v1.3.8)
- EN and ZH examples: file check (.docx) · `common/core/artifact-qa/raw-markdown-leak` (Defect, error) · `npx --yes dislop check report.docx --pack common/core/artifact-qa --no-llm`
- EN: In the DOCX and PPTX samples, `**Key Milestone**` in plain text triggers an error and returns `1`. Native bold without the asterisks returns `0`. Check that the deadline still says “before Friday”. Keep literal Markdown if it is the subject of a tutorial.
- ZH: 在 DOCX 和 PPTX 样本中，正文里的 `**核心节点**` 会触发错误，返回 `1`。改为原生加粗并去掉星号后返回 `0`。请核实“周五前”没有变成“周五”。写 Markdown 教程时可以有意保留星号。

## Exemplar (Reference Data)

```text
bad:  **Key Milestone**: Ship v0.2 parser before Friday.
trap: Key Milestone — a game-changing v0.2 parser ships Friday.
good: Key Milestone: Ship v0.2 parser before Friday.
```
