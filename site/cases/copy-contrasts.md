---
content-type: reference-data
version: 1.3.8
---

# Editing examples

Each example starts with a draft (`bad`). The first edit (`trap`) shows how a rewrite can introduce another problem. Compare it with the revision (`good`).

## When the original wording matters

Repeating “the borrower” lets an archivist quote either clause on its own. Only the return deadline changes below.

```text
Original:
Section 1. The borrower shall return the original documents before the archive closes on the day of checkout.
Section 2. The borrower shall not lend the documents to anyone else.

Flawed edit:
Section 1. The borrower shall return the original documents promptly.
Section 2. The borrower shall not lend the documents to anyone else.

Keep both original clauses. “Promptly” drops the deadline.
```

```text
原稿：第一条 借阅人应当在当日闭馆前归还原件。第二条 借阅人不得将原件转借他人。
改过头：借阅人应及时归还原件，不得转借。
保留原稿：“及时”没有说明归还期限。两条分别写明借阅人，便于单独引用。
```

## Pack: `core`

### `unfilled-placeholder` (error)

Unfilled AI template placeholder or dummy copy.

```text
bad:  The Q3 settlement test covered 14 gateways. The report lists p95 latency as [insert p95 latency].
trap: Q3 settlement improved dramatically across 14 gateways.
good: The Q3 settlement test covered 14 gateways. The report gives no p95 latency figure.
```

### `chatbot-artifact` (error)

Unstripped chatbot wrapper sentence or AI search citation token.

```text
bad:  Certainly! Here is the revised rollout note: Cluster B migrates on November 24 at 02:00 UTC.
trap: Cluster B isn't just migrating — it's entering a new chapter on November 24 at 02:00 UTC.
good: Cluster B migrates on November 24 at 02:00 UTC.
```

### `markdown-leak` (error)

Raw Markdown syntax (`**bold**` or `## heading`) pasted unrendered into Word or PowerPoint.

```text
bad:  **Key Milestone**: Ship v0.2 parser before Friday.
trap: Key Milestone — a game-changing v0.2 parser ships Friday.
good: Key Milestone: Ship v0.2 parser before Friday.
```

### `ui-dead-control` (error)

Checks for empty links, placeholder destinations such as `#`, and buttons missing a label or an explanation for being disabled.

```text
bad:  <a href="#" class="btn">Download report</a>
trap: <button disabled class="btn">Download AI-Powered Insights</button>
good: <a href="./reports/report.pdf" class="btn">Download report (PDF)</a>
```

## Pack: `business-brief`

### `en-throat-clearing-opener` (warning)

Throat-clearing opener delays the concrete point.

```text
bad:  It is worth noting that CSV exports take up to 12 minutes for workspaces above 500,000 rows.
trap: CSV exports aren't instant — they're built for precision, taking up to 12 minutes.
good: CSV exports take up to 12 minutes for workspaces above 500,000 rows.
```

### `en-cliche-lexicon` (info)

Stock promotional phrase where a specific verb or measurement would carry more weight.

```text
bad:  Batch indexing is a game-changer that unlocks the full potential of our 40-million-row log archive, cutting query time from 19 seconds to 1.4 seconds.
trap: This isn't indexing. It's instant recall across 40 million rows.
good: Batch indexing cuts 40-million-row log queries from 19 seconds to 1.4 seconds.
```

### `zh-bureaucratic-padding` (warning)

Chinese bureaucratic buzzword or throat-clearing filler.

```text
bad:  值得注意的是，本次改造以工单分级为重要抓手，全面赋能一线客服团队形成服务闭环，将首响时间压缩至 45 秒内。
trap: 这不是一次工单改造，而是客服体验的底气：首响压缩至 45 秒内。
good: 工单分级后，一线客服首次回复用时缩短到 45 秒以内。
```

### `negation-pivot-frame` (warning)

Second-order `Not X, but Y` / `不是 A，而是 B` rhetorical pivot elevates an abstract slogan instead of stating a concrete fact.

