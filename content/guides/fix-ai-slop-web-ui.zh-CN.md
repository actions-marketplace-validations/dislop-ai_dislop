---
slug: "fix-ai-slop-web-ui"
lang: "zh"
title: "修好 AI 生成网页里打不开的报告链接"
navTitle: "前端页面去 AI 味"
description: "用 dislop 区分 HTML 里的占位链接和缺失的报告文件。改完再用键盘打开报告，在手机上核对查询耗时。"
summary: "点“查看报告”却回到页首，先看链接指向哪里。把地址改成报告的实际路径。报告还没准备好，就先去掉这个入口。"
category: "前端与视觉"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 2
keywords: ["前端去 AI 味", "HTML 链接检查", "占位链接", "网页交互测试"]
relatedRules: ["ui-dead-control", "ui-ai-gradient"]
relatedGuides: ["what-is-ai-slop", "deslop-pptx-docx", "agent-cli-mcp-tutorial"]
sources: ["pbakaus-impeccable"]
faqs:
  - q: "报告文件没放进去，为什么工作台没报错？"
    a: "这个例子里的 # 占位链接能被工作台查出来。改完地址后，如果只在工作台打开 index.html，它看不到同一目录下有没有 report.html。请在本机用命令行检查路径。"
  - q: "渐变和圆角都要去掉吗？"
    a: "读得清就可以保留。如果渐变背景让数字的一部分看不清，先给数字加一块纯色底，再看效果。"
---

网页上写着“查询耗时 18 ms”。读者想核对这个数字，点“查看报告”却还在原页。

## 1. 复现打不开报告的问题

在空目录里新建 `index.html`，填入下面这行。用浏览器打开文件，点一下链接。

```html
<a href="#">查看报告</a>
```

这里的 [`#`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a) 指向本页顶部。在同一目录运行下面的命令，首次运行时可能会下载 dislop。

```bash
npx --yes dislop@1.3.8 check index.html --no-llm
```

第 1 行会报 `placeholder-dead-link`，命令退出码为 `1`。

## 2. 让链接指向报告文件

把 `index.html` 里的内容换成下面这行，再跑一次检查。

```html
<a href="./report.html">查看报告</a>
```

这次会报 `broken-local-link`，退出码还是 `1`。链接有了地址，文件还没放进去。把下面的示例存为同一目录下的 `report.html`。

```html
<h1>压测报告</h1><p>18 ms</p>
```

再查一次，示例的退出码变为 `0`。刷新 `index.html`，按 `Tab` 选中链接，再按回车。确认打开的是压测报告，里面写着 18 ms。

![示例查询耗时 18 ms，改好链接后可以查看压测报告。](demo:ui-slop)

## 3. 用键盘和手机试一遍

如果结果就在原页展开，可以用[按钮](https://www.w3.org/WAI/ARIA/apg/patterns/button/)。我们试了两个“显示结果”按钮，一个能展开结果，另一个没绑定任何操作。静态检查都通过了。让按钮获得焦点后，按回车或空格，看看结果有没有出现。

在手机上看一眼数字和单位。如果卡片层层嵌套，内边距把“ms”单独挤到下一行，先去掉一层外框，再看能否连着读完“18 ms”。
