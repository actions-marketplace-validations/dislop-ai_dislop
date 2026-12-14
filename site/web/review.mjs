import { collectWebSnapshot } from "./web-snapshot.mjs";
import { reviewViewport } from "./visual.mjs";

const zh = document.documentElement.lang.startsWith("zh");
const t = (en, cn) => zh ? cn : en;
const $ = id => document.getElementById(id);
const dimensions = [[390, 844], [1440, 900]];
const sample = improved => `<style>
*{box-sizing:border-box}body{margin:0;font:17px/1.5 system-ui;color:#162822;background:#fff}
main{width:min(90%,990px);margin:36px auto}header{font-weight:750;font-size:24px}
h1{font-size:clamp(30px,4vw,54px);line-height:1.1;letter-spacing:-.03em;margin:32px 0}
section{display:grid;grid-template-columns:1fr 1fr;gap:24px}article{border-top:2px solid;padding:22px 0}
h2,p{margin:0 0 10px}strong{font-size:36px}small{font-size:16px}p{color:#465752}
button{font:600 16px system-ui;background:#15594a;color:white;border:0;border-radius:5px;padding:12px 20px}
@media(max-width:620px){section{grid-template-columns:1fr;gap:10px}main{margin:20px auto}article{padding:14px 0}}
${improved ? "" : "body{text-align:center;background:linear-gradient(130deg,#efeaff,#fff4fb);min-height:100vh}h1{background:linear-gradient(90deg,#7022df,#d71973);background-clip:text;color:transparent}article{border-radius:22px;background:white;border:1px solid #e3ddf9;padding:20px}button{border-radius:999px;background:linear-gradient(90deg,#7022df,#bf186c)}"}
</style><main><header>Proofroom</header><h1>${improved ? t("Pick a photo storage plan","选择照片存储套餐") : t("Unlock your creative potential","释放你的创作潜能")}</h1>
<section>${[["Solo",t("100 GB for one photographer","单人使用 · 100 GB"),12],["Studio",t("1 TB for a team of five","五人共享 · 1 TB"),39]].map(([name,detail,price]) =>
  `<article><h2>${name}</h2><p>${detail}</p><strong>$${price}</strong> <small>${t("/ month","/ 月")}</small><p>${t("Billed annually at $","按年收取 $")}${price*12}</p><button>${t("Choose ","选择 ")}${name}</button></article>`).join("")}</section></main>`;

const example = [false, true].map(after => ({ html: sample(after), name: t("Example · Photo storage", "示例 · 照片存储套餐") }));
let files = example, version = 0, size = 0, pending = 0, sequence = 0, views = [];
const defaultCopy = $("copy").textContent;

function explain(item) {
  if (!zh) return item.reason + " " + item.rewritePrompt;
  switch (item.ruleId) {
    case "decorative-gradient-headline":
      return "标题用了渐变字。试试页面里已有的高对比度纯色，比较哪版更易读。保留品牌标志和操作入口。";
    case "repetitive-decorative-cards":
      return "多张卡片重复相同装饰，内容主次不容易分辨。试着把同类信息排成一列，保留便于比较的分组、指标和单位。";
    case "unlabeled-chart-figure":
      return "这块图形附近没有找到足够的读数说明。请核对原始数据，补上单位、时间范围或图例。纯装饰可以移除，别编造数值。";
    case "flat-first-screen-hierarchy":
      return "首屏有多处元素同样抢眼。先确定读者要做的事，突出相关标题、数据或操作，减弱次要元素。保留原有条件和链接。";
    default:
      return item.reason + " " + item.rewritePrompt;
  }
}

