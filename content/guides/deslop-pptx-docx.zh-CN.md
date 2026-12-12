---
slug: "deslop-pptx-docx"
lang: "zh"
title: "在本机检查 Word、PPT 和 PDF 文件"
navTitle: "PPT 与 Word 去模板味"
description: "找出 Word 里多余的星号、PPT 表格里没填的占位符。检查字号，按页核对导出的 PDF。"
summary: "修改前先保留原稿。可以在网页工作台打开文件，也可以用已安装的命令行工具加 `--no-llm` 检查。遇到读不出文字的页面，记得打开原件逐页核对。"
category: "办公文档与演示"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 4
keywords: ["Word 文档检查", "PPT 自动缩字", "扫描版 PDF", "Markdown 星号", "dislop verify"]
relatedRules: ["markdown-leak", "slide-word-wall", "slide-bullet-overload", "slide-autofit-shrink", "slide-weak-topic-title", "slide-process-not-finding-title", "pptx-layout-monotony", "pdf-visual-layout-slop"]
relatedGuides: ["what-is-ai-slop", "remove-ai-slop-writing", "agent-cli-mcp-tutorial"]
sources: []
faqs:
  - q: "在工作台打开 Word 或 PPT 会上传文件吗？"
    a: "工作台在当前浏览器标签页里做本地检查。使用云端审校或改写会将 Office 文件发到服务器。保密材料请只用本地检查。"
  - q: "扫描版 PDF 为什么返回 0？"
    a: "命令行 v1.3.8 即使没提取到文字，也可能完成文件结构检查。如果 coverage.status 是 container-only，请打开原件逐页核对，或重新导出能选中文字的版本。"
  - q: "verify 能核对图表和截图吗？"
    a: "它能比对 dislop 提取出的文字。数字如果嵌在图片里，请打开导出文件，对照原始数据逐项核实。"
---

## 1. 在浏览器里试查一份文件

在[工作台](https://dislop.com/zh/#workbench)选择“打开文件”，打开报价用的 PPT。工作台会检查表格里的文字。假设年费一栏还留着 `[TODO]`，批注会标出所在页。

点“复制给 Agent 的修改要求”，把内容手动粘贴到 Agent 的对话框里。复制的内容包括文件名、问题位置和修改要求，不含原稿正文。确认 Agent 能查看对应的原稿和价目表后，可以补上这样的要求。

**构造示例 · 报价表的补充要求**

> 请用已批准的价目表核对套餐名称，填入对应的年费和币种。保留“仅限新客户”和“续费按原合同执行”。找不到相应报价时，单独标明这份报价还不能发给客户，别用相邻套餐的价格。请先给改稿，再按页码和套餐名称单列待确认的项目。

检查 Word 时，可以先在正文里用纯文本粘贴 `**留存率**`，保存为 `.docx`。本地检查会标出未渲染的 Markdown 星号。请 Agent 删掉星号，用 Word 的加粗功能设置格式，保留原来的指标名称和数值。

检查季度汇报时，先打开 PPT，再展开“规则”，选择“管理汇报”。这套规则会提醒你留意“关于三季度流失率的分析汇报”这类只写了分析过程的标题，也能标出连续四页相同的纯文字版式。如果数据支持，可以把标题改成“三季度首周流失率从 34% 降至 19%”。

这条标题规则只在工作台运行。命令行 v1.3.8 另有一条审阅重复要点结构的规则，需要模型，加了 `--no-llm` 就不会运行。

在同一标签页打开新版 PPT，工作台会沿用你选的规则。再次复制修改要求，对照两版开头的页数和检查设置。我们试过的原稿有 2 页，第 2 页只有图片，需要人工核对。新版只剩 1 页，提示也消失了。先确认作者是否打算删掉第 2 页。

如果工作台提示缺少图表文件，请在 PowerPoint 里重新插入图表，核对数据后再导出 PDF。

## 2. 在本机离线批量检查

离线前先装好命令行工具。使用 Node.js 20 或更高版本时，运行 `npm install --global dislop@1.3.8` 就能安装本文实测的版本。安装软件包或首次使用 `npx` 可能需要联网。把下面的文件名换成自己的。

```bash
dislop check report.docx board.pptx summary.pdf --no-llm
```

用命令行 v1.3.8 检查上面的 Word 示例，会报 `raw-markdown-leak`，退出码是 `1`。PPT 缩到 78% 时会触发警告。只有警告时，命令默认返回 `0`，加上 `--fail-on warning` 后返回 `1`。

### 同一页 PPT，为什么两边提示不同

我们用一页 PPT 做了对照。正文是一段没有空格的 320 个汉字，字号缩到了 78%。工作台默认的“PPT 和网页”同时提示文字太密和自动缩字，命令行只报了缩字警告。

工作台默认在单页超过 280 个汉字时提示文字太密。“管理汇报”的门槛是超过 260 个。对于整页只有一段、没有空格的中文，命令行在 381 至 540 个汉字时给出中等建议，超过 540 个时给出强建议。按空白分隔的词数超过 120 也会触发强建议。建议不影响退出码。

另一页 PPT 的标题是“Overview”，正文列了 7 条要点。工作台默认会提醒标题太泛、要点过多，命令行只建议精简列表。

如果 `normAutofit` 记录的缩放比例低于 80%，请用放映模式检查。样稿里有一页的正文缩到了原字号的 68%，把部分数据移到下一页后恢复了原字号。

### 先确认 PDF 读到了多少文字

```bash
dislop check scan.pdf --no-llm --format json
```

一份两页都是图片的横版 PDF，命令返回了 `0`。报告里的 `coverage.status` 是 `container-only`，`segmentCount` 是 `0`。这表示只检查了文件结构，图片里的文字没查到。

工作台标出了这两页纯图。[PDF 排版规则](https://dislop.com/zh/rules/pdf-visual-layout-slop/)只在工作台运行。看到“覆盖提示”或“跳过”时，请逐页查看原件。也可以从源文件重新导出能选中文字的 PDF，或在本机用 OCR 识别文字后人工校对。

如果要让 Agent 修改 PDF 里的内容，请标明页码，让它回到对应的 Word 或 PPT 源文件里改。图片里的数字要对照原始数据核实，无法确认的数值单列出来。

## 3. 把改稿和原稿放在一起核对

保留原稿 `board.pptx`，改稿另存为 `revised.pptx`。

```bash
dislop verify board.pptx revised.pptx
```

在一份留存率样稿里，我们把 94% 改成了 91%。重新运行 `check` 没有报错，`verify` 对照两版后指出少了 94%、多了 91%。这个例子在 DOCX、PPTX 和能提取文字的 PDF 里都能复现。对上面那份纯图 PDF，`verify` 因为没提取到可比对的文字，返回了 `2`。

打开最终导出的文件，按读者实际看到的大小检查标签有没有被截断、文字有没有重叠。即使 `verify` 通过，也要对照原稿核实图表数值和例外条件。

## 参考资料

- [命令行 v1.3.8 的幻灯片检查规则](https://github.com/dislop-ai/dislop/blob/v1.3.8/packs/common/modality/slide-deck/scripts/index.mjs)
- [命令行 v1.3.8 的 verify 如何读取文件](https://github.com/dislop-ai/dislop/blob/v1.3.8/src/commands/verify.mjs)
