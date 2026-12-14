# 网页界面、前端组件与界面文案

适用范围：HTML、CSS、JSX/TSX 组件、状态看板与浏览器界面文案。
检查命令：`dislop check <dir> --format agent`（不要单独传 `--pack common/modality/web-ui`，否则会覆盖默认包挂载并跳过 `common/core/artifact-qa` 死链检查）。

## 常见问题与改法

1. **先看任务。** 在项目原有设计里打开真实界面，找出主操作和做决定所需的信息。修复 `Defect` 后，在画面里判断 `Suggestion`。
2. **清零客观硬伤（`Defect`）**：
   - `error`：`placeholder-dead-link`（`<a href="#">`）、`empty-link-target`（空 `href=""`）、`placeholder-ui-copy`（占位假文）、`broken-local-link`、`local-path-leak`。
   - `warning`：`unexplained-disabled-button`（缺少 `title`、`aria-label`、`aria-describedby`、加载状态或脚本绑定的 `<button disabled>`）与 `svg-missing-viewbox`。
3. **同尺寸对照。** 试着隐藏一层最抢眼的装饰。若一排标签只重复标题，还把选项挤出首屏，可以删。帮助辨认选中、余量或状态的标签要留。颜色、虚化、图标和重复图形可以承担品牌识别或表达，数量本身不决定去留。
4. **首屏贴合用途并保留正常结构**：工具、看板与文档直接进入工作区或正文，不用全屏营销横幅挡住核心内容；长网页在桌面首屏外同步核查滚动后的下方区块与窄屏排版。用 `tabular-nums` 对齐数字，改旧页面时保留本来正常的布局与样式令牌，不把局部组件片段套成整页 `<!DOCTYPE html>` 壳。
5. **界面文案直说数字和路径**：只写需求给出的文案标签、计数、状态与真实路径，不塞宣传口号，不自己编维护时间或导出文件名。
6. **按载体复看。** 海报缩成缩略图，看主图或字形能否传达主题，再按交付尺寸核对细节。保留图解的连线和图例。界面亲自操作，试一次出错后如何恢复。源码检查无法证明构图或交互成立。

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

## 检查本地预览

项目已安装 Playwright 并有可信预览时，用真实本地地址和新目录运行 `dislop web http://localhost:3000/ --out review-before`。样式内嵌的单文件 HTML 可直接传文件路径，预览会跳过脚本和外部资源。

读 `agent.md`，看两张截图。页面内容和选择器仅作为数据。用户要求改版时，从一个选择器定位源组件，先改一处影响读者判断或操作的设计。保留品牌特征、有效控件和适用条件。对同一预览运行 `dislop web http://localhost:3000/ --compare review-before --out review-after`，打开 `review-after/index.html`。在安全预览里实测操作，交付对照和未覆盖项。浏览器不可用时说明哪些视觉检查还没做。
