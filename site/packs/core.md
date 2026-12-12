---
content-type: reference-data
pack: core
tier: invariant
version: 0.3.0
---

# Workbench preset: `core` — AI Delivery Artifacts

This file describes a **browser-workbench preset**, a scenario grouping of rules used by the dislop.com workbench. It is not a v1.3.8 CLI pack: `dislop check --pack` accepts only the 17 built-in packs listed at https://dislop.com/rules/. Each rule below states what the v1.3.8 CLI does with its example.

本文件描述的是**浏览器工作台场景预设**，即 dislop.com 工作台按场景归组的规则，不是 v1.3.8 命令行规则包：`dislop check --pack` 只接受 https://dislop.com/zh/rules/ 列出的 17 个内置规则包。下面每条规则都写明了 v1.3.8 命令行对其示例的实际处理。

> Clear AI-generation artifacts enabled in every preset: stray chatbot greetings, unfilled placeholders, raw Markdown pasted into Word/PowerPoint, and dead placeholder links/buttons in generated UI.

所有规则包默认开启的明显 AI 残留硬伤：留在正文里的 AI 寒暄、未填占位符、贴进 Word/PPT 没渲染的裸 Markdown，以及 AI 网页里的空链接与假按钮。

## `unfilled-placeholder`
- Tier: `invariant` · Severity: `error` · Family: `hygiene/placeholder`
- Modalities: `markdown, text, html, jsx, svg, docx, pptx, pdf`
- EN: Unfilled AI template placeholder or dummy copy.
- ZH: 存在未替换的模板占位符或测试假文。
- Deletion Test (EN): Supply the real value before sending, or delete the unfinished line instead of leaving a bracketed marker.
- Deletion Test (ZH): 发稿前填入真实信息，或者直接删掉这一句，不要留括号占位。
- CLI (v1.3.8): EN deterministic · `en/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack en/core/artifact-qa --no-llm`; ZH deterministic · `zh/core/artifact-qa/unfilled-placeholder` (Defect, error) · `npx --yes dislop check draft.md --pack zh/core/artifact-qa --no-llm`

```text
bad:  The Q3 settlement test covered 14 gateways. The report lists p95 latency as [insert p95 latency].
trap: Q3 settlement improved dramatically across 14 gateways.
good: The Q3 settlement test covered 14 gateways. The report gives no p95 latency figure.
```

Atomic card: [unfilled-placeholder.md](../rules/unfilled-placeholder.md)

## `chatbot-artifact`
- Tier: `invariant` · Severity: `error` · Family: `hygiene/chat-residue`
- Modalities: `markdown, text, html, jsx, docx, pptx, pdf`
- EN: Unstripped chatbot wrapper sentence or AI search citation token.
- ZH: 残留未清理的 AI 对话寒暄壳或检索引用内部标记。
- Deletion Test (EN): Delete the conversational wrapper or internal citation token completely; start at the actual subject.
- Deletion Test (ZH): 直接删掉对话寒暄句或内部引用残迹，正文从实际内容开始。
- CLI (v1.3.8): EN deterministic · `en/core/artifact-qa/chatbot-artifact` (Defect, error) · `npx --yes dislop check draft.md --pack en/core/artifact-qa --no-llm`; ZH deterministic · `zh/core/artifact-qa/chatbot-artifact` (Defect, error) · `npx --yes dislop check draft.md --pack zh/core/artifact-qa --no-llm`

```text
bad:  Certainly! Here is the revised rollout note: Cluster B migrates on November 24 at 02:00 UTC.
trap: Cluster B isn't just migrating — it's entering a new chapter on November 24 at 02:00 UTC.
good: Cluster B migrates on November 24 at 02:00 UTC.
```

Atomic card: [chatbot-artifact.md](../rules/chatbot-artifact.md)

## `markdown-leak`
- Tier: `invariant` · Severity: `error` · Family: `hygiene/markdown-leak`
- Modalities: `docx, pptx, pdf`
- EN: Raw Markdown syntax (`**bold**` or `## heading`) pasted unrendered into Word or PowerPoint.
- ZH: Word 或 PowerPoint 文本中残留未渲染的原始 Markdown 标记（如 `**加粗**` 或 `## 标题`）。
- Deletion Test (EN): Convert the raw asterisks or hash marks into native Word/PowerPoint formatting.
- Deletion Test (ZH): 去掉原始星号或井号，改用 Word/PowerPoint 原生样式或加粗格式。
- CLI (v1.3.8): EN and ZH examples file check (.docx) · `common/core/artifact-qa/raw-markdown-leak` (Defect, error) · `npx --yes dislop check report.docx --pack common/core/artifact-qa --no-llm`

```text
bad:  **Key Milestone**: Ship v0.2 parser before Friday.
trap: Key Milestone — a game-changing v0.2 parser ships Friday.
good: Key Milestone: Ship v0.2 parser before Friday.
```

Atomic card: [markdown-leak.md](../rules/markdown-leak.md)

## `ui-dead-control`
- Tier: `invariant` · Severity: `error` · Family: `ui/dead-control`
- Modalities: `html, jsx`
- EN: Placeholder `href="#"` link, empty button, or unexplained disabled button typical of generated UI mockups.
- ZH: AI 生成网页常见的空跳转链接（`href="#"`）、空按钮或未说明原因的占位禁用按钮。
- Deletion Test (EN): Wire the control to a real destination, explain why it is disabled via `title`/`aria-describedby`, or remove the fake button.
- Deletion Test (ZH): 接上真实链接或交互，或者说明禁用原因；没做的功能直接删掉按钮。
- CLI (v1.3.8): EN and ZH examples deterministic · `common/core/artifact-qa/placeholder-dead-link` (Defect, error) · `npx --yes dislop check page.html --pack common/core/artifact-qa --no-llm`

```text
bad:  <a href="#" class="btn">Download report</a>
trap: <button disabled class="btn">Download AI-Powered Insights</button>
good: <a href="./reports/report.pdf" class="btn">Download report (PDF)</a>
```

Atomic card: [ui-dead-control.md](../rules/ui-dead-control.md)
