---
content-type: reference-data
pack: regulated-comms
tier: taste
version: 0.6.0
---

# Workbench preset: `regulated-comms` — Public notices

This file describes a **browser-workbench preset**, a scenario grouping of rules used by the dislop.com workbench. It is not a v1.4.0 CLI pack: `dislop check --pack` accepts only the 17 built-in packs listed at https://dislop.com/rules/. Each rule below states what the v1.4.0 CLI does with its example.

本文件描述的是**浏览器工作台场景预设**，即 dislop.com 工作台按场景归组的规则，不是 v1.4.0 命令行规则包：`dislop check --pack` 只接受 https://dislop.com/zh/rules/ 列出的 17 个内置规则包。下面每条规则都写明了 v1.4.0 命令行对其示例的实际处理。

> Check what the comparison refers to when a notice says a process is faster. Keep the original deadlines and exceptions.

通知里提到“效率提升数倍”时，核对原文的比较依据。保留时限、适用条件和例外。

## `reg-unanchored-multiplier`
- Tier: `taste` · Severity: `warning` · Family: `evidence/baseline`
- Modalities: `markdown, text, html, docx, pptx`
- EN: Floating speedup or efficiency multiplier ('10x faster') omits the before/after baseline.
- ZH: 出现悬空的倍数宣称（如`10x faster``效率提升数倍`），句内未给出改动前后的具体基线数值。
- Deletion Test (EN): Either add the exact baseline ('from 18s to 1.8s on 10M rows') or remove the multiplier.
- Deletion Test (ZH): 补齐改动前后的实测对比基线（如`从 18 秒降到 1.8 秒`），无实测基线时直接删去倍数词。
- CLI (v1.4.0): EN deterministic · `en/genre/tech-doc/unanchored-multiplier` (Suggestion, strong) · `npx --yes dislop check draft.md --pack en/genre/tech-doc --no-llm`; ZH deterministic · `zh/genre/tech-doc/unanchored-multiplier` (Suggestion, strong) · `npx --yes dislop check draft.md --pack zh/genre/tech-doc --no-llm`

```text
bad:  接入新版流式批处理引擎后，对账单导出效率提升数倍。
good: 接入新版流式批处理引擎后，对账单改为按块流式导出，无需等待全表缓存在内存。
```

Atomic card: [reg-unanchored-multiplier.md](../rules/reg-unanchored-multiplier.md)
