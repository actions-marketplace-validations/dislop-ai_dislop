---
content-type: reference-data
version: 1.4.0
snapshot: 2026-12-14
---

# dislop 是对外材料的 AI 味检查工具

在[网页设计检查](https://dislop.com/zh/web/)中对照 390 和 1440 像素下的页面。对于可信的本地预览，在安装了 Playwright 和 Chromium 或 Chrome 的项目里运行 `npx --yes dislop@1.4.0 web http://localhost:3000/`。

[打开工作台](https://dislop.com/zh/#workbench) · [English](https://dislop.com/index.md)

邮件、报告、PPT 和网页发布前，用 dislop 找出 AI 导语、套话和占位符。浏览器在当前标签页里免费检查，无需登录，不上传稿件。检查结果不能判定作者是否用过 AI。

## 让你的 Agent 改稿

1. 告诉能读取原稿的 Agent 要改哪份材料、给谁看。接入 dislop 后，Agent 会自行检查原稿。使用本地命令行时，运行 `dislop check draft.md --no-llm --format agent`。
2. Agent 根据检查结果另存改稿，先修硬伤，再结合上下文取舍建议。能查到出处的缺项才补，查不到的单独列为待确认问题。
3. Agent 复查改稿，运行 `dislop verify draft.md revised.md`，对照原稿核实数字、适用条件和例外。

## 在浏览器里检查

工作台默认打开一份示例。选择“改后”对照结果，或从示例菜单切到“我的材料”，粘贴文字或打开文件。在同一标签页切换示例，原稿会保留。

点批注查看原文和改法。若 Agent 无法直接运行 dislop，可用“复制给 Agent 的修改要求”复制文件名、位置和建议，不含正文。“复制含正文的链接”会把全文放进链接，拿到的人都能读到。

把文字改稿贴回同一个编辑框，展开“对照原稿与改稿”查看数字、时间和链接的变化。离开页面前复制改好的正文，原文件不会自动改动。

例如，商品通知要说清哪些操作在 30 秒内生效，哪一项仍须等到夜间。客服电话没填，发布前应向客服团队核实。参见[中文改稿示例](https://dislop.com/zh/guides/remove-ai-slop-writing/)。

## 用命令行检查文件

本机需要 Node.js 20 或更高版本。先运行 `npx --yes dislop demo --doc-lang zh` 看一遍示例。检查自己的文件时，把下面的 `draft.md` 换成文件名。`npx` 首次运行可能下载软件包。

```bash
npx --yes dislop check draft.md --no-llm
```

默认情况下，错误会让命令返回 `1`。加上 `--fail-on warning`，警告也会阻断检查。只有措辞建议时返回 `0`。命令行内置 17 套规则包，可以用 `--genre` 选择文体。浏览器与命令行的规则有差异，复现 CI 结果请使用相同版本和配置的命令行。

[接入教程](https://dislop.com/zh/guides/agent-cli-mcp-tutorial/)介绍改稿核对和 GitHub Actions，也说明哪些 Agent 配置会把稿件发给远程服务。免费远程检查同样会发送文本。保密稿应在 Agent 之外的本机终端，用预先安装的 `dislop check draft.md --no-llm` 检查。详见[数据处理说明](https://dislop.com/privacy.md)。

## 支持的文件

- Markdown 和纯文本按位置标出 AI 导语、套话和未填的字段。
- 用工作台打开 HTML、CSS、JSX、TSX 或 SVG。改[网页上的导出说明](https://dislop.com/zh/guides/fix-ai-slop-web-ui/)时，请把时限和适用条件一起保留。
- 在 Word 和 PowerPoint 里定位未渲染的 Markdown 和占位符。工作台也会检查 PPT 表格中的文字。
- PDF 按页检查可提取的文字。对照[文档检查教程](https://dislop.com/zh/guides/deslop-pptx-docx/)，在原件里核对标出的页面。

- 打开 PNG、JPEG 或 WebP 图片，可以查看元数据里是否留下了提示词和生成参数。

[规则与示例](https://dislop.com/zh/rules/) · [中文指南](https://dislop.com/zh/guides/) · [工具清单](https://dislop.com/zh/awesome/) · [Agent 索引](https://dislop.com/llms.txt)
