---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# dislop 是对外材料的 AI 味检查工具

[打开工作台](https://dislop.com/zh/#workbench) · [English](https://dislop.com/index.md)

发邮件、交付报告或上线网页前，用 dislop 过一遍。给文字去 AI 味，可以先试着删掉一句套话。比如商品更新说明里，“运营节奏的重塑”没说清改了什么。留下“改价和上下架最多 30 秒生效”和“类目调整仍在夜间更新”，读者就知道哪些操作要等到晚上。参见[中文改稿示例](https://dislop.com/zh/guides/remove-ai-slop-writing/)。

粘贴文字或打开文件即可免费检查。浏览器在当前标签页里运行本地规则，无需登录，不上传稿件。措辞建议由你取舍。`[帮助]()` 这样的空链接需要补上地址。检查结果不能判定作者是否用过 AI。

在工作台里改动粘贴的文字后，展开“对照原稿与改稿”。下划线标出只在一版找到的数字、时间或链接。条件写反也可能没有提示，请把两版放在一起读。

点一条批注，回到原文修改。离开页面前请复制改好的正文，电脑上的原文件不会自动改动。同事已有原稿时，可以只复制批注与位置。使用“复制含正文的链接”时，拿到链接的人都能读到全文。

## 用命令行检查文件

本机需要 Node.js 20 或更高版本。先运行 `npx --yes dislop demo --doc-lang zh` 看一遍示例。检查自己的文件时，把下面的 `draft.md` 换成文件名。`npx` 首次运行可能下载软件包。

```bash
npx --yes dislop check draft.md --no-llm
```

默认情况下，错误会让命令返回 `1`。加上 `--fail-on warning`，警告也会阻断检查。只有措辞建议时返回 `0`。命令行内置 17 套规则包，可以用 `--genre` 选择文体。浏览器与命令行的规则有差异，复现 CI 结果请使用相同版本和配置的命令行。

[接入教程](https://dislop.com/zh/guides/agent-cli-mcp-tutorial/)介绍改稿核对和 GitHub Actions，也说明哪些 Agent 配置会把稿件发给远程服务。免费远程检查同样会发送文本。保密稿应在 Agent 之外的本机终端，用预先安装的 `dislop check draft.md --no-llm` 检查。详见[数据处理说明](https://dislop.com/privacy.md)。

## 支持的文件

- Markdown 和纯文本可以检查空泛的开场白、生硬的转折，也能查空链接和未填的字段。改完仍要对照原稿核实数字、期限和例外。
- 检查 HTML、CSS、JSX、TSX 和 SVG 时，留意成排的胶囊标签和装饰性渐变。按钮能否完成操作，需要在浏览器里实测。
- Word 和 PowerPoint 可以检查未渲染的 Markdown 标记。工作台也会检查 PPT 表格中的文字。如果缺少图表文件，批注会指出哪一页引用了它。
- PDF 按页检查可提取的文字和链接。工作台会指出需要核对的页面。[文档检查教程](https://dislop.com/zh/guides/deslop-pptx-docx/)演示了如何核对。
- 打开 PNG、JPEG 或 WebP 图片，可以查看元数据里是否留下了提示词和生成参数。

[规则与示例](https://dislop.com/zh/rules/) · [中文指南](https://dislop.com/zh/guides/) · [工具清单](https://dislop.com/zh/awesome/) · [Agent 索引](https://dislop.com/llms.txt)
