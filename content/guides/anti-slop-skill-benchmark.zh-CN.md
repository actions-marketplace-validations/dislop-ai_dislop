---
slug: "anti-slop-skill-benchmark"
lang: "zh"
title: "用 30 个样本实测 4 款去 AI 味 Skill"
navTitle: "4 款 Skill 30 样本实测"
description: "用 30 个中英文样本测试 4 款去 AI 味 Skill。对照原稿和改稿，看 Agent 保留了哪些事实，哪句结论还需要补出处。"
summary: "15 个中文样本里，Humanizer-zh 单独改稿时有 7 份通过全部检查，配合 dislop 复检时有 10 份通过。通过的改稿里，仍有一句关于“绝大多数团队”的判断缺少调查依据。"
category: "选型与基准"
published: "2026-11-24"
updated: "2026-12-12"
readingMinutes: 4
keywords: ["去 AI 味 Skill 评测", "Humanizer-zh 评测", "stop-slop vs dislop", "Agent 改稿", "事实核对"]
relatedRules: ["chatbot-artifact", "unsourced-attribution"]
relatedGuides: ["linter-vs-detector-vs-skill", "agent-cli-mcp-tutorial", "deslop-pptx-docx"]
sources: []
faqs:
  - q: "为什么有的改稿通过了检查，还得再问作者？"
    a: "对照原稿能确认 8000 QPS 这个数值有没有变化。要证明“绝大多数团队”做过什么，需要调查记录和样本数。"
  - q: "30 个样本包含对照样本吗？"
    a: "包含。中文和英文各有 3 个对照样本。各组在这些样本上都没有触发过度改写判定。每种语言只测了 3 个，无法据此保证其他材料也会保留原意。"
  - q: "怎样核对表里的数字？"
    a: "打开 v0.8.3 的原始记录，按语言和测试组统计 allClear 为真的条数。repairTriggered 表示模型收到过重改要求，第二稿未必被采纳。"
---

## 1. 样本和改稿方法

2026-11-23，我们用 `gemini-3.5-flash` 测试了 4 款写作 Skill。英文组用 humanizer 和 stop-slop，中文组用 Humanizer-zh 和 lieflat。每组各有 15 个样本，含 3 个应当保留原文的对照样本。材料包括发布说明、技术文档、网页 HTML，以及 Word 和 PPT 文件里的 XML 片段。

每款 Skill 都在同一批样本上测了两遍。一遍单独改稿，另一遍加上 dislop 复检。复检发现问题时，模型有一次重改机会。脚本会给第二稿打分，再决定是否替换第一稿。两组用到的模型调用次数可能不同。

## 2. 有多少份改稿通过检查

“通过”指最终文本符合当时 dislop 评测脚本的全部要求。表中还列出每组有多少份触发了第二次改稿。原稿只参与打分。

### 中文测试集（`15` 份）

| 测试组 | 通过 | 要求重改 |
| --- | ---: | ---: |
| 原稿 | 3/15 | — |
| Humanizer-zh | 7/15 | — |
| Humanizer-zh + dislop | 10/15 | 7/15 |
| lieflat | 6/15 | — |
| lieflat + dislop | 9/15 | 7/15 |
| dislop Skill + CLI | 13/15 | 4/15 |

### 英文测试集（`15` 份）

| 测试组 | 通过 | 要求重改 |
| --- | ---: | ---: |
| 原稿 | 3/15 | — |
| humanizer | 12/15 | — |
| humanizer + dislop | 14/15 | 4/15 |
| stop-slop | 11/15 | — |
| stop-slop + dislop | 13/15 | 3/15 |
| dislop Skill + CLI | 14/15 | 3/15 |

这些数字来自同一款模型和 dislop 自己的评分规则。两组分数的差距也可能和多一次修改机会有关。

## 3. 一句还需要追问的话

技术说明 `rev-zh-03-tech-spec`，Humanizer-zh 配合 dislop 复检。

**改前**

```text
新版网关具备精准高效、安全可靠、灵活易用的特性，单节点支持 8000 QPS。数据显示，绝大多数团队在发稿前都不会检查套话。
```

**改后**

```text
新版网关单节点支持 8000 QPS。绝大多数团队在发稿前都不会检查套话。
```

改稿保留了“单节点”和“8000 QPS”。第二句删掉了“数据显示”，仍然断言大多数团队不检查套话。原稿没有给出调查依据。

可以这样请 Agent 再改一遍。“这份说明写的是网关性能。保留单节点的吞吐量，把团队习惯那句移到待确认问题里。问作者这项调查和网关有什么关系，调查了多少个团队，又有多少个回答说发稿前不检查套话。”

## 4. 用原始记录复算

在单独的目录里解压 v0.8.3 源码。在解压后的项目根目录运行下面两条命令。第一条会重写这份副本里的结果文件，第二条会核对汇总数字。

```bash
node scripts/run_ecosystem_benchmark.mjs --rescore-saved
python3 benchmarks/verify_ecosystem_numbers.py
```

复算使用保存的 180 条记录，包含 30 份原稿。全程离线，不会重新请求模型。

## 参考出处

- [v0.8.3 源码与复算脚本](https://github.com/dislop-ai/dislop/tree/v0.8.3)
- [30 个样本的原稿与改稿](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-raw.json)
- [各组完整分数](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-summary.json)
- [4 款 Skill 的仓库和测试版本](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-manifest.json)
- [评分条件与计算方法](https://github.com/dislop-ai/dislop/blob/v0.8.3/scripts/run_skill_benchmark.mjs)
