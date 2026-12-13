---
slug: "agent-cli-mcp-tutorial"
lang: "zh"
title: "在本机和 GitHub Actions 里检查 AI 文稿"
navTitle: "Agent 与 CI 接入教程"
description: "用 dislop 先试查一份发版说明，再检查自己的文件。接入 Claude Code、Codex 或 Cursor 前，分清本地命令行和远程 MCP 各自会把稿件发到哪里。"
summary: "装好 Node.js 20 或更高版本后，打开终端就能试查一份自带的发版说明。演示不会改动你的文件，无需登录，也不用先运行 `dislop init`。"
category: "工程接入"
published: "2026-11-23"
updated: "2026-12-13"
readingMinutes: 4
keywords: ["dislop 命令行", "Claude Code", "Codex", "Cursor MCP", "GitHub Actions", "去 AI 味"]
relatedRules: ["chatbot-artifact", "unfilled-placeholder", "eng-pr-diff-parrot", "eng-shallow-root-cause", "eng-vague-action-item"]
relatedGuides: ["fix-ai-slop-web-ui", "deslop-pptx-docx", "linter-vs-detector-vs-skill"]
sources: ["agentskills-spec", "llmstxt-specification"]
faqs:
  - q: "不用 Agent 能查稿吗？"
    a: "可以，直接在终端运行 dislop。也可以把文稿贴进网页工作台。本地检查在浏览器标签页里完成，部分规则与命令行不同。"
  - q: "这次只改了文末，为什么文首的老问题也会让 CI 失败？"
    a: "Git 比对决定查哪些文件。选中文件后，dislop 会从头查到尾。如果第一行还留着会触发 error 的寒暄，检查就会失败。"
  - q: "免费调用 MCP 会上传稿件吗？"
    a: "远程 MCP 会把提交的文本发到 dislop.com，免费检查也一样。私密稿件请在本机终端运行已安装的 dislop，检查时加上 --no-llm。"
---

```bash
npx --yes dislop demo --doc-lang zh
```

`exit 1` 是样稿的检查结果。核对时，`ok=false` 提醒你数字有变，保留 8 次重试上限和 42 ms 的延迟数据后显示 `ok=true`。演示命令本身返回 `0`。`npx` 首次运行可能要联网下载软件包。

## 1. 检查自己的文件

