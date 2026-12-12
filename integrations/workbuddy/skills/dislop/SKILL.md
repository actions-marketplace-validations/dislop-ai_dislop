---
name: dislop
display_name: dislop 对外材料 AI 味检查
display_name_en: dislop Anti-Slop Linter
description: "对外发送邮件、报告、PPT 或网页前检查 AI 味。按原稿改写套话，核实占位符，保留数字和例外。"
description_zh: "检查 AI 导语、套话和占位符。让 Agent 根据原始资料改稿，单独列出需要确认的内容。"
description_en: "Review outgoing material for chat replies, filler and unfinished fields. Edit against the source and flag details that still need confirmation."
examples_zh:
  - "只检查这份公告，按位置列出对读者有影响的问题和改法，原稿保持不动。"
  - "把这份周报改成读者能据此安排工作的版本。核对负责人和截止时间，缺的资料单独问我。"
  - "改好导出说明，保留适用条件和最长等待时间。对照原始记录检查 PPT 和网页的说法。"
examples_en:
  - "Review this notice without editing it. Give me locations and specific changes."
  - "Revise this report. Check owners and deadlines against my notes and ask about any missing details separately."
  - "Keep the export limit tied to the right workspaces. Compare the claims on the slide and web page."
version: 1.3.8
author: "dislop-ai"
---

# dislop 对外材料 AI 味检查

在起草新稿或修改存量交付物之前，先按当前任务的**文档体裁**读取对应的中文场景参考卡：

## 一、按场景读取参考卡

| 交付物类型 | 对应参考卡 | 重点解决的国内高频问题 |
|---|---|---|
| 周报、季度总结、商业方案、立项书、项目复盘、公文通知、工作邮件 | `@references/work-docs.md` | 开头寒暄残留、`[待补充]` 占位符、`重要抓手/全面赋能` 等四字黑话串、悬空倍数承诺 |
| 微信公众号文章、知乎/小红书深度图文、行业评论、人物特写、专栏随笔 | `@references/essay.md` | 宏大背景起手式、机械设问自答、`不是…而是…` 伪金句、文末强行拔高升华、半角标点混排 |
| 述职汇报 PPT（`.pptx`）、Word 方案与标书（`.docx`）、PDF 与排版长图 | `@references/office.md` | 正文裸露 `**星号**` / `## 井号`、`[配图建议]` 泄漏、空洞章节标题、单页字墙缩字、末页口号 |
| 活动落地页、小程序/Web 原型、管理后台、数据看板（HTML/CSS/JSX/SVG） | `@references/web-ui.md` | `<a href="#">` 空死链、无提示禁用按钮、无品牌依据的紫粉霓虹渐变、弥散光斑、胶囊墙 |

## 二、先确定交付内容

确认读者、用途和原始资料。工作台复制的修改要求里有位置和改法，正文要另看原件。没有原件就先索取。只要求检查时，按位置列出问题和具体改法，原稿保持不动。要求改稿时，保留原件用于核对。

## 三、按原稿修改

1. 从读者要做的事或需要知道的事实写起。保留作者的语气、准确的专业词、原话和方便单独引用的重复说明。
2. 先处理硬伤。去掉 AI 对提问者说的话，把只在导语里出现的主语带回正文。引用和未填的占位符只从可靠资料补全。缺少依据时，保留同句已知信息，把问题单独列出。
3. 按语境取舍措辞建议。有事实支撑就写清谁做了什么，省去没有信息的套话。保留必要的更正和例外。别把预计结果写成实测数据。
4. 对照原件逐项核实数字、单位、时间、变化方向、网址、代码和专有名词。例如，工作区超过 500,000 行时导出最多需要 12 分钟。前者是适用条件，后者是上限。平均耗时还需要另查数据。

## 四、复核与交付

1. 本机已安装 dislop 时，改前改后分别运行 `dislop check <路径> --no-llm --format agent`。按文体可加 `--genre tech-doc`、`--genre essay` 或 `--genre wechat-im`。Node.js 20 及以上也可以用 `npx --yes --registry=https://registry.npmmirror.com dislop`，首次运行可能下载软件包。
2. 保密材料或项目规定本地检查时，使用本机命令行。用远程 `dislop_check`、`dislop_verify` 会把提交内容发到服务器，需要先确认材料可以外发。Agent 客户端也可能把工具输出发给模型。
3. 用 `dislop verify <原稿> <改稿>` 比较两版。只有 HEAD 就是原稿时才用 `dislop verify --git HEAD <路径>`。读一遍条件和例外，核对谁能做什么。查看实际导出的文档、网页或幻灯片。缺少工具或有内容跳过时，说明实查范围。
4. 先交付改好的正文或文件，另列发布前需要确认的问题。
