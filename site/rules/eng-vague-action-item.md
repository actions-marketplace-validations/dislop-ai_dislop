---
content-type: reference-data
ruleId: eng-vague-action-item
pack: engineering-spec
tier: taste
severity: info
family: evidence/actionability
---

# Rule: `eng-vague-action-item`

- Workbench preset: [`engineering-spec`](/packs/engineering-spec.md) · Tier: `taste` · Severity: `info`
- Modalities: `markdown, text, docx`
- Human page: https://dislop.com/rules/eng-vague-action-item/ · Workbench anchor: https://dislop.com/#rule-eng-vague-action-item

## What It Catches
- EN: Wishful action item lacks a concrete target component, threshold, owner, or due date.
- ZH: 许愿式改进项（如`加强监控``提高警惕`）缺少具体模块、阈值、负责人或截止时间，无法验收。

## Deletion Test
- EN: Rewrite as a binary-verifiable ticket: which service, what threshold or test case, who owns it, and by what date.
- ZH: 改成可验收的具体动作：给哪个服务加什么阈值告警或单测、谁负责、哪天上线。

## CLI status (v1.3.8)
- EN example: semantic, needs a model · prompt rule `en/genre/tech-doc/vague-action-item` · `npx --yes dislop check draft.md --pack en/genre/tech-doc --engine byok`
- ZH example: semantic, needs a model · prompt rule `zh/genre/tech-doc/vague-action-item` · `npx --yes dislop check draft.md --pack zh/genre/tech-doc --engine byok`

## Exemplar (Reference Data)

```text
bad:  Incident notes: `checkout-api` p99 latency exceeded 400 ms for five minutes without triggering the alert owned by @payments-oncall.
- [ ] Add more monitoring.
trap: - [ ] Proactively strengthen observability across services.
good: - [ ] @payments-oncall: investigate why the alert did not fire when `checkout-api` p99 latency exceeded 400 ms for five minutes.
```

```text
bad:  事故记录：`checkout-api` 的 P99 延迟持续超过 400ms，值班群没有收到告警。该服务负责人为李工。
- [ ] 加强监控与告警。
trap: - [ ] 全面排查并持续跟进线上隐患。
good: - [ ] 李工：给 `checkout-api` 增加 P99 > 400ms 告警，并接入值班群。
```