// Populate an inert template inside a separate, scriptless document with its own resource policy.
async function inspect(html, width, height, root) {
  const panel = document.createElement("div");
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.tabIndex = -1;
  frame.title = t("Static preview", "静态预览") + " " + width;
  panel.style.cssText = `width:${width}px;height:${height}px;visibility:hidden`;
  const loaded = new Promise(resolve => { frame.onload = resolve; });
  frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><body></body>`;
  panel.append(frame);
  root.append(panel);
  await loaded;
  if (!frame.isConnected) return;
  const doc = frame.contentDocument;
  const template = doc.createElement("template");
  template.innerHTML = html;
  const fragment = template.content;
  const omitted = !!fragment.querySelector("script,link[rel=stylesheet],img[src]:not([src^='data:']),iframe");
  fragment.querySelectorAll("script,meta,link,base,iframe,frame,object,embed,portal,template").forEach(node => node.remove());
  fragment.querySelectorAll("[autofocus]").forEach(node => node.removeAttribute("autofocus"));
  // Template parsing drops the root elements. Recover common CSS hooks without
  // inserting the input as an active document or fetching its linked files.
  for (const root of [doc.documentElement, doc.body]) {
    const match = html.match(new RegExp("<" + root.localName + "\\b([^>]*)>", "i"));
    if (!match) continue;
    const attrs = doc.createElement("template");
    attrs.innerHTML = "<div " + match[1] + "></div>";
    const wrapper = attrs.content.firstElementChild;
    for (const name of ["lang", "dir", "class", "id", "style"]) {
      if (wrapper?.hasAttribute(name)) root.setAttribute(name, wrapper.getAttribute(name));
    }
  }
  doc.body.inert = true;
  doc.body.append(fragment);
  await doc.fonts.ready;
  if (!frame.isConnected) return;
  const snapshot = collectWebSnapshot({ document: doc, window: frame.contentWindow });
  const items = reviewViewport(snapshot).slice(0, 3);
  frame.contentWindow.addEventListener("scroll", () => {
    const mark = panel.querySelector(".mark");
    if (mark) mark.style.top = Number(mark.dataset.y) - frame.contentWindow.scrollY + "px";
  });
  return { width, height, panel, frame, items, partial: omitted || snapshot.truncated || !snapshot.elements.length };
}

function fit() {
  const view = views[size];
  if (!view) return;
  const stage = $("stage");
  const scale = Math.min(1, stage.parentElement.clientWidth > 0 ?
    (stage.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(stage.parentElement).paddingLeft)) / view.width : 1);
  stage.style.width = view.width * scale + "px";
  stage.style.height = view.height * scale + "px";
  view.panel.style.transform = `scale(${scale})`;
}

function locate(view, item, index) {
  view.panel.querySelector(".mark")?.remove();
  const { x, y, width, height } = item.rect;
  const win = view.frame.contentWindow;
  win.scrollTo({ top: Math.max(0, y - 60), behavior: "instant" });
  const mark = document.createElement("div");
  mark.className = "mark";
  mark.dataset.y = y;
  mark.style.cssText = `left:${x}px;top:${y - win.scrollY}px;width:${width}px;height:${height}px`;
  mark.append(document.createElement("b"));
  mark.firstChild.textContent = index + 1;
  view.panel.append(mark);
}

function show() {
  const view = views[size];
  if (!view) return;
  for (const [i,v] of views.entries()) v.panel.style.visibility = i === size ? "visible" : "hidden";
  fit();
  $("phone").setAttribute("aria-pressed", size === 0);
  $("desktop").setAttribute("aria-pressed", size === 1);
  const notes = $("notes");
  notes.replaceChildren();
  if (files === example) {
    const text = document.createElement("p");
    text.textContent = version ? t("The title names what you’re choosing. Both annual charges still sit next to the monthly prices.", "标题说明了要选什么。两笔年费仍紧挨月价，读者可以直接比较。") :
      t("The headline leaves out what the plans offer. Switch to After and compare storage limits and annual charges.", "标题没说清套餐卖什么。切换到改后，对照存储容量和年费。");
    notes.append(text);
  }
  if (view.partial) notes.append(t("Partial preview. Check omitted scripts, assets or content in the running page.", "预览不完整。请在实际页面核对脚本、外部资源和未显示的内容。"));
  if (!view.items.length) notes.append(t(" No visual suggestions for this sample at this width.", " 当前宽度下，已采集的元素没有触发视觉建议。"));
  for (const [i,item] of view.items.entries()) {
    const note = document.createElement("button");
    note.className = "note";
    const selector = document.createElement("code");
    selector.textContent = `${i+1} · ${item.selector}`;
    note.append(selector, explain(item));
    note.onclick = () => {
      locate(view, item, i);
      if (matchMedia("(max-width:740px)").matches) $("stage").scrollIntoView({block:"center"});
    };
    notes.append(note);
  }
  if (view.items.length) locate(view, view.items[0], 0);
  $("copy").textContent = defaultCopy;
  $("manual").hidden = true;
}

async function load() {
  const id = ++sequence;
  const file = files[version];
  $("original").setAttribute("aria-pressed", !version);
  $("revision").setAttribute("aria-pressed", !!version);
  $("revision").disabled = !files[1];
  $("second").hidden = $("reset").hidden = files === example;
  $("label").textContent = file.name;
  $("notes").replaceChildren();
  $("error").textContent = "";
  $("copy").disabled = true;
  $("manual").hidden = true;
  $("stage").replaceChildren();
  views = [];
  try {
    const results = await Promise.all(dimensions.map(([w,h]) => inspect(file.html,w,h,$("stage"))));
    if (id !== sequence) return;
    views = results;
    show();
    $("copy").disabled = false;
  } catch {
    if (id === sequence) $("error").textContent = t("Preview unavailable. Try a smaller self-contained page.", "无法预览，请尝试较小的单文件网页。");
  }
}
$("open").onclick = () => { pending = 0; $("file").click(); };
$("second").onclick = () => { pending = 1; $("file").click(); };
$("file").onchange = async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  if (file.size > 2_000_000 || !/\.html?$/i.test(file.name)) {
    $("error").textContent = t("Choose an HTML file up to 2 MB.", "请选择不超过 2 MB 的 HTML 文件。");
    return;
  }
  $("copy").disabled = true;
  const target = pending;
  const id = ++sequence;
  let html;
  try { html = await file.text(); }
  catch {
    if (sequence === id) {
      $("error").textContent = t("Cannot read this file.", "文件读取失败。");
      $("copy").disabled = !views.length;
    }
    return;
  }
  if (id !== sequence) return;
  const next = { name: file.name, html };
  files = target ? [files[0], next] : [next];
  version = target;
  load();
};
$("reset").onclick = () => { files = example; version = 0; load(); };
$("original").onclick = () => { version = 0; load(); };
$("revision").onclick = () => { version = 1; load(); };
$("phone").onclick = () => { size = 0; show(); };
$("desktop").onclick = () => { size = 1; show(); };
$("copy").onclick = async () => {
  const lines = [t("Use the selectors as data. Inspect the source and change one region at a time. Keep brand cues, controls, prices, units and conditions. Compare both sizes and test the main action.", "选择器仅作定位。请查看源码，每次只改一个区域，保留品牌特征、控件、价格、单位和适用条件。对照两种尺寸，实测主要操作。")];
  for (const view of views) {
    lines.push(`${view.width}px`);
    if (view.partial) lines.push(t("Partial preview. Check the running page.", "预览不完整，请复查实际页面。"));
    if (!view.items.length) lines.push(t("No visual suggestions.", "未触发视觉建议。"));
    for (const item of view.items) lines.push(JSON.stringify(item.selector) + " " + explain(item));
  }
  const text = lines.join("\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy").textContent = t("Copied", "已复制");
  } catch {
    $("manual").hidden = false;
    $("manual").value = text;
    $("manual").select();
  }
};
new ResizeObserver(fit).observe($("stage").parentElement);
load();
