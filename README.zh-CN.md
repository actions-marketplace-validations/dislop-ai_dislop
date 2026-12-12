<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/banner-zh-dark.svg">
    <img src="./assets/banner-zh-light.svg" alt="dislop 的 AI 味检查示例。删去寒暄和套话后，保留 p95 延迟降到 14 ms 的数据。" width="100%">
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

用 `dislop` 给对外材料去 AI 味。发邮件或交付报告前，先看哪些套话可以删。检查网页和 PPT 时，它还会标出成排的徽章、要点过多的幻灯片等设计问题。

[在浏览器里免费检查](https://dislop.com/zh/#workbench)。你可以试着删掉一句套话，再对照原稿看看有没有漏掉条件。本地检查无需登录，稿件留在当前标签页。

## 试查横幅上的两句话

在装有 Node.js 20 或更高版本的电脑上运行下面的命令。`npx` 首次运行可能下载软件包。`--no-llm` 只运行本地规则。

```bash
printf '好的，以下是为您整理的草稿。\n值得注意的是，p95 延迟降到了 14 ms。\n' | npx --yes dislop check - --no-llm
```

第一句是没删的寒暄，算 1 处硬伤。第二句开头的铺垫是 1 条建议。第一次检查退出码为 `1`。只删第一句再查，退出码就变成 `0`。是否删掉第二句的铺垫由你决定，改稿时要保留 `14 ms`。

```bash
# 试查自带的发版说明
npx --yes dislop demo --doc-lang zh

# 把 draft.md 换成你的文件名
npx --yes dislop check draft.md --no-llm
```

[接入教程](https://dislop.com/zh/guides/agent-cli-mcp-tutorial/)说明了怎么在 GitHub Actions 里检查变更文件，以及哪些 Agent 配置会把文稿发到远程服务。

<p align="center">
  <img src="./assets/demos/multimodal-tour-zh-v3.gif" alt="dislop 在本地检查 Markdown 文档、HTML 网页卡片与 PowerPoint 幻灯片里的 AI 味" width="960">
</p>

## 它检查哪些文件

内置 17 套规则包（`packs/<语言或通用域>/<core|modality|genre>/<名称>`，覆盖 `common/*`、`zh/*`、`en/*`），按传入文件的格式和语言按需加载：

| 文件类型 | 交付硬伤（`Defect`，默认只拦截错误） | 只提醒、不阻断 CI 的文风建议（`Suggestion`，退出码 `0`） |
|---|---|---|
| **文档与正文**（`.md`、`.mdx`、`.txt`） | 首尾遗留的 AI 客套话、未填的 `[TODO]` / `[公司名称]`、`[oaicite:1]` 内部引用标记、空链接 `[链接]()` 或 `[链接](#)`、本机 `/Users/...` 与 `file://` 路径泄漏 | 删掉也不影响事实的宏大开场白、句首铺垫（“值得注意的是，”）、生硬的“不是……而是……”对比句、机械自问自答，以及按需开启的 `--genre tech-doc \| essay \| wechat-im \| social-post` 体裁规则 |
| **网页界面**（`.html`、`.css`、`.jsx`、`.tsx`、`.svg`） | `href="#"` / `javascript:void(0)` 空死链、无说明的 `disabled` 禁用按钮、SVG 缺少 `viewBox`、漏在页面上的模板占位符 | 紫粉霓虹 AI 渐变底色、连排 6 个胶囊标签堆砌、照抄提示词的空洞大标题、千篇一律的三列图标卡片 |
| **幻灯片与 Word**（`.pptx`、`.docx`） | 漏进幻灯片或文档 XML 的裸 `**Markdown**` 与代码围栏、Word 域引用报错（`错误!未找到引用源。`）、PPT 自动缩字比例低于 `80%`（加 `--fail-on warning` 时阻断） | 单页字数过密挤成文字墙、套话式过渡页标题 |
| **PDF 与导出图**（`.pdf`、`.png`） | Chrome 等工具导出的 PDF 中无法解码的 Type 3 字符、PDF `/URI` 空死链与 `file://` 本机路径泄漏、乱码豆腐块、PNG 元数据残留生图提示词 | PDF 可提取文本中的套话（说明：`dislop` 直接解析 PDF 内嵌文本流、链接批注和字体表，不对纯图片扫描件做 OCR） |

<details>
<summary>查看网页检查 → 改写 → 复查演示（<code>hero-card.html</code>）</summary>

<p align="center">
  <img src="./assets/demos/ui-slop-zh-v3.gif" alt="dislop 检查 hero-card.html 里的空死链、紫粉霓虹渐变与胶囊标签堆砌，改写后复查通过" width="960">
</p>

</details>

<details>
<summary>查看 PPT 检查 → 重排单页 → 复查演示（<code>quarterly-review.pptx</code>）</summary>

<p align="center">
  <img src="./assets/demos/deck-office-zh-v3.gif" alt="dislop 查出 quarterly-review.pptx 第 4 页遗留的裸 Markdown 星号与 68% 自动缩字" width="960">
</p>

</details>

## 哪些结果会阻断 CI

- **交付硬伤（`Defect`）**：默认 `Defect: error` 未处理时返回退出码 `1`；加上 `--fail-on warning` 后，也会一并拦下 PPT 字号缩到 `68%`、SVG 缺 `viewBox`、Markdown `[链接](#)` 这类 `Defect: warning`。
- **文风建议（`Suggestion`）**：无论级别（`strong | moderate | hint`）始终返回退出码 `0`，不会因为语气偏好把团队的 CI 挂红。

<details>
<summary>查看命令行退出码演示（带客套话退出码 <code>1</code> → 删掉后退出码 <code>0</code>）</summary>

<p align="center">
  <img src="./assets/demos/cli-check-zh-v3.gif" alt="dislop CLI 本地离线检查：原稿带客套话返回退出码 1，删掉后复查返回退出码 0" width="960">
</p>

</details>

### 它明确不查什么

不少去 AI 味脚本靠禁用词表（一看到“赋能”“显著”“核心”就报错）或句子长短方差公式来判稿。真人写技术方案和业务邮件本来也会用这些词，误报一多，大家很快就会把工具关掉。

- 默认正文规则只标“整句删掉也不丢任何事实的空话”和“结构固定的 AI 套话句式”。
- 只要句子落在了具体数字、代码或业务动作上，不会因为用了某个抽象动词就报警。
- 体裁规则（`--genre tech-doc`、`--genre essay`、`--genre wechat-im`、`--genre social-post`）全部按需开启，技术方案不会按散文标准审，微信短消息也不会按长公文来判。

在仓库自带的 123 份多模态标注样本（[benchmarks/REPORT.md](./benchmarks/REPORT.md)，由 [`scripts/run-benchmark.mjs`](./scripts/run-benchmark.mjs) 用 `dislop` 自身规则跑分）里，53 份不该报警的干净人类稿（19 份硬伤对照、34 份文风对照，含 6 份显式指定 `--genre` 的样本）误报数为 0。因为规则和样本都是我们自己写的，这组数字只作防回退回归测试，不算第三方独立评测；如果你发现正常的句子被误报，欢迎直接[提一条误报反馈](https://github.com/dislop-ai/dislop/issues/new?template=bug_report.yml)。

## 自动清理与改稿核对（`fix` + `verify`）

`dislop fix --auto` 只单轮删掉经过校验的 `safe` 项（首尾客套话、`[oaicite:1]`、整句空话和“值得注意的是，”这类句首铺垫），把 `[公司名称]`、`[TODO: ...]` 和空链接留给作者自己补。改完稿后运行 `dislop verify`，跟原稿或 `git HEAD` 比一遍，检查数字、单位、百分比、网址、行内代码、专有名词、指标归属和增减方向有没有被改丢或写反。即使链接文字没变，它也会核对从文件中提取到的目标网址和邮箱地址。

合同和规程里，同一术语应当用同一种写法，步骤编号也要保留。`verify` 通过后仍要对照原文看谁负什么责任、何时履行。删掉“当日闭馆前”这样的期限，工具可能察觉不到。

<p align="center">
  <img src="./assets/demos/fix-verify-zh-v3.gif" alt="dislop fix --auto 自动清理与 dislop verify 改稿核对：拦下改丢数字的坏改写，放行事实完整的改稿" width="960">
</p>

对仓库里的中文样本 [`slop-samples/zh-CN.md`](./slop-samples/zh-CN.md) 预览自动清理差异：

```bash
dislop fix slop-samples/zh-CN.md --auto --dry-run --no-llm
```

```diff
--- a/slop-samples/zh-CN.md
+++ b/slop-samples/zh-CN.md
@@ -1,9 +1,7 @@
-当然可以！以下是为您润色后的第三季度存储集群迁移复盘报告。
-
 # 第三季度存储层迁移复盘纪要
 
-在当今数字化转型加速推进的时代浪潮下，这一举措无疑具有举足轻重的战略意义。根据您提供的会议纪要，我已将 [公司名称]（合作方某某科技）的核心发现梳理如下 [oaicite:1]。
+根据您提供的会议纪要，我已将 [公司名称]（合作方某某科技）的核心发现梳理如下。
 
-值得注意的是，PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。为什么这一点如此重要？通过 `--pool-mode=transaction` 启用事务级连接池后，空闲连接内存开销降低了 64%，且未中断任何活跃会话。
+PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。为什么这一点如此重要？通过 `--pool-mode=transaction` 启用事务级连接池后，空闲连接内存开销降低了 64%，且未中断任何活跃会话。
 
 这不是一次简单的参数微调，而是核心结账链路可靠性基线的重建。请在周五前查阅 [故障时间线](#) 或打开 [值班应急手册]()，并将后续压测核验指派给 [TODO: 确认故障负责人]。
@@ -13,6 +11,3 @@
 方案 A：周二将连接池参数灰度至欧洲分片。 / 方案 B：等账单冻结窗口结束后再推欧洲分片。待 SRE 团队签字确认后在此处补上第三季度错误预算消耗率。
 
-展望未来，我们将继续砥砺前行，构筑更加稳健的数字底座！
-
-希望以上内容对您有所帮助！如果您需要进一步调整，请随时告诉我。
```

<details>
<summary>展开 <code>slop-samples/zh-CN.md</code> 的完整离线检查输出（<code>8 处硬伤，6 条建议</code>）</summary>

```bash
dislop check slop-samples/zh-CN.md --no-llm --format agent
```

```text
# dislop file=slop-samples/zh-CN.md engine=deterministic defects=8 suggestions=6
[P1-S1|L1] DEFECT(error,safe) zh/core/artifact-qa/chatbot-artifact
  quote: "当然可以！以下是为您润色后的第三季度存储集群迁移复盘报告。"
  reason: 正文中遗留了 AI 对话寒暄开场或客套收尾壳，可直接安全删除。
  fix: DELETE
[P3-S2|L5] DEFECT(error,safe) common/core/artifact-qa/chatbot-citation-leak
  quote: "[oaicite:1]"
  reason: Internal AI search/citation token leaked into output text.
  fix: DELETE
[P3-S2|L5] DEFECT(error,manual) zh/core/artifact-qa/unfilled-placeholder
  quote: "[公司名称]"
  reason: 正文中存在未替换的中文模板占位符或默认假文。
  prompt: 发稿前请将“[公司名称]”替换为真实信息，或直接删去该未完成句。
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/unfilled-placeholder
  quote: "[TODO: 确认故障负责人]"
  reason: Unfilled developer or template token left in deliverable.
  prompt: Replace '[TODO: 确认故障负责人]' with the real value before publishing, or remove the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/empty-link-target
  quote: "[值班应急手册]()"
  reason: Link has an empty destination URL.
  prompt: Provide a valid destination URL or unwrap the link.
[P9-S1|L17] DEFECT(error,safe) zh/core/artifact-qa/chatbot-artifact
  quote: "希望以上内容对您有所帮助！"
  reason: 正文中遗留了 AI 对话寒暄开场或客套收尾壳，可直接安全删除。
  fix: DELETE
[P9-S2|L17] DEFECT(error,safe) zh/core/artifact-qa/chatbot-artifact
  quote: "如果您需要进一步调整，请随时告诉我。"
  reason: 正文中遗留了 AI 对话寒暄开场或客套收尾壳，可直接安全删除。
  fix: DELETE
[P5-S2|L9] DEFECT(warning,manual) common/core/artifact-qa/placeholder-dead-link
  quote: "[故障时间线](#)"
  reason: Placeholder non-navigating link target '#'.
  prompt: Wire a real destination URL or use a <button type="button"> control.
[P3-S1|L5] SUGGESTION(strong,safe) zh/core/prose/hollow-transition
  quote: "在当今数字化转型加速推进的时代浪潮下，这一举措无疑具有举足轻重的战略意义。"
  reason: 零信息增量的宏大叙事套话，执行破坏性删除测试后不影响上下文事实与因果推进。
  fix: DELETE
[P5-S1|L9] SUGGESTION(strong,review) zh/core/prose/unprompted-negation
  quote: "这不是一次简单的参数微调，而是核心结账链路可靠性基线的重建。"
  reason: 移除无前文语境支撑的“不是…而是…”伪深刻对比壳，直接陈述后半句内容。
  fix: "这是核心结账链路可靠性基线的重建。"
[P8-S1|L15] SUGGESTION(strong,safe) zh/core/prose/hollow-transition
  quote: "展望未来，我们将继续砥砺前行，构筑更加稳健的数字底座！"
  reason: 零信息增量的宏大叙事套话，执行破坏性删除测试后不影响上下文事实与因果推进。
  fix: DELETE
[P4-S1|L7] SUGGESTION(moderate,safe) zh/core/prose/throat-clearing
  quote: "值得注意的是，PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。"
  reason: 删去无实质信息的句首套话铺垫，直接进入具体陈述。
  fix: "PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。"
[P4-S2|L7] SUGGESTION(moderate,review) zh/core/prose/rhetorical-self-qa
  quote: "为什么这一点如此重要？"
  reason: 移除机械的助手式自问过渡句，让后一句直接给出结论。
  fix: DELETE
[P6-S1|L11] SUGGESTION(moderate,manual) zh/core/prose/four-char-slogan-triad
  quote: "全面赋能、协同联动、闭环管理"
  reason: 连续堆砌三个及以上空洞四字套话排比，缺乏具体动作或边界信息。
  prompt: 删去四字口号排比串，保留或改写为原文中实际发生的具体改动：[填入具体机制或动作]
```

</details>

## 快速上手与 CI 接入

```bash
# 1. 只读检查当前目录（默认离线运行，不上传文件；Python 环境可跑 uvx dislop check .）
npx --yes dislop check .

# 2. 按体裁输出紧凑结果供 Agent 读取（支持 tech-doc / essay / wechat-im / social-post）
npx --yes dislop check docs/ --genre tech-doc --format agent
npx --yes dislop check reply.txt --genre wechat-im --no-llm

# 3. 在终端逐块交互审阅并修改（支持 y/n/e/p/a/A/s/u/q 快捷键）
npx --yes dislop fix draft.md

# 4. 自动清掉能安全删除的内容，并备份原文件
npx --yes dislop fix draft.md --auto --backup

# 5. 跟 git HEAD 原稿比对，确认数字、单位、链接和代码没有被改丢
npx --yes dislop verify --git HEAD draft.md

# 6. 只检查相对 origin/main 改动过的文件，并输出 GitHub Actions 行内标注
npx --yes dislop check --since origin/main --no-llm --format github --report-unused-ignores
```

[在线工作台](https://dislop.com/zh/)可以直接打开 Word、PPT、PDF 和网页文件。本地检查无需登录，浏览器在当前标签页里运行规则，不上传文件。

<details>
<summary>查看浏览器工作台审校演示</summary>

<p align="center">
  <img src="./assets/demos/workbench-live-zh-v3.gif" alt="导出说明改前和改后。改稿保留了超过 500,000 行的适用条件和最长 12 分钟的时限。" width="960">
</p>

</details>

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
      - uses: dislop-ai/dislop@v1.3.8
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
dislop demo [--doc-lang en|zh] [--json]     运行自带的离线演示（检查 -> 自动清理 -> 核对数字和链接）
dislop check <files/globs... | -> [options] 只读检查（`-` 从 stdin 读取，配 `--stdin-filename`；`--changed` / `--since <ref>` 只查 Git 变更）
dislop fix <files/globs...> [options]       终端逐块交互审阅，或批量自动清理安全项（`--auto`）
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
