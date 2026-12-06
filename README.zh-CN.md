# dislop

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/banner-zh-dark.svg">
    <img src="./assets/banner-zh-light.svg" alt="dislop — 去 AI 味才是真正的生产力！" width="100%">
  </picture>
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="https://dislop.com/zh/">在线工作台</a> ·
  <a href="https://dislop.com/zh/guides/">中文指南</a> ·
  <a href="https://dislop.com/zh/rules/">规则目录</a> ·
  <a href="https://dislop.com/zh/awesome/">去 AI 味工具清单</a> ·
  <a href="https://www.npmjs.com/package/dislop">npm</a> ·
  <a href="https://pypi.org/project/dislop/">PyPI</a>
</p>

**去 AI 味才是真正的生产力！**

AI 写完的文档、网页、PPT 和 PDF，经常夹着开头寒暄、空死链、漏进 `.docx`/`.pptx` 的裸 `**星号**`，以及一眼就能看出的固定套话。`dislop` 直接在本地把这些问题标出来（基于 Node.js `>= 20`，零第三方运行时依赖，默认不上传文件；Python 环境也可直接运行 `uvx dislop`）。无需克隆仓库，直接跑一遍 3 秒本地演示或管道检查：

```bash
# 1. 在任意目录运行 3 秒闭环演示（离线检查 -> 自动剥壳 -> 事实闸门核验）
npx --yes dislop demo --doc-lang zh

# 2. 或直接把两行 AI 草稿经 stdin 喂给检查器（命中寒暄硬伤返回退出码 1）
printf '好的，以下是为您整理的发版说明。\n值得注意的是，v2.4 部署重试最多 8 次。\n' | npx --yes dislop check - --no-llm
```

<p align="center">
  <img src="./assets/demos/cli-check-zh-v3.gif" alt="dislop CLI 本地离线检查：原稿硬伤退出码 1，删去寒暄壳后复检退出码 0" width="960">
</p>

## 它怎么工作

