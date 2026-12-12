---
slug: "fix-ai-slop-web-ui"
lang: "zh"
title: "让 Agent 改好网页上的导出说明"
navTitle: "前端页面去 AI 味"
description: "把网页里的导出说明交给 Agent 修改，保留超过 500,000 行的适用条件和 12 分钟上限。支持邮箱没有出处时，单独列为待确认问题。"
summary: "工作区超过 500,000 行时，导出最多需要 12 分钟。请 Agent 把这句说明放在开头。支持邮箱有出处就补上，查不到就单独列为待确认问题。"
category: "前端与视觉"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 2
keywords: ["网页文案", "Agent 修改要求", "HTML 检查", "导出耗时"]
relatedRules: ["unfilled-placeholder", "zh-bureaucratic-padding"]
relatedGuides: ["what-is-ai-slop", "deslop-pptx-docx", "agent-cli-mcp-tutorial"]
sources: ["pbakaus-impeccable"]
faqs:
  - q: "复查通过就能发布吗？"
    a: "示例里的邮箱占位符已经删掉，但地址还没核实。如果读者要靠这页联系支持团队，发布前得先确认地址，补回页面后再看一遍。"
  - q: "工作台会把网页发给 Agent 吗？"
    a: "不会。你自己决定把修改要求粘贴到哪里。请确认所选的 Agent 有权查看原稿。"
---

## 1. 在工作台检查原稿

把下面的内容存成 `index.html`，在[工作台](https://dislop.com/zh/#workbench)打开这个文件。

**改前**

```html
<p>值得注意的是，工作区超过 500,000 行时，导出最多需要 12 分钟。</p><p>支持邮箱：【待补充】</p>
```

支持邮箱没填，工作台把它标为硬伤。句首的套话属于修改建议，删掉后读者能更快看到导出要等多久。

## 2. 告诉 Agent 哪些信息要留

点“复制给 Agent 的修改要求”。剪贴板里有文件名、问题位置和修改提示，不含正文。选一个能读取 `index.html` 的 Agent，把修改要求粘贴到对话里，再加上这段话。

“删掉开场套话，保留工作区的行数条件和导出时限。支持邮箱有可靠出处才补，并在回复里注明来源。查不到就单独列为待确认问题。把改稿另存为 `revised.html`。”

**改后**

```html
<p>工作区超过 500,000 行时，导出最多需要 12 分钟。</p>
```

**待确认问题**

这页应该留哪个支持邮箱？在哪里能查到这个地址？

## 3. 用手机读一遍改稿

用手机预览 `revised.html`，看看条件有没有被截断。如果工作区正好有 500,000 行，这条说明就不适用。“最多”表示导出可能提前完成。

把改稿放回工作台复查，或在本机运行下面两条命令。`npx` 首次运行可能要联网下载 dislop。

```bash
npx --yes dislop@1.3.8 check revised.html --no-llm
npx --yes dislop@1.3.8 verify index.html revised.html
```

这份改稿的 `check` 结果是零硬伤，`verify` 也通过了。支持邮箱仍需另行确认。

## 附录 · 排查报告链接

点“查看报告”却[回到页首](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a)，先找 `href="#"`。在网页所在目录运行 `npx --yes dislop@1.3.8 check index.html --no-llm`，`placeholder-dead-link` 表示这里用了占位链接。换成 `./report.html` 后如果报 `broken-local-link`，核对路径和文件是否存在。

按 `Tab` 选中链接，再按回车确认报告能打开。[演示视频](https://dislop.com/assets/demos/ui-slop-zh-v3.mp4)里的报告显示查询耗时 18 ms。如果靠[按钮](https://www.w3.org/WAI/ARIA/apg/patterns/button/)在原页展开结果，再试试回车和空格。
