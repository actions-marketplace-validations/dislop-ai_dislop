<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/banner-zh-dark.svg">
    <img src="./assets/banner-zh-light.svg" alt="dislop 的 AI 味检查示例。核对改稿是否仍写明 p95 延迟降到了 14 ms。" width="100%">
  </picture>
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="https://dislop.com/zh/">浏览器工作台</a> ·
  <a href="https://dislop.com/zh/rules/">规则目录</a> ·
  <a href="https://dislop.com/zh/guides/">中文指南</a> ·
  <a href="https://dislop.com/zh/awesome/">去 AI 味工具清单</a> ·
  <a href="https://www.npmjs.com/package/dislop">npm</a> ·
  <a href="https://pypi.org/project/dislop/">PyPI</a>
</p>

<p align="center">
  <a href="https://github.com/dislop-ai/dislop/actions/workflows/ci.yml"><img src="https://github.com/dislop-ai/dislop/actions/workflows/ci.yml/badge.svg" alt="CI 状态"></a>
  <a href="https://www.npmjs.com/package/dislop"><img src="https://img.shields.io/npm/v/dislop?color=14171A&label=npm" alt="npm 版本"></a>
  <a href="https://pypi.org/project/dislop/"><img src="https://img.shields.io/pypi/v/dislop?color=14171A&label=pypi" alt="PyPI 版本"></a>
  <a href="https://registry.modelcontextprotocol.io/?q=dislop"><img src="https://img.shields.io/badge/MCP-io.github.dislop--ai%2Fdislop-14171A" alt="官方 MCP 注册表"></a>
  <a href="https://github.com/dislop-ai/dislop/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-14171A" alt="Apache-2.0 协议"></a>
</p>

**发布前先去 AI 味。** 用 `dislop` 找出邮件、报告、PPT 和网页里的 AI 导语、套话和占位符。接入后，你的 Agent 会根据检查结果自行修改，先修硬伤，再结合上下文取舍建议。改完对照原稿复查，单列待确认的内容。

