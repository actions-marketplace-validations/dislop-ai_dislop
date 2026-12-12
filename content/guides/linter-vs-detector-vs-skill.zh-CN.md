---
slug: "linter-vs-detector-vs-skill"
lang: "zh"
title: "去 AI 味工具对比：检查器、AI 检测器与写作 Skill"
navTitle: "去 AI 味工具对比"
description: "用同一份更新说明比较三类工具的用途。跟着示例运行 dislop，看看哪一行会让 CI 失败，哪一处改动由编辑决定。"
summary: "想知道稿子里哪一行值得改，可以用检查器。希望模型照着团队以往的更新说明写初稿，可以把样稿放进写作 Skill。AI 检测器估计一段文字是否由模型生成，单凭分数决定不了哪句该删。"
category: "选型与基准"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 3
keywords: ["去 AI 味工具对比", "AI 文本检测器", "写作 Skill", "Vale", "dislop"]
relatedRules: ["chatbot-artifact", "ui-dead-control"]
relatedGuides: ["what-is-ai-slop", "remove-ai-slop-writing", "agent-cli-mcp-tutorial"]
sources: ["agentskills-spec", "vale-cli", "fast-detect-gpt", "binoculars-detector"]
faqs:
  - q: "写作 Skill 也能调用检查器吗？"
    a: "可以，前提是 Agent 有权限执行命令。Skill 可以附带脚本，也可以写明如何调用检查器。要确认这次是否真的查了稿，可以在运行记录里找文件名和退出码。"
  - q: "团队已经用了 Vale，还要换成 dislop 吗？"
    a: "现有规则够用就继续用 Vale。可以找一份出过错的更新说明，分别跑一次，看看 dislop 能否找出原有规则漏掉的问题，再决定是否加一道检查。"
  - q: "网页用了渐变色或一排圆角标签，CI 就会失败吗？"
    a: "我们用 dislop 1.3.8 分别检查了一个紫粉渐变和四个圆角标签。两次都只收到编辑建议，即使加了 --fail-on warning，退出码也都是 0。同样的检查遇到占位链接则可能失败。"
---

## 1. 按手头的任务选工具

| 要解决的问题 | 可以怎么做 |
|---|---|
| 让新稿沿用团队写更新说明的习惯 | 在[写作 Skill](https://agentskills.io/specification) 里放一篇已发布的样稿，要求模型先写实测变化。 |
| 统一产品名称的写法 | 用 [Vale](https://github.com/vale-cli/vale) 检查团队词表里的术语。 |
| 找出误贴进更新说明的聊天寒暄 | 用 dislop 检查文件，查看行号和命中的规则。 |
| 研究一段文字是否可能由模型生成 | 先看检测器如何定义分数，再解读结果。 |

## 2. 怎么看 AI 检测分数

[Fast-DetectGPT](https://github.com/baoguangsheng/fast-detect-gpt) 的示例给出一个估算概率。[Binoculars](https://github.com/ahans30/Binoculars) 则把分数与阈值比较，再给文本分类。把这两个分数都读成百分比会造成误解。

同一句寒暄，误贴进更新说明就该删，引用客服对话原文时却可能需要保留。编辑要看这句话在文中起什么作用。

## 3. 实测一份更新说明

把下面两行保存为 `draft.md`。

```text
好的，以下是为您整理的草稿。
值得注意的是，p95 延迟降到了 14 ms。
```

[安装 dislop](https://dislop.com/zh/#surfaces) 后，在文件所在目录运行下面的命令。检查在本机完成，不会改动原稿。

```bash
dislop check draft.md --no-llm --fail-on warning
```

在 dislop 1.3.8 中，第 1 行的寒暄触发 `chatbot-artifact` 错误，退出码为 `1`，运行这条命令的 CI 步骤会失败。第 2 行的句首套话触发 `throat-clearing`，只给编辑建议。

保留原稿，只把第 2 行复制到 `revised.md`，再运行 `dislop check revised.md --no-llm --fail-on warning`。退出码变成 `0`，建议还在。加上 `--fail-on warning` 会让警告级别的硬伤也触发失败，编辑建议仍由你决定是否采纳。

删去套话后，剩下“p95 延迟降到了 14 ms。”试着在 `revised.md` 里故意把这句写成“p95 延迟降到了 41 ms。”单独检查改稿，退出码仍是 `0`。这时可以对照原稿查数字。

```bash
dislop verify draft.md revised.md
```

这次退出码为 `1`，提示原稿中的 `14` 消失了。哪个数字正确，还得查测试报告。

检查网页可以对自己的 HTML 文件运行 `dislop check index.html --no-llm --fail-on warning`。下载链接只写了 `href="#"` 又没绑定点击事件时，检查会报错。补上地址后，点开链接确认能下载到正确的报告。
