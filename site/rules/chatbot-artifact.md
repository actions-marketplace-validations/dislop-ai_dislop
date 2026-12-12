---
content-type: reference-data
ruleId: chatbot-artifact
pack: core
tier: invariant
severity: error
family: hygiene/chat-residue
---

# Rule: `chatbot-artifact`

- Workbench preset: [`core`](/packs/core.md) · Tier: `invariant` · Severity: `error`
- Modalities: `markdown, text, html, jsx, docx, pptx, pdf`
- Human page: https://dislop.com/rules/chatbot-artifact/ · Workbench anchor: https://dislop.com/#rule-chatbot-artifact

## What It Catches
- EN: Unstripped chatbot wrapper sentence or AI search citation token.
- ZH: 残留未清理的 AI 对话寒暄壳或检索引用内部标记。

## Deletion Test
- EN: Remove the greeting or leftover citation code. Check where the first factual sentence starts.
- ZH: 删掉开头的寒暄或残留的引用标记，保留紧接着的正文。

## CLI status (v1.3.8)
- EN example: deterministic · `en/core/artifact-qa/chatbot-artifact` (Defect, error) · `npx --yes dislop check draft.md --pack en/core/artifact-qa --no-llm`
- ZH example: deterministic · `zh/core/artifact-qa/chatbot-artifact` (Defect, error) · `npx --yes dislop check draft.md --pack zh/core/artifact-qa --no-llm`

## Exemplar (Reference Data)

```text
bad:  Certainly! Here is the revised rollout note: Cluster B migrates on November 24 at 02:00 UTC.
trap: Cluster B isn't just migrating — it's entering a new chapter on November 24 at 02:00 UTC.
good: Cluster B migrates on November 24 at 02:00 UTC.
```