把下面四行存成 `draft.md`，让已获授权的 Agent 在本机用 dislop 改稿。也可以在[工作台](https://dislop.com/zh/#workbench)打开文件，自己查看批注。

**改前**

```text
好的，以下是为您整理的上线说明。
这不是一次简单的提速，而是运营节奏的重塑。
改价和上下架最多 30 秒生效。类目调整仍在夜间更新。
平均生效时间为【待补充】。
```

“请用 dislop 检查 `draft.md`，根据结果和建议修改，另存为 `revised.md`。对照原稿复查，把缺少依据的数字单列为待确认问题。”

装好命令行工具后，Agent 自行运行 `dislop check draft.md --no-llm --format agent`。报告里既有硬伤，也有措辞建议。

这份原稿有两处硬伤。Agent 删去对话导语，把缺失的平均用时列为待确认问题。它还采纳了去掉空泛评价的建议，直接写明生效时间，保留类目调整的例外。

**改后**

```text
改价和上下架最多 30 秒生效。类目调整仍在夜间更新。
```

**待确认问题**　平均生效时间是多少？哪份测试报告有记录？

在终端运行本地检查。检查不会改动原稿。如果已安装命令行工具，直接运行 `dislop check draft.md --no-llm` 就能在本机查稿，不会把稿件发给模型。

```bash
npx --yes dislop check draft.md --no-llm
```

按默认设置，有 `error` 级别的硬伤时，命令返回 `1`。如果只剩措辞建议，命令就返回 `0`。找不到文件时会返回 `2`。遇到标为“跳过”的文件，需要另行检查。

这份商品更新说明的原稿会报两处硬伤和一条建议。再查一遍改稿，然后拿两份文件做比对。

```bash
npx --yes dislop check revised.md --no-llm
```

```bash
npx --yes dislop verify draft.md revised.md
```

这份改稿的检查返回 `0`，`verify` 也通过了。对照原文再确认一次，最多 30 秒生效的只有改价和上下架，类目调整仍在夜间更新。这个上限不能当成平均用时。

如果原稿已经提交到 Git，直接改了原文件，可以用 `npx --yes dislop verify --git HEAD draft.md` 和上次提交的版本比对。即使核对通过，也要回原文确认期限和例外条件有没有变化。

![删掉开场白后，仍有一条措辞建议，退出码已从 1 变成 0。](demo:cli-check)

## 2. 接入 Agent 前先看稿件会发到哪里

### 给 Claude Code、Codex 或 Cursor 的写作示例

dislop 的 Skill 用 Markdown 写成，里面有写作说明和改稿示例。下面这条命令只安装 Skill，不注册 MCP 服务。

```bash
npx --yes skills add dislop-ai/dislop --skill dislop
```

网页对话里没有终端时，可以让 Agent 读[资料索引](https://dislop.com/llms.txt)，对照示例看一段公开文稿。只有聊天回复，无法确认命令行检查是否真的跑过。

### 本地 MCP

如果客户端支持 `mcpServers` 格式的 JSON 配置，可以按下面的写法启动本地服务。客户端通过标准输入输出（stdio）与 dislop 通信，`dislop_check` 默认只跑本地规则。

```json
{
  "mcpServers": {
    "dislop": {
      "command": "npx",
      "args": ["--yes", "--package", "dislop", "dislop-mcp"]
    }
  }
}
```

Agent 自身可能会把工具返回的原文片段发给模型。如果稿件不能离开本机，请单独打开终端运行命令行检查。

### 远程 MCP

安装[完整插件](https://github.com/dislop-ai/dislop/blob/v1.3.8/llms-install.md)会注册 `https://dislop.com/mcp/oauth`。调用远程检查时，提交的文本会发到 dislop.com。命令行里的 `--no-llm` 只对那次命令生效。

检查公开材料时，[远程服务](https://dislop.com/.well-known/mcp/server-card.json)的 `dislop_check`、`dislop_verify` 和 `dislop_rules` 可以免登录使用，不扣额度。如果没有安装插件，想在客户端使用远程服务，可以把上面的本地配置换成下面这段。

```json
{
  "mcpServers": {
    "dislop": {
      "type": "http",
      "url": "https://dislop.com/mcp"
    }
  }
}
```

要用云端审校和改写，可以在支持 OAuth 2.1 的客户端连接 `https://dislop.com/mcp/oauth` 并登录。免费账号每月有 30 个额度。各客户端的配置写法见[远程服务说明](https://dislop.com/tools/mcp-sdk-api.md)。

## 3. 在 GitHub Actions 里检查 PR

先在本地试查一次。下面假设目标分支是 `main`，且本机已有 `origin/main`。如果分支名不同，请替换成对应的远程分支。

```bash
npx --yes dislop check --since origin/main --no-llm --fail-on error
```

`--since` 会选出有改动的文件，检查每一份的全文。在本地运行时，符合筛选条件、尚未纳入 Git 跟踪的文件也会一起检查。

把下面的配置保存为 `.github/workflows/dislop.yml`。`fetch-depth: 0` 让运行环境能读取目标分支。[dislop 的 GitHub Action](https://github.com/dislop-ai/dislop/blob/v1.3.8/action.yml) 在运行任务的机器上加 `--no-llm` 检查文件，用 GitHub 的行内批注标出问题。

```yaml
name: dislop
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: dislop-ai/dislop@v1.3.8
        with:
          since: origin/${{ github.base_ref }}
          fail-on: error
          format: github
```

改成 `fail-on: warning` 后，警告级别的硬伤也会让检查失败，措辞建议仍由作者取舍。检查技术文档时，命令行可以加 `--genre tech-doc`，在 Action 里则写 `genre: tech-doc`。判断故障复盘有没有说清根因需要模型，`--no-llm` 不会运行这类规则。

视频里还演示了怎样在 Claude Code 每轮结束时检查。这个钩子默认关闭，上面的工作流可以单独使用。

![在 PR 中检查灰度方案，删掉开场白后核对放量比例和 24 小时的等待期。](demo:agent-workflow)
