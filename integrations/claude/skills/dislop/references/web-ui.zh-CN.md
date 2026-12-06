# 网页界面、前端组件与界面文案

适用范围：HTML、CSS、JSX/TSX 组件、状态看板与浏览器界面文案。
检查命令：`dislop check <dir> --format agent`（不要单独传 `--pack common/modality/web-ui`，否则会覆盖默认包挂载并跳过 `common/core/artifact-qa` 死链检查）。

## 常见问题与改法

1. **优先服从既有设计系统与选定参考**：项目原有的组件、样式令牌和选定的真实产品参考决定视觉方向与外观取舍。交付前必须清零 `Defect`，`Suggestion` 按实际设计意图批判取舍；确实属于品牌或业务表所需的样式，在项目 `.dislop.json` 的 `overrides` 按目录关闭对应规则。
2. **清零客观硬伤（`Defect`）**：
   - `error`：`placeholder-dead-link`（`<a href="#">`）、`empty-link-target`（空 `href=""`）、`placeholder-ui-copy`（占位假文）、`broken-local-link`、`local-path-leak`。
   - `warning`：`unexplained-disabled-button`（缺少 `title`、`aria-label`、`aria-describedby`、加载状态或脚本绑定的 `<button disabled>`）与 `svg-missing-viewbox`。
3. **清理无根据的模板装饰与套话（`Suggestion`）**：去掉无品牌依据的紫粉/紫青霓虹渐变（`neon-ai-gradient`）、弥散发光光斑（`glow-blob-backdrop`）、表格外 `4` 个及以上装饰性 `rounded-full` 胶囊（`pill-badge-soup`）、`3` 处及以上非浮层叠放的毛玻璃面板（`glassmorphism-overuse`）、标题前置装饰 Emoji（`emoji-feature-grid`），以及空洞口号和同义重复文案（`prompt-echo-copy`、`synthetic-testimonial-cliche`、`fabricated-stat-tile`、`redundant-card-subcopy`、`verbose-cta-label`）。
4. **首屏贴合用途并保留正常结构**：工具、看板与文档直接进入工作区或正文，不用全屏营销横幅挡住核心内容；长网页在桌面首屏外同步核查滚动后的下方区块与窄屏排版。用 `tabular-nums` 对齐数字，改旧页面时保留本来正常的布局与样式令牌，不把局部组件片段套成整页 `<!DOCTYPE html>` 壳。
5. **界面文案直说数字和路径**：只写需求给出的文案标签、计数、状态与真实路径，不塞宣传口号，不自己编维护时间或导出文件名。
6. **区分网页组件与海报、信息图、架构流程图**：单张海报或信息图不是演示文稿，不要建议“挪进演讲备注”；架构图和流程图里的连线与回路箭头属于结构关系，不要误判成多层套盒边框。

## 按目录关闭冲突规则示例

```json
{
  "overrides": [
    {
      "files": ["src/app/**"],
      "rules": { "pill-badge-soup": "off", "neon-ai-gradient": "hint" }
    }
  ]
}
```

## 三段对照

- **原稿**：``<div class="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"><span>AI 强力驱动</span><h2>3 座东侧大棚待通风</h2><a href="#">下载日志</a></div>``
- **改过头**：``<div class="backdrop-blur-md bg-white/30 border-l-4 border-purple-500"><span class="rounded-full">实时可信</span><a href="#">下载日志</a></div>``
- **改干净**：``<section class="panel"><h2>3 座东侧大棚待通风</h2><a href="/logs/greenhouse">下载日志</a></section>``

## 这些别删

- 原页面里真实可用的 `href` 路径、指定文案、指标数字与单位、设计令牌。
- 说明禁用原因的可见文字以及 `aria-describedby`、`title` 等可访问性属性。