[在浏览器里免费检查](https://dislop.com/zh/#workbench)，无需登录。稿件留在当前标签页。

## 试查横幅上的两句话

**构造示例** · 在装有 Node.js 20 或更高版本的电脑上运行下面的命令。`npx` 首次运行可能下载软件包。`--no-llm` 只运行本地规则。

```bash
printf '好的，以下是为您整理的草稿。\n值得注意的是，p95 延迟降到了 14 ms。\n' | npx --yes dislop check - --no-llm
```

第一句是残留的对话开头，算 1 处硬伤。第二句开头的套话是 1 条建议。第一次检查退出码为 `1`。只删第一句再查，退出码就变成 `0`。

**给 Agent 的修改要求**

“直接写 p95 延迟降到了 `14 ms`。保留指标、单位和下降方向。原稿没给起始值，别算降幅。”

```bash
# 试查自带的发版说明
npx --yes dislop demo --doc-lang zh

# 保留原稿 draft.md，改稿另存为 revised.md
npx --yes dislop check draft.md --no-llm
npx --yes dislop check revised.md --no-llm
npx --yes dislop verify draft.md revised.md
```

最后对照原稿，看适用条件和例外有没有变。

[接入教程](https://dislop.com/zh/guides/agent-cli-mcp-tutorial/)说明了怎么在 GitHub Actions 里检查变更文件，以及哪些 Agent 配置会把文稿发到远程服务。

<p align="center">
  <img src="./assets/demos/workbench-live-zh-v3.gif" alt="导出说明改前和改后。改稿保留了超过 500,000 行的适用条件和最长 12 分钟的时限。" width="960">
</p>

## 它检查哪些文件

内置 17 套规则包（`packs/<语言或通用域>/<core|modality|genre>/<名称>`，覆盖 `common/*`、`zh/*`、`en/*`），按传入文件的格式和语言按需加载：

| 材料 | 常见问题 | 给 Agent 的修改要求 |
|---|---|---|
| 邮件、通知和报告（`.md`、`.mdx`、`.txt`） | AI 导语、句首套话、忘填的姓名或日期 | 从读者要做的事写起，保留截止时间和例外。姓名和日期要有出处。 |
| 网页和组件（`.html`、`.css`、`.jsx`、`.tsx`、`.svg`） | 复述提示词的标题、模板里的示例文案 | 写清读者在页面上能完成什么，核对实际操作和条件。 |
| 幻灯片和 Word（`.pptx`、`.docx`） | 报告里留下的对话、占位符和裸 Markdown | 根据原始记录补全数据，把单位、脚注和限定词一起带回正文。 |
| PDF 和图片（`.pdf`、`.png`） | 可提取文字里的套话、图片元数据里的提示词 | 修改源文件，重新导出，再看读者拿到的成品。 |

## 检查网页设计

[在浏览器打开内嵌样式的 HTML 文件](https://dislop.com/zh/web/)即可试用。动态页面先启动可信的本地预览。在项目目录安装 Playwright 1.48 或更高版本，浏览器用 Chromium 或 Chrome。日常源码检查无需安装这些工具。

```bash
npm install -D playwright
npx playwright install chromium
dislop web http://localhost:3000/ --out review-before
# 让 Agent 修改源码中的一个区域，刷新本地预览。
dislop web http://localhost:3000/ --out review-after --compare review-before
```

打开 `review-after/index.html`，对照 390 和 1440 像素下的两版首屏。把 `agent.md` 里的元素定位和局部改法交给 Agent。对照页展示两次渲染，按钮去向和适用条件仍需实际核对。视觉建议不会阻断 CI。

每次运行指定新目录。省略 `--out` 时，命令会打印临时目录路径。截图和选择器可能含私有信息，请妥善保管。单文件模式关闭脚本和外部资源。本地 URL 在全新的浏览器上下文中执行页面脚本，只放行同源 GET 和 HEAD 请求。请使用跳转后的地址。缺少资源可能影响结果。

## 哪些结果会阻断 CI

- `Defect` 表示交付硬伤。默认遇到 `error` 返回 `1`，加上 `--fail-on warning` 后，`warning` 也会阻断检查。
- `Suggestion` 是措辞或设计建议。只有建议时返回 `0`，请结合读者和上下文取舍。

<details>
<summary>查看命令行退出码演示（带客套话退出码 <code>1</code> → 删掉后退出码 <code>0</code>）</summary>

<p align="center">
  <img src="./assets/demos/cli-check-zh-v3.gif" alt="dislop CLI 本地离线检查：原稿带客套话返回退出码 1，删掉后复查返回退出码 0" width="960">
</p>

</details>

### 哪些措辞值得保留

“已付款订单仍可查询”说明了例外。即使它和前一句用了相同的动词，也应保留。合同里的术语、规程里的步骤编号同样如此。单凭一个抽象动词，无法判断一句话有没有说清事实。

按需选择文体规则。技术文档用 `--genre tech-doc`，文章用 `--genre essay`，微信消息用 `--genre wechat-im`，社交平台短帖用 `--genre social-post`。

[离线基准](./benchmarks/REPORT.md)共 123 份样本。在 19 份硬伤对照和 34 份建议对照中都没有误报。样本和规则均由项目维护者编写，用于[回归测试](./scripts/run-benchmark.mjs)。遇到误报可以[提交脱敏例句](https://github.com/dislop-ai/dislop/issues/new?template=bug_report.yml)。

## 自动清理与改稿核对（`fix` + `verify`）

先保留原件。用 `dislop fix draft.md --auto --dry-run --no-llm` 预览标为 `safe` 的改动，再决定是否在副本上执行。`dislop verify` 可以对比两个文件，也可以和 `git HEAD` 比较。它会检查数字、单位、链接目标和行内代码等信息，也能提示部分指标归属和增减方向的变化。

合同和规程里，同一术语应当用同一种写法，步骤编号也要保留。`verify` 通过后仍要对照原文看谁负什么责任、何时履行。删掉“当日闭馆前”这样的期限，工具可能察觉不到。

<p align="center">
  <img src="./assets/demos/fix-verify-zh-v3.gif" alt="dislop fix --auto 自动清理与 dislop verify 改稿核对：拦下改丢数字的坏改写，放行事实完整的改稿" width="960">
</p>

### 负责人没填，截止时间要留

**改前**

```text
值得注意的是，请在本周五 18:00 前把申请交给【待补充：负责人】。已经登记的无需再次提交。
```

**改后**

请在本周五 18:00 前提交申请。已经登记的无需再次提交。

**发布前待确认**　谁负责接收申请？请向组织者核实姓名和提交方式，补进通知后再发。

<details>
<summary>用仓库里的完整样本复现检查</summary>

在仓库根目录运行下面的命令。第一条列出[中文样本](./slop-samples/zh-CN.md)中的问题和改法，第二条预览差异。两条都保留原文件。命令行报告含原文片段，分享前请检查内容。

```bash
node ./bin/dislop.mjs check slop-samples/zh-CN.md --no-llm --format agent
node ./bin/dislop.mjs fix slop-samples/zh-CN.md --auto --dry-run --no-llm
```

</details>

## 快速上手与 CI 接入

```bash
# 1. 用本地规则检查当前目录（Python 环境可跑 uvx dislop check . --no-llm）
npx --yes dislop check . --no-llm

# 2. 加查技术文档或微信消息。供 Agent 读取的报告可能带原文片段
npx --yes dislop check docs/ --genre tech-doc --no-llm --format agent
npx --yes dislop check reply.txt --genre wechat-im --no-llm

# 3. 在终端逐块交互审阅并修改（支持 y/n/e/p/a/A/s/u/q 快捷键）
npx --yes dislop fix draft.md

# 4. 自动清掉能安全删除的内容，并备份原文件
npx --yes dislop fix draft.md --auto --backup

# 5. 跟 git HEAD 原稿比对，检查数字、单位、链接和代码有无变化
npx --yes dislop verify --git HEAD draft.md

# 6. 只检查相对 origin/main 改动过的文件，并输出 GitHub Actions 行内标注
npx --yes dislop check --since origin/main --no-llm --format github --report-unused-ignores
```

[在线工作台](https://dislop.com/zh/)可以直接打开 Word、PPT、PDF 和网页文件。本地检查无需登录，浏览器在当前标签页里运行规则，不上传文件。

### 在 GitHub Actions CI 中使用

新建 `.github/workflows/dislop.yml`，在合并前自动拦截 PR 新增文件里的交付硬伤并生成代码行内批注（文风 `Suggestion` 不会阻断合并）：

```yaml
name: Anti-Slop Check
on:
  pull_request:

jobs:
  dislop:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: dislop-ai/dislop@v1.4.0
        with:
          since: origin/${{ github.base_ref }}
          fail-on: error
          format: github
```

## 在编码 Agent 与 MCP 中使用

处理保密稿时，先安装命令行工具，再在 Agent 之外的本地终端运行 `dislop check draft.md --no-llm`。本地检查免费，无需登录。本地 MCP 服务在本机检查，Agent 宿主仍可能把提示词和工具输出发给模型。

下面的插件会注册 `https://dislop.com/mcp/oauth`。调用远程工具时，被检文本会发往 dislop.com。Antigravity、Claude Code、Codex、Cursor 和 Gemini CLI 各含 5 项场景技能，WorkBuddy 和 CodeBuddy 各含 1 项路由技能。只装 Markdown 说明可用 `npx --yes skills add dislop-ai/dislop --skill dislop`。配置本地 stdio MCP 可用 `npx --yes --package dislop dislop-mcp`。详见[安装选项](./llms-install.md)。

```bash
# Google Antigravity
agy plugin install https://github.com/dislop-ai/dislop

# Claude Code (2.1.275+)
/plugin install dislop --marketplace dislop-ai/dislop

# OpenAI Codex
codex plugin marketplace add https://github.com/dislop-ai/dislop
codex plugin add dislop@dislop-ai

# Cursor（.cursor-plugin/）与腾讯 WorkBuddy / CodeBuddy（.codebuddy-plugin/）
/plugin marketplace add dislop-ai/dislop
/plugin install dislop@dislop-ai

# Gemini CLI
gemini extensions install https://github.com/dislop-ai/dislop

# 只装纯文档 Agent Skills（不注册任何 MCP 服务）
npx --yes skills add dislop-ai/dislop --skill dislop
```

<details>
<summary>查看编码 Agent 回合结束钩子与 <code>--format agent</code> 协作演示</summary>

<p align="center">
  <img src="./assets/demos/agent-workflow-zh-v3.gif" alt="在编码 Agent 中安装 Stop 钩子并用 --format agent 查出文档里的 AI 客套话" width="960">
</p>

</details>

## 可选：接入大模型做深层语义检查（`local` / `byok` / `cloud`）

固定脚本规则（`--no-llm`）毫秒级就能抓出交付硬伤和常见句式套话。如果你还想排查“方案 A / 方案 B 没做二选一”“作者留给自己的待办备忘”“无出处的倍数夸大”等语义问题，可以按需选一种模型通道——所有模型输出都会被限制在 `Suggestion`（不阻断 CI），并且必须先过数字与链接比对才会给出改写参考：

- **本地 Ollama 模型（`--engine local`）**：通过本机 [Ollama](https://ollama.com)（`http://127.0.0.1:11434/v1`）离线运行，没装或没启动时自动回退到离线固定规则。中文推荐拉取 `qwen3-4b` 或 `qwen2.5-7b-instruct`：
  ```bash
  dislop model pull qwen3-4b
  dislop check docs/ --engine local --format agent
  ```
- **自有 API 密钥（`--engine byok`）**：支持 OpenAI 兼容接口、Anthropic、Gemini 与本地代理。显式传入 `--engine byok` 或把域名加入个人配置 `approvedHosts` 即视为授权发往该接口；若只是环境变量里挂着未授权的 `OPENAI_API_KEY` 等密钥，在交互终端里会先询问一次，在非交互 CI 里会自动跳过：
  ```bash
  dislop check slop-samples/zh-CN.md --engine byok --provider gemini --format agent
  ```
- **官方云端服务（`--engine cloud`）**：运行 `dislop login` 登录后使用托管多模型审校与保留排版的 Office 文档流程。

## CLI 命令参考

```text
dislop demo [--doc-lang en|zh] [--json]     试查自带的发版说明，比较两种改法
dislop check <files/globs... | -> [options] 只读检查（`-` 从 stdin 读取，配 `--stdin-filename`；`--changed` / `--since <ref>` 只查 Git 变更）
dislop fix <files/globs...> [options]       终端逐块交互审阅，或批量自动清理安全项（`--auto`）
dislop web <page.html|local-url> [--out dir] [--compare prior-dir] [--json]
dislop verify <before> <after> [--json]     比对改稿前后数字、单位、增减方向、限定词与链接有没有变动
dislop verify --git [ref] <file> [--json]   对比 Git 历史版本检查当前工作区改稿有没有丢事实
dislop hook [--fail-on error|warning]       可选 Agent 钩子运行器（默认关闭；默认回合结束 Stop 模式，读 stdin 或 `--tool-event <json>`）
dislop init [--global] [--voice <glob>] [--hooks claude|codex|cursor [--mode stop|post-tool]]  初始化配置或可选 Agent 钩子
dislop login [--token <dslp_*>]             保存官方云端访问凭据
dislop logout                               清除本机保存的官方云端凭据
dislop voice <extract|show|clear> [files]   提取并管理个人写作风格配置（voice.json）
dislop model <list|pull|rm> [name]          管理本地 Ollama 模型
dislop packs [list|show <id|path>|lint <path>] [--json]  查看或校验内置与自定义规则包
dislop doctor [--json]                      诊断当前路由、Ollama 状态、登录态与规则包配置
dislop worklog <status|list|show|stats|reflect|clear>  查看本地工作记录与统计摘要
dislop mcp                                  启动本地 stdio MCP 服务（也可直接运行 `dislop-mcp`）
```

常用参数：

- `--fail-on <none|error|warning>` 设置 `Defect` 返回退出码 `1` 的门槛（`Suggestion` 始终返回 `0`）。
- `--doc-lang <auto|en,zh,...>`、`--report-lang <auto|en|zh>`、`--modality <auto|prose,document,web-ui,slide-deck>` 与 `--genre <auto|tech-doc,essay,social-post,wechat-im>` 按维度选择规则包（支持逗号分隔）。旧参数 `--lang <val>` 仍作为兼容别名映射到 `--doc-lang`（以及 `en`/`zh` 的 `--report-lang`），并在 `stderr` 提示一行弃用说明。
- `--format <text|diff|json|agent|sarif|github>` 指定输出格式（`github` 输出 GitHub Actions `::error` / `::warning` 行内批注）。
- `--report-unused-ignores` 标出文件里没有命中任何问题的 `<!-- dislop-disable ... -->` 注释。
- `--no-ignore` 强制检查被 `.dislop.json` `ignore` 排除的指定文件（未加该参数时会在 `stderr` 提示跳过原因，不静默漏检）。
- `--stdin-filename <name>` 指定管道输入的文件格式；`--changed` / `--since <ref>` 只扫描 Git 改动文件。

## 配置文件与可选 Agent 钩子

随仓库提交的 `.dislop.json` 按非信任配置运行：`routing` 只允许 `"local"` 或 `"off"`，支持按路径配置 `overrides`、`docLang`、`reportLang`、`modality`、`genre`、`extraPacks`、`rules`、`failOn`、`ignore` 以及 `.dislop/rules.json`。模型接口和个人密钥只放在本机 `~/.config/dislop/config.json` 或未纳入 Git 的 `.dislop.local.json` 里：

```json
{
  "routing": "local",
  "ignore": [".private/**"],
  "failOn": "error",
  "overrides": [
    { "files": ["docs/**/*.md"], "genre": "tech-doc" },
    { "files": ["essays/**/*.md"], "genre": "essay" },
    { "files": ["site/**/*.html"], "modality": "web-ui" }
  ]
}
```

<details>
<summary>展开个人级 <code>~/.config/dislop/config.json</code> 与可选 Agent 钩子配置</summary>

`overrides` 里如果写了 `packs` 会替换对应路径的场景包，但 `common/core/artifact-qa` 与对应语言的 `en/core/artifact-qa` 或 `zh/core/artifact-qa` 始终保留（只想叠加规则包请用 `extraPacks`）。目录扫描与 `--changed`、`--since` 都会自动跳过 `.dislop/`。可用 `dislop packs show <pack-id>` 查看内置包详情，用 `dislop packs lint .dislop/<name>.pack.md` 校验自定义规则包。

```json
{
  "routing": "byok",
  "activeProvider": "openai-default",
  "approvedHosts": ["api.openai.com"],
  "ignore": [".private/**"],
  "concurrency": 4,
  "providers": {
    "openai-default": {
      "protocol": "openai",
      "baseUrl": "https://api.openai.com/v1",
      "apiKeyEnv": "OPENAI_API_KEY",
      "model": "gpt-4o-mini",
      "structuredOutput": "json_schema",
      "maxInputTokens": 16000
    },
    "local-ollama": {
      "protocol": "openai",
      "baseUrl": "http://127.0.0.1:11434/v1",
      "apiKey": "ollama",
      "model": "qwen3:4b",
      "structuredOutput": "json_object",
      "maxInputTokens": 8000
    }
  }
}
```

`dislop` 默认不装每次写文件都触发的钩子，免得打断改稿。想在 Claude Code、Codex 或 Cursor 每个回合结束时自动扫一遍刚改完的文件（或用 `--mode post-tool` 每次写入后即时检查）：

```bash
npx --yes dislop init --hooks claude
npx --yes dislop init --hooks claude --mode post-tool
```

</details>

## 自定义规则包、SDK 与安全说明

- **架构与安全策略**：提示词隔离、OOXML 压缩包体积上限与私密漏洞上报通道见 [docs/architecture.md](./docs/architecture.md) 与 [SECURITY.md](./SECURITY.md)。
- **自定义规则包与候选打分 SDK**：编写自定义规则包（`pack.json` + `scripts/` + `prompts/`、零代码单文件 `<name>.pack.md` 或 `definePack()`）见 [CONTRIBUTING.md](./CONTRIBUTING.md)。需要在 Node.js 里对多份模型草稿打分并挑出没丢数字且套话最少的一版，可从 `dislop/sdk` 导入 `evaluateCandidate` 与 `selectBestCandidate`。

## 开源许可

[Apache-2.0](./LICENSE)