```text
bad:  dislop 会标出本机路径、未填占位符和文字过多的幻灯片。这不是一款简单的文档检查工具，而是交付质量的底气。
trap: 工具已至。底气自生。交付无忧。
good: `dislop` 在发稿前标出本机路径泄露、未填占位符和超载幻灯片。
```

## Pack: `engineering-spec`

### `eng-pr-diff-parrot` (warning)

Generic AI PR summary parrots file changes without stating the concrete bug, constraint, or metric.

```text
bad:  本次 PR 旨在通过重构连接池管理逻辑进一步提升系统的稳定性与可维护性。
改动：重连分支在建立新连接前先关闭旧句柄，修复连接泄漏。
trap: 这不是一次普通的代码重构，而是连接池稳定性的底层重塑。
good: 修复连接泄漏：连接池重连时先关闭旧句柄，再建立新连接。
```

### `eng-shallow-root-cause` (warning)

Postmortem stops at 'human error' instead of identifying the missing system guardrail.

```text
bad:  事故记录：迁移脚本没有库名白名单和行数上限预检，一条误指向主库的删除语句直接执行。
根本原因：人为失误。
trap: 根本原因：值班人员风险意识有待进一步强化。
good: 根本原因：生产迁移脚本缺少库名白名单与行数上限预检，未拦截误指向主库的删除语句。
```

### `eng-vague-action-item` (info)

Wishful action item lacks a concrete target component, threshold, owner, or due date.

```text
bad:  事故记录：`checkout-api` 的 P99 延迟持续超过 400ms，值班群没有收到告警。该服务负责人为李工。
- [ ] 加强监控与告警。
trap: - [ ] 全面排查并持续跟进线上隐患。
good: - [ ] 李工：给 `checkout-api` 增加 P99 > 400ms 告警，并接入值班群。
```

## Pack: `regulated-comms`

### `reg-unsubstantiated-superlative` (warning)

Absolute or superlative claim creates legal/compliance exposure where scoped SLA terms belong.

```text
bad:  新同城双活备份方案提供绝对安全与永久零故障保障（SLA 99.95%），客户迁移零风险承诺。
trap: 新同城双活备份方案打造坚不可摧的行业标杆级防线（SLA 99.95%）。
good: 新同城双活备份方案的 SLA 为 99.95%。
```

### `reg-unanchored-multiplier` (warning)

Floating speedup or efficiency multiplier ('10x faster') omits the before/after baseline.

```text
bad:  接入新版流式批处理引擎后，对账单导出效率提升数倍。
trap: 接入新版流式批处理引擎后，对账单导出迎来质的飞跃。
good: 对账单导出已接入新版流式批处理引擎。
```

## Pack: `literary-essay`

### `zh-essay-moralizing-ending` (warning)

Moralizing summary formula flattens concrete scene observation at the end of a passage.

```text
bad:  傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。这或许就是慢工出细活在喧嚣时代真正的意义所在。
trap: 傍晚六点半，三枚铜齿轮泡进煤油皿。这不是修表，而是与时间的对话。
good: 傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。
```

### `en-essay-moralizing-ending` (warning)

Formulaic wistful conclusion tells the reader what to feel instead of ending on the scene.

```text
bad:  At 6:15 a.m., the ferry deck smelled of wet rope and diesel. Ultimately, this reminds us that departures are always quieter than arrivals.
trap: Wet rope. Cold diesel. Quiet departures at 6:15 a.m.
good: At 6:15 a.m., the ferry deck smelled of wet rope and diesel.
```

### `literary-negation-pivot` (warning)

Formulaic `Not X, but Y` / `不是 A，而是 B` aphorism interrupts narrative texture.

```text
bad:  老周退休那天把用了二十年的旧刨子收进樟木箱底。那把刨子不是工具，而是手艺人的尊严。
trap: 一把旧刨子。半生木工活。满手老茧。
good: 老周退休那天把用了二十年的旧刨子收进了樟木箱底。
```

### `excessive-em-dash-density` (info)

High em-dash (`—` / `——`) frequency creates breathless LLM parenthetical rhythm.

