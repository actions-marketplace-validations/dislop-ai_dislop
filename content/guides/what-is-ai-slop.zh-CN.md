---
slug: "what-is-ai-slop"
lang: "zh"
title: "AI slop 是什么？低质 AI 内容和“AI 味”的区别"
navTitle: "什么是 AI 味"
description: "AI slop 指用 AI 生成的低质量内容。用一份少了关键数字的报告试查，看看为什么两版改稿都没触发规则，却只有一版说清了事实。"
summary: "AI slop 指用 AI 生成的低质量内容，常常成批发布。比如一篇号称列出末班车时间的乘车攻略，通篇都在夸交通便利，却没写几点发车。读者能看出它缺了什么，单凭文风判断不了谁写的。"
category: "基础识别"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 3
keywords: ["AI slop 是什么", "AI slop 中文意思", "AI 味", "低质量 AI 内容", "AI slop 例子"]
relatedRules: ["chatbot-artifact", "zh-bureaucratic-padding", "negation-pivot-frame", "ui-ai-gradient", "slide-word-wall"]
relatedGuides: ["remove-ai-slop-writing", "fix-ai-slop-web-ui", "deslop-pptx-docx"]
sources: []
faqs:
  - q: "用过 AI 的文章都算 AI slop 吗？"
    a: "不一定。用 AI 把时刻表整理成乘车指南，再对照运营方的公告核实车次、方向和日期，照样能帮读者赶上末班车。"
  - q: "看到“值得注意的是”能认定文章是 AI 写的吗？"
    a: "不能，人也会这样写。试着删掉这几个字，如果后面的提醒依然清楚，就可以直接写提醒。"
  - q: "工作台能核实文章里的事实吗？"
    a: "不能。它能标出没填地址的链接。补上网址后，还得点进去，确认原文支持你的说法。"
---

[在工作台试查一份报告](https://dislop.com/zh/#try=unfilled-placeholder)。两版改稿都没触发规则，其中一版却凭空多了个好消息。

## 1. “AI 味”和低质量有什么区别

说一段话有“AI 味”，可能只是觉得句式太整齐，读着像套话。判断一篇乘车攻略有没有用，可以先查时刻表。比如它列了末班车时间，却把去程和回程弄反了。哪怕文字很自然，照着走也会误车。

[韦氏词典](https://www.merriam-webster.com/dictionary/slop)给 slop 的释义里提到，这类低质内容往往是批量生成的。[Simon Willison](https://simonwillison.net/2024/May/8/slop/) 则谈到收件人的感受。如果发件人连 AI 写了什么都没看就转发给你，核实内容的活儿就落到了你头上。

图片和视频也可能有同样的问题。比如一批 AI 生成的景点短视频，地名换了，画面里却始终是同一座虚构的古桥。

## 2. 拿到一份稿子，先查读者要用的信息

| 示例 | 怎么查 |
|---|---|
| 周报说客服回复时间减半 | 找到改动前后的用时，核对两次算的都是首次回复。 |
| 网页写着“下载完整报告” | 点开链接，看能否拿到报告，还是又回到了原来那一页。 |
| PPT 上写“销量翻番” | 看图上能否找到比较的两段时间和各自的销量。 |

下面的导出说明里，工作区超过 500,000 行时，导出 CSV 最长要 12 分钟。把“最长”删掉，就像每次都得等足 12 分钟。把行数限制删掉，又会让人以为所有工作区都适用。

![对照两版导出说明，确认最长 12 分钟的限制仍然只适用于超过 500,000 行的工作区。](demo:workbench-live)

## 3. 在工作台试查一份缺了数字的报告

[打开 dislop 工作台里的示例](https://dislop.com/zh/#try=unfilled-placeholder)。原稿写了第三季度清分覆盖 14 条通道，延迟数据却还没填。工作台会把这个空缺标为硬伤。

点“改过头”，结果显示“未命中规则”。空缺消失了，句子却变成了“第三季度清分在 14 条通道上表现大幅提升”。原稿里没有能证明表现提升的数据。

再点“改后”，仍然没有命中规则。这版保留了 14 条通道，明说延迟数据暂缺。读者知道报告还缺什么，可以去找原始记录。

要[检查自己的稿子](https://dislop.com/zh/#workbench)，选“我的草稿”，粘贴一段文字即可。浏览器本地检查免费，无需登录，不上传稿件。改完请对照原稿复核。

## 4. 研究能说明什么

[Kobak 等人](https://arxiv.org/html/2406.07016v5)分析了 PubMed 收录的 1,500 多万篇英文论文摘要的用词变化，估计在 2024 年的样本中，至少 13.5% 的摘要经过大语言模型处理。这个比例无法说明多少摘要质量差，研究者也明确说过，这种方法无法识别哪篇摘要用过模型。

## 参考出处

- [韦氏词典对 slop 的释义](https://www.merriam-webster.com/dictionary/slop)
- [Simon Willison 谈未经审阅就发给他人的 AI 内容](https://simonwillison.net/2024/May/8/slop/)
- [Kobak 等人对生物医学论文摘要用词变化的研究](https://arxiv.org/html/2406.07016v5)