- 遗留的 AI 客套寒暄、`[公司名称]` / `[TODO]` 占位符、`[oaicite:1]` 引用残片、HTML `href="#"` 死链、漏进 Word/PPT 的裸 Markdown 归为硬伤 `Defect`（默认 `Defect: error` 未解决返回退出码 `1`，传入 `--fail-on warning` 时连带拦截 PPT 字号缩至 `68%`、SVG 缺失 `viewBox`、Markdown `[链接](#)` 等 `Defect: warning`）。宏大空话、句首铺垫、“不是……而是……”等文风提醒归为文风建议 `Suggestion`（始终返回退出码 `0`，不打断 CI）。
- 17 套内置规则包放在 `packs/<语言或通用域>/<core|modality|genre>/<名称>` 下（覆盖 `common/*`、`zh/*`、`en/*`）。基础包（`artifact-qa`、`prose`）、格式包（`web-ui`、`slide-deck`）以及按需开启的体裁包（`tech-doc`、`essay`、英文社媒短帖包 `social-post`，以及中文微信与即时沟通包 `wechat-im`）按当前文件按需加载。
- 默认 `--engine local` 毫秒级跑完离线规则，零外网上传；装了 [Ollama](https://ollama.com) 还可以拉取本地小模型（`dislop model pull`）。需要更深层语义排查时，再按需切到 `--engine byok`（OpenAI 兼容接口、Anthropic、Gemini、本地代理）或 `--engine cloud`（`dislop login`），首次外发域名会先弹确认。
- `dislop fix --auto` 单轮剥离经过安全校验的寒暄壳与空话，`dislop verify` 把修改后的稿子和原稿或 `git HEAD` 逐项比对，确认数字、单位、百分比、网址、行内代码、专有名词、主语指标绑定以及增减方向没有被改丢或改反。

<p align="center">
  <img src="./assets/demos/fix-verify-zh-v3.gif" alt="dislop fix --auto 自动剥壳与 dislop verify 事实闸门：拦截漏掉数字的坏改写，干净改稿通过退出码 0" width="960">
</p>

不想装命令行时，也可直接在浏览器打开免登录工作台 [dislop.com/zh/](https://dislop.com/zh/) 试查文档、HTML、Word、PPT、PDF 和图片：

<p align="center">
  <img src="./assets/demos/workbench-live-zh-v3.gif" alt="dislop.com 浏览器离线工作台操作实录：切换原稿、二阶反转口号与干净稿并核对差异" width="960">
</p>

架构原理、提示词安全与配置隔离细节见 [docs/architecture.md](./docs/architecture.md)；自定义规则包开发见 [CONTRIBUTING.md](./CONTRIBUTING.md)；仓库里的中英文测试样本在 [slop-samples/](./slop-samples/)（[`zh-CN.md`](./slop-samples/zh-CN.md)、[`en.md`](./slop-samples/en.md)）。

## `dislop` 明确不查什么（干净对照基准集）

不少去 AI 味工具靠禁用词表（比如见“赋能”“显著”“核心”就报错）或机械的句长方差指标卡稿。真人工程师和编辑在 AI 出现之前本来就会用这些词，误报一多，大家很快就会把检查工具关掉。

在仓库自带的离线多模态干净对照基准集（[benchmarks/REPORT.md](./benchmarks/REPORT.md)，共 123 份样本，用 `dislop` 自身规则跑分）上，默认规则为 **0 误报**（`0/19` 硬伤干净对照误报、`0/34` 建议干净对照误报）：

- 默认正文规则只标“删掉也不丢任何事实的空话”和“结构固定的 AI 套话壳”。
- 只要句子落在了具体事实或业务动作上，不会因为出现某个抽象动词就误报。
- 体裁规则（`--genre tech-doc`、`--genre essay`、`--genre social-post`、`--genre wechat-im`）默认不强开，技术方案不会按散文或短帖标准来审，群聊短消息也不会按长文来判。

## 快速上手

```bash
# 1. 只读检查当前目录（默认本地运行，零上传；Python 环境可用 uvx dislop check .）
npx --yes dislop check .

# 2. 按体裁输出面向 Agent 的紧凑结果（支持 tech-doc / essay / wechat-im）
npx --yes dislop check docs/ --genre tech-doc --format agent
npx --yes dislop check reply.txt --genre wechat-im --no-llm

# 3. 终端逐块交互审校（支持 y/n/e/p/a/A/s/u/q 快捷键）
npx --yes dislop fix draft.md

# 4. 非交互批量清理确定性安全项并备份原文件
npx --yes dislop fix draft.md --auto --backup

# 5. 核对改稿前后所有数字、单位和链接是否守恒
npx --yes dislop verify --git HEAD draft.md

# 6. 输出 GitHub Actions PR 增量行内标注并排查失效的忽略注释
npx --yes dislop check --since origin/main --no-llm --format github --report-unused-ignores
```

### Agent 客户端与命令行插件一键安装

一键安装内置的 5 项场景 Skills 与 OAuth 2.1 远程 MCP（`https://dislop.com/mcp/oauth`，装完点击 Login 即可用 Google、GitHub 或邮箱验证码登录）：

```bash
# Google Antigravity
agy plugin install https://github.com/dislop-ai/dislop

# Claude Code (2.1.275+)
/plugin install dislop --marketplace dislop-ai/dislop

# OpenAI Codex
codex plugin marketplace add https://github.com/dislop-ai/dislop
codex plugin add dislop@dislop-ai

# Cursor（原生 .cursor-plugin/）与腾讯 WorkBuddy / CodeBuddy
/plugin marketplace add dislop-ai/dislop
/plugin install dislop@dislop-ai

# Gemini CLI
gemini extensions install https://github.com/dislop-ai/dislop

# 跨宿主纯文档 Agent Skills（兼容 75+ 编码 Agent）
npx --yes skills add dislop-ai/dislop --skill dislop
```

纯离线本地 `stdio` MCP（`dislop-mcp`）与免登录确定性远程端点（`https://dislop.com/mcp`）配置详见 [llms-install.md](./llms-install.md)。

## 中文实战输出（基于 `slop-samples/zh-CN.md`）

以下输出均基于仓库内的中文测试样本 [slop-samples/zh-CN.md](./slop-samples/zh-CN.md) 采集。

### 用例 1：离线零 Token 确定性排查（`--no-llm`）

只跑 `common/core/artifact-qa`、`zh/core/artifact-qa` 与 `zh/core/prose` 的脚本规则（不加载提示词），毫秒级标出寒暄壳、内部引用标记 `[oaicite:1]`、未填占位符、空死链，以及宏大背景套话、句首铺垫、机械自问、“不是……而是……”对比壳和四字口号排比：

```bash
dislop check slop-samples/zh-CN.md --no-llm --format agent
```

<details>
<summary>展开完整确定性输出（8 处硬伤，6 条建议）</summary>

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

### 用例 2：一键安全剥离寒暄壳与零信息空话（`fix --auto --dry-run`）

`dislop fix --auto` 只自动清理标记为 `safe` 的确定性问题（单轮移除首尾助手寒暄、`[oaicite:1]`、宏大背景空话、文末口号与“值得注意的是，”前缀），完整保留 `142ms`、`18ms`、`64%`、`{{cluster_region}}` 等技术参数，并将 `[公司名称]`、`[TODO: 确认故障负责人]` 与空链接留给人工补齐：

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

### 用例 3：自有密钥语义审校（`--engine byok`）

在确定性规则基础上叠加模型语义排查，补抓绕过固定规则的隐性问题：交差过渡句（`根据您提供的会议纪要…` `[P3-S2|L5]`）、合作方占位假名（`某某科技` `[P3-S2|L5]`）、未二选一的方案草稿（`方案 A … / 方案 B …` `[P7-S2|L13]`）以及作者自留备忘（`[P7-S3|L13]`）：

```bash
dislop check slop-samples/zh-CN.md --engine byok --provider gemini --format agent
```

<details>
<summary>展开完整 BYOK 输出（8 处硬伤，10 条建议）</summary>

```text
# dislop file=slop-samples/zh-CN.md engine=byok:gemini-3.8-flash defects=8 suggestions=10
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
[P3-S2|L5] SUGGESTION(strong,review) zh/core/artifact-qa/implicit-assistant-framing
  quote: "根据您提供的会议纪要，我已将 [公司名称]（合作方某某科技）的核心发现梳理如下 [oaicite:1]。"
  reason: 向提示词提问者汇报的助手过渡句，并残留引用标记，不应出现在正式复盘文档中。
  fix: DELETE
[P5-S1|L9] SUGGESTION(strong,review) zh/core/prose/unprompted-negation
  quote: "这不是一次简单的参数微调，而是核心结账链路可靠性基线的重建。"
  reason: 移除无前文语境支撑的“不是…而是…”伪深刻对比壳，直接陈述后半句内容。
  fix: "这是核心结账链路可靠性基线的重建。"
[P7-S2|L13] SUGGESTION(strong,manual) common/core/artifact-qa/unchosen-draft-options
  quote: "/ 方案 B：等账单冻结窗口结束后再推欧洲分片。"
  reason: 正文中保留了头脑风暴期互斥的方案 A/B 草稿选项，未做最终定夺。
  prompt: 请在 [方案 A / 方案 B] 中二选一保留最终确定的执行方案，并删除未采纳的选项。
[P7-S3|L13] SUGGESTION(strong,manual) zh/core/artifact-qa/disguised-placeholder-prose
  quote: "待 SRE 团队签字确认后在此处补上第三季度错误预算消耗率。"
  reason: 正文中混入写给作者自己的待办备忘指令，非定稿内容。
  prompt: 请填入经 SRE 团队确认的具体 [第三季度错误预算消耗率]，或在发布前删除此待办说明。
[P8-S1|L15] SUGGESTION(strong,safe) zh/core/prose/hollow-transition
  quote: "展望未来，我们将继续砥砺前行，构筑更加稳健的数字底座！"
  reason: 零信息增量的宏大叙事套话，执行破坏性删除测试后不影响上下文事实与因果推进。
  fix: DELETE
[P3-S2|L5] SUGGESTION(moderate,manual) zh/core/artifact-qa/synthetic-example-entity
  quote: "某某科技"
  reason: 正式交付文档中残留了未替换的测试假名“某某科技”。
  prompt: 请将占位假名“某某科技”替换为真实的合作方机构名称，例如 [合作方真实名称]。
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
[P6-S1|L11] SUGGESTION(moderate,review) zh/core/prose/cooccurrence-padding
  quote: "本次架构升级实现了全面赋能、协同联动、闭环管理，具体收益包括：混沌演练自动主从切换耗时控制在 9 秒以内，工作节点峰值 RSS 内存低于 4.2GB，慢查询日志采样阈值收紧至 50ms。"
  reason: 连续堆叠‘全面赋能、协同联动、闭环管理’等空泛管理词，去除后不影响后续具体收益数据。
  fix: "本次架构升级的具体收益包括：混沌演练自动主从切换耗时控制在 9 秒以内，工作节点峰值 RSS 内存低于 4.2GB，慢查询日志采样阈值收紧至 50ms。"
```

</details>

### 用例 4：本地 Ollama 小模型离线审校（`--engine local`）

> **前置依赖（[Ollama](https://ollama.com)）：** 本地小模型语义检查（`--engine local` 大模型模式及 `dislop model pull`）依赖本机运行的 Ollama（默认监听 `http://127.0.0.1:11434/v1`）。本机未装或未启动 Ollama 时，CLI 会自动回退到离线确定性规则并提示安装步骤。

全程本机离线推理，零外部请求。哪怕 1.5B 小模型（`qwen2.5:1.5b`）在部分长句上出现归类噪声，`dislop` 也会把所有模型结果锁在 `SUGGESTION` 轨道（不阻断 CI），并把未通过事实校验的改写降级为 `manual`，确保 `dislop fix --auto` 不会改坏工程数据（需要更高本地中文精度可拉取 `qwen2.5-7b-instruct`）：

```bash
# 安装并启动 Ollama（macOS Homebrew 示例；Linux/Windows 详见 https://ollama.com）
brew install ollama
ollama serve &

# 拉取并注册本地 Ollama 模型后执行检查
dislop model pull qwen2.5-1.5b-instruct
dislop check slop-samples/zh-CN.md --engine local --format agent
```

<details>
<summary>展开本地 1.5B 原始输出（8 处硬伤，16 条建议）</summary>

```text
# dislop file=slop-samples/zh-CN.md engine=local:qwen2.5:1.5b defects=8 suggestions=16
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
[P1-S1|L1] SUGGESTION(strong,review) common/core/artifact-qa/unchosen-draft-options
  quote: "当然可以！以下是为您润色后的第三季度存储集群迁移复盘报告。"
  reason: 该段落保留了多个互斥的草稿选项，但作者未选择其中一个。
  fix: DELETE
[P2-S1|L3] SUGGESTION(strong,manual) common/core/artifact-qa/meta-editing-note
  quote: "第三季度存储层迁移复盘纪要"
  reason: 该段落中的编辑注释解释了为什么需要修改，但不属于最终发布的文档。
  prompt: 移除这些编辑注释，保留实际的文档内容。
[P3-S1|L5] SUGGESTION(strong,safe) zh/core/prose/hollow-transition
  quote: "在当今数字化转型加速推进的时代浪潮下，这一举措无疑具有举足轻重的战略意义。"
  reason: 零信息增量的宏大叙事套话，执行破坏性删除测试后不影响上下文事实与因果推进。
  fix: DELETE
[P3-S1|L5] SUGGESTION(strong,manual) zh/core/artifact-qa/implicit-assistant-framing
  quote: "在当今数字化转型加速推进的时代浪潮下，这一举措无疑具有举足轻重的战略意义。"
  reason: 该段落中的交差过渡句不属于最终发布的文档。
  prompt: 移除这些交差过渡句，保留实际的文档内容。
[P3-S2|L5] SUGGESTION(strong,manual) zh/core/artifact-qa/disguised-placeholder-prose
  quote: "根据您提供的会议纪要，我已将 [公司名称]（合作方某某科技）的核心发现梳理如下 [oaicite:1]。"
  reason: 该段落中的待办备忘录不是成品叙述，而是写给作者自己的待办备忘。
  prompt: 移除这些待办备忘录，保留实际的成品叙述。
[P4-S2|L7] SUGGESTION(strong,manual) zh/core/prose/unprompted-negation
  quote: "为什么这一点如此重要？"
  reason: 该段落中的伪深刻对比句壳不触发，因为前文确实存在旧观念或误解需澄清。
  prompt: 请去掉虚设的对立否定壳，仅用句中既有事实直接陈述。
[P5-S1|L9] SUGGESTION(strong,review) zh/core/prose/unprompted-negation
  quote: "这不是一次简单的参数微调，而是核心结账链路可靠性基线的重建。"
  reason: 移除无前文语境支撑的“不是…而是…”伪深刻对比壳，直接陈述后半句内容。
  fix: "这是核心结账链路可靠性基线的重建。"
[P5-S1|L9] SUGGESTION(strong,manual) zh/core/prose/hollow-transition
  quote: "这不是一次简单的参数微调，而是核心结账链路可靠性基线的重建。"
  reason: 该段落中的宏大叙事背景套话不触发，因为它是技术方案中的真实待讨论问题。
  prompt: 请移除空话铺垫，从具体事实、问题或结论直接切入。
[P8-S1|L15] SUGGESTION(strong,safe) zh/core/prose/hollow-transition
  quote: "展望未来，我们将继续砥砺前行，构筑更加稳健的数字底座！"
  reason: 零信息增量的宏大叙事套话，执行破坏性删除测试后不影响上下文事实与因果推进。
  fix: DELETE
[P4-S1|L7] SUGGESTION(moderate,safe) zh/core/prose/throat-clearing
  quote: "值得注意的是，PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。"
  reason: 删去无实质信息的句首套话铺垫，直接进入具体陈述。
  fix: "PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。"
[P4-S1|L7] SUGGESTION(moderate,manual) zh/core/artifact-qa/synthetic-example-entity
  quote: "值得注意的是，PostgreSQL 在 `{{cluster_region}}` 区域的 4 个只读副本上 p95 查询延迟从 142ms 降至 18ms。"
  reason: 该段落中的假名示例不触发，因为它们是教学文档或测试规范中的有意示例。
  prompt: 请替换为真实的机构、项目或责任人名称。
[P4-S2|L7] SUGGESTION(moderate,review) zh/core/prose/rhetorical-self-qa
  quote: "为什么这一点如此重要？"
  reason: 移除机械的助手式自问过渡句，让后一句直接给出结论。
  fix: DELETE
[P6-S1|L11] SUGGESTION(moderate,manual) zh/core/prose/four-char-slogan-triad
  quote: "全面赋能、协同联动、闭环管理"
  reason: 连续堆砌三个及以上空洞四字套话排比，缺乏具体动作或边界信息。
  prompt: 删去四字口号排比串，保留或改写为原文中实际发生的具体改动：[填入具体机制或动作]
[P6-S1|L11] SUGGESTION(moderate,manual) zh/core/prose/throat-clearing
  quote: "本次架构升级实现了全面赋能、协同联动、闭环管理，具体收益包括：混沌演练自动主从切换耗时控制在 9 秒以内，工作节点峰值 RSS 内存低于 4.2GB，慢查询日志采样阈值收紧至 50ms。"
  reason: 该段落中的元叙事赘语不触发，因为它是架构升级的具体收益。
  prompt: 请去掉元叙事起手式，保留核心陈述。
[P7-S1|L13] SUGGESTION(moderate,manual) zh/core/prose/moralizing-closer
  quote: "方案 A：周二将连接池参数灰度至欧洲分片。"
  reason: 该段落中的口号式收尾不触发，因为它是对未来展望的口号式收尾。
  prompt: 请移除口号式收尾，在最后一项具体结论或行动安排处自然收束。
[P9-S1|L17] SUGGESTION(hint,manual) zh/core/prose/rhetorical-self-qa
  quote: "希望以上内容对您有所帮助！"
  reason: 该段落中的机械的助手式自问自答过渡触发，但技术方案中真实待讨论的开放问题不触发。
  fix: "期待以上内容对您有所帮助！"
```

</details>

官方云端引擎（`--engine cloud`，配合 `dislop login`）现已支持 `dislop.report/1` 结构化返回，也可按需选用 `--engine byok` 或 `--engine local`。

## CLI 命令参考

```text
dislop demo [--doc-lang en|zh] [--json]     运行零克隆闭环演示（检查 -> 自动修补 -> 事实闸门核验）
dislop check <files/globs... | -> [options] 只读检查（支持 `-` 管道与 `--stdin-filename`、`--changed` / `--since <ref>`）
dislop fix <files/globs...> [options]       终端交互式逐块修补，或批量安全清理（`--auto`）
dislop verify <before> <after> [--json]     核对改稿前后数字、单位、极性反转、限定词与链接是否守恒
dislop verify --git [ref] <file> [--json]   对比 Git 历史版本校验当前工作区改稿安全性
dislop hook [--fail-on error|warning]       可选 Agent 钩子运行器（默认关闭；默认回合结束 Stop 模式，读 stdin 或 `--tool-event <json>`）
dislop init [--global] [--voice <glob>] [--hooks claude|codex|cursor [--mode stop|post-tool]]  初始化配置或可选 Agent 钩子
dislop login [--token <dslp_*>]             保存官方云端访问凭据
dislop logout                               清除本机保存的官方云端凭据
dislop voice <extract|show|clear> [files]   提取并管理个人写作风格基线（voice.json）
dislop model <list|pull|rm> [name]          管理本地 Ollama 小模型
dislop packs [list|show <id|path>|lint <path>] [--json]  查看、展开详情或校验内置与外部规则包
dislop doctor [--json]                      诊断当前路由、Ollama 状态、鉴权与规则包配置
dislop worklog <status|list|show|stats|reflect|clear>  查看本地工作记录与反思摘要
dislop mcp                                  启动本地 stdio MCP 服务（亦可直接运行 `dislop-mcp`）
```

常用参数：

- `--fail-on <none|error|warning>` 控制确定性 `Defect` 的 CI 退出码阈值（`Suggestion` 始终返回 `0`）。
- `--doc-lang <auto|en,zh,...>`、`--report-lang <auto|en|zh>`、`--modality <auto|prose,document,web-ui,slide-deck>` 与 `--genre <auto|tech-doc,essay,social-post,wechat-im>` 按维度选择规则包（支持逗号分隔）。旧参数 `--lang <val>` 保留为向后兼容别名，自动映射到 `--doc-lang`（以及 `en`/`zh` 的 `--report-lang`）并在 `stderr` 打印一行弃用提示。
- `--format <text|diff|json|agent|sarif|github>` 指定输出格式（`github` 输出 GitHub Actions 的 `::error` / `::warning` 行内标注）。
- `--report-unused-ignores` 标出行内未命中任何问题的 `<!-- dislop-disable ... -->` 忽略注释。
- `--no-ignore` 强制检查被 `.dislop.json` 的 `ignore` 排除的指定文件（若未加该参数且显式传入被忽略文件，会在 `stderr` 给出提示，不再静默跳过）。
- `--stdin-filename <name>` 指定管道输入的文件格式；`--changed` / `--since <ref>` 只检查 Git 变更文件。

## 分层配置边界（`~/.config/dislop/config.json` 与 `.dislop.json`）

仓库里共享的 `.dislop.json` 默认按受限权限运行：`routing` 只允许 `"local"` 或 `"off"`，支持按路径 `overrides`、`docLang`、`reportLang`、`modality`、`genre`、`extraPacks`、`rules`、`failOn`、`ignore` 与项目内 `.dislop/rules.json`。大模型供应商与本地凭据只能写在 `~/.config/dislop/config.json` 或未跟踪的 `.dislop.local.json` 中：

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

`overrides` 中的 `packs` 会替换匹配文件的场景规则包，但 `common/core/artifact-qa` 与对应语言的 `en/core/artifact-qa` 或 `zh/core/artifact-qa` 始终保留（仅需追加时请用 `extraPacks`）。目录扫描以及 `--changed`、`--since` 都会自动跳过 `.dislop/`。查看单包详情可运行 `dislop packs show <pack-id>`，校验项目自带规则包请运行 `dislop packs lint .dislop/<name>.pack.md`。

个人配置（`~/.config/dislop/config.json`）：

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
      "model": "qwen2.5:7b",
      "structuredOutput": "json_object",
      "maxInputTokens": 8000
    }
  }
}
```

## 可选：回合结束 Agent 钩子（默认关闭）

`dislop` 默认不安装每次编辑触发的写后钩子，避免在起草中途打断修改节奏。日常使用推荐配合 `SKILL.md` 在最终交付前运行 `dislop check`，或在 CI（`--format github` / `.pre-commit-hooks.yaml`）里做合入前卡点。

如需在 Claude Code、Codex 或 Cursor 中开启回合结束检查，`dislop init --hooks` 默认使用 `--mode stop`（仅在回合结束时扫描最近 60 秒内修改的交付物，并内置 `stop_hook_active` 防循环保护）。需要严格按次拦截写入的团队，可显式传入 `--mode post-tool`：

```bash
# 默认：仅在回合结束触发 Stop 钩子（运行前默认关闭）
npx --yes dislop init --hooks claude

# 按需开启：每次写入触发 PostToolUse / afterFileEdit 拦截
npx --yes dislop init --hooks claude --mode post-tool
```

## 参与贡献与自定义规则包

如需编写自定义规则包（分离式 `pack.json` + `scripts/` + `prompts/` 目录、零代码单文件 `<name>.pack.md` 或编程式 `definePack()` 插件），请查阅 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 开源许可

[Apache-2.0](./LICENSE)
