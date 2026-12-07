---
name: dislop
display_name: dislop 去AI味与文稿审校
display_name_en: dislop Anti-Slop Linter
description: "起草或修改周报、商业方案、公文通知、公众号长文、专栏随笔、述职 PPT（.pptx）、Word 报告（.docx）、PDF 及网页界面时使用：清除 AI 寒暄残留、未填占位符、空洞公文套话和模板化页面，同时严格保留所有数字、单位、限定词与链接。"
description_zh: "审校周报、商业方案、公众号文章、述职 PPT、Word 与网页原型：清除 AI 寒暄壳、未填占位符、公文套话与死链，严守数字、单位与链接零丢失。"
description_en: "Audit docs, articles, slides, Word files, and web UI to remove AI slop, unfilled placeholders, and dead links while keeping every number and link intact."
examples_zh:
  - "审校这篇公众号草稿，删掉开头的客套寒暄、空泛背景铺垫和升华结尾，保留所有数据和案例"
  - "把这份周报和商业方案改得平实直接，拆掉公文套话与未填占位符，核对金额和百分比零丢失"
  - "检查这份述职 PPT、Word 报告和落地页原型，清理裸露的 Markdown 星号、单页字墙与空死链"
examples_en:
  - "Audit this article to remove AI filler, grand intros, and pull-quote closers while keeping every fact intact"
  - "Rewrite this weekly report and proposal in plain prose, clear placeholders, and verify all figures stay intact"
  - "Check my slides, Word report, and web prototype for raw Markdown leaks, word-walls, and dead links"
version: 1.3.5
author: "dislop-ai"
---

# dislop 去AI味与文稿审校技能

在起草新稿或修改存量交付物之前，先按当前任务的**文档体裁**读取对应的中文场景参考卡：

## 一、按场景读取参考卡

| 交付物类型 | 对应参考卡 | 重点解决的国内高频问题 |
|---|---|---|
| 周报、季度总结、商业方案、立项书、项目复盘、公文通知、工作邮件 | `@references/work-docs.md` | 开头寒暄残留、`[待补充]` 占位符、`重要抓手/全面赋能` 等四字黑话串、悬空倍数承诺 |
| 微信公众号文章、知乎/小红书深度图文、行业评论、人物特写、专栏随笔 | `@references/essay.md` | 宏大背景起手式、机械设问自答、`不是…而是…` 伪金句、文末强行拔高升华、半角标点混排 |
| 述职汇报 PPT（`.pptx`）、Word 方案与标书（`.docx`）、PDF 与排版长图 | `@references/office.md` | 正文裸露 `**星号**` / `## 井号`、`[配图建议]` 泄漏、空洞章节标题、单页字墙缩字、末页口号 |
| 活动落地页、小程序/Web 原型、管理后台、数据看板（HTML/CSS/JSX/SVG） | `@references/web-ui.md` | `<a href="#">` 空死链、无提示禁用按钮、无品牌依据的紫粉霓虹渐变、弥散光斑、胶囊墙 |

## 二、起草新文稿准则

1. **具体主语、可核验数字、一句只讲一件事**：第一句直接落到具体业务模块、时间节点、金额或指标，让句长随表达自然错开，靠具体事实立住文章，而不靠堆砌禁用词表避雷。
2. **句句有出处**：所有因果判断、数据和完成度均须对应已知素材或仓库文件，严禁脑补未提及的收益，也不得擅自升级确定性（例如把素材里的`预计`改成`已实现`）。
3. **保留边界限定词、禁留正文占位符**：原样保留`实测`、`预计`、`约`、`上限`、`截至`等限定词；缺失信息在文末单独列出待确认问题，不在正文里留 `[公司名称]`、`[TODO]` 或 `[待补充]`。

## 三、修改存量稿件准则

1. **克制下刀，保住人味**：原稿中本就平实通顺的句子、行业专有术语和作者个人口吻保持不动，绝不因为含普通抽象动词就整段重写。
2. **先清客观交付硬伤（`Defect`）**：优先删净 AI 对话头尾客套壳（如 `当然可以！以下是……`、`希望以上内容对您有所帮助！`）、内部引用残片（`[oaicite:1]`）、未填括号占位符、空死链，以及漏进 `.docx`/`.pptx`/`.html` 的裸 Markdown 符号。
3. **精准剔除套话而不换二阶口号（`Suggestion`）**：删去删掉后不影响任何事实的过渡废话与拔高收尾，拆解无语境铺垫的`不是 X，而是 Y`、`不仅…更是…`句壳；严禁把旧套话替换成生硬的三字短句口号。
4. **事实与数字严守恒（Fact Gate）**：修改前后逐一核对数字、金额、百分比、单位、增减方向、网址、行内代码与专有名词，确保零遗漏、零篡改。

## 四、工具联动与核验方式

涉及私有、保密或签署 NDA 的仓库（或仓库 `.dislop.json` 配置了 `"routing": "local"` / `"off"`）时，优先走本机离线 `dislop` CLI 或本地 stdio `dislop mcp`，不通过云端 `dislop_*` 连接器上传正文：

1. **已连接 `dislop` 云端连接器时**：先调 `dislop_check`（0 积分，按需传入 `genre: "tech-doc" | "essay" | "wechat-im"`）做确定性排查，按需调 `dislop_review` 获取多模型语体诊断（登录支持国内常用邮箱 6 位验证码直连或 GitHub 账号授权，原文零落盘、不用于训练），改完后调 `dislop_verify` 核验事实守恒。
2. **本机具备命令行工具时（可选离线零出网）**：若已安装 Node.js 20+，在最终交付前可通过国内镜像运行 `npx --yes --registry=https://registry.npmmirror.com dislop check <路径> --genre tech-doc --no-llm --format agent`（公众号/专栏用 `--genre essay`，微信/群聊短文案用 `--genre wechat-im`），改稿后运行 `dislop verify` 复核。
3. **始终交付干净成品**：直接输出修改定稿后的完整正文或代码，不要只回复工具名、命令或规则编号。