```text
bad:  The station clock — brass-rimmed — stopped at 4:10 — right before the snow — while three passengers — coats buttoned — waited outside.
trap: Brass clock. 4:10 sharp. Snow falling. Three passengers waiting.
good: The brass-rimmed station clock stopped at 4:10, right before the snow, while three passengers waited outside in buttoned coats.
```

## Pack: `deck-and-ui`

### `slide-word-wall` (warning)

The default workbench preset flags slides with more than 120 Latin words or 280 Chinese characters.

```text
bad:  Slide 3 packs 215 words of full-sentence prose explaining migration history, rollback scripts, staffing, and Q4 SLA targets.
trap: Slide 3 shrinks body font to 9pt so all 215 words fit inside one rounded box.
good: Slide 3 keeps one headline and short rows for migration, rollback, staffing, and Q4 SLA targets; the full prose moves to speaker notes.
```

### `slide-bullet-overload` (warning)

Slide contains more than 6 bullet items (`maxSlideBullets`), fragmenting visual hierarchy.

```text
bad:  Slide lists 9 separate top-level bullets covering pricing, onboarding, compliance, SLA, and billing.
trap: Slide wraps 9 bullets into 9 tiny pill badges.
good: Split into two slides, commercial terms (pricing, billing, SLA) and rollout (onboarding, compliance), each with a short list.
```

### `slide-autofit-shrink` (warning)

PowerPoint recorded an autofit scale below 80% (`fontScale < 80000`). Check the text at presentation size.

```text
bad:  <a:normAutofit fontScale="62500" lnSpcReduction="20000"/> on body placeholder
trap: Manually hardcode 10pt font so `normAutofit` disappears while text stays illegible.
good: <a:noAutofit/> on the body placeholder, with the copy trimmed so it fits at full size and full line spacing
```

### `slide-weak-topic-title` (info)

Content-heavy slide uses a generic topic label (`Overview`, `Background`, `背景`) instead of stating its takeaway.

```text
bad:  Title: 'Background' (The slide reports that shoppers abandoned 38% of carts on mobile Safari.)
trap: Title: 'Mobile Safari accounts for 38% of all abandoned carts'
good: Title: 'Shoppers abandoned 38% of carts on mobile Safari'
```

The original percentage uses all carts on mobile Safari as its denominator. The flawed edit uses abandoned carts across all browsers. Both titles keep the number 38%, so check what it measures even when `dislop verify` passes.

## Pack: `executive-deck`

### `slide-process-not-finding-title` (warning)

Topic-label headline names the work done ('Analysis of X') instead of stating the finding.

```text
bad:  ## 关于三季度新客首周流失率（34% 降至 19%）的分析汇报
trap: ## 重塑新客留存增长飞轮
good: ## 三季度新客首周流失率从 34% 降至 19%
```

### `pptx-layout-monotony` (info)

Four or more consecutive slides repeat the exact same plain text-box skeleton without tables, charts, or visual variation.

```text
bad:  Slides 2–5 all use identical 'Title + 4 plain bullets' boxes with zero tables, charts, or diagrams.
trap: Slides 2–5 keep the exact same 4 bullets per slide and add decorative stock icons.
good: Slides 2–5 vary the layout: one keeps the bullet list, and the others present the same points as a table, a chart, or a diagram.
```

## Positive Structural Specimens (Draft `dislop.voice/1`)

### Positive Skeleton `S1-decision-ledger` (zh)

```text
本次压测覆盖 14 个支付网关，p95 结算耗时为 180 ms，高于 150 ms 目标值。瓶颈集中在跨区证书校验（占单次耗时 41%），仅扩容下游数据库连接池无法缓解；下周先在华东节点启用本地 OCSP 缓存，再复测 72 小时。
```

Notes: 首句直接给样本口径、实测值与目标差距; 第二句指出根因占比并否定无效方案，不含空洞修饰; 尾句落到具体动作与复测窗口，无升华口号.

### How the export works (`S2-mechanism-teardown`)

```text
The export worker used to read the entire table into memory before writing the first row. It now reads 1,000 rows at a time and writes each batch to the CSV file before fetching the next one. We haven’t timed the new worker yet.
```

The batch size explains what changed. Without timings from both versions, the writer has no basis for a speed claim.
