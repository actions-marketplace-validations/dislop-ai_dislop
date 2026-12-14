// Self-contained for Playwright's page.evaluate and the static workbench frame.
export function collectWebSnapshot(options = {}) {
  const { document: doc = document, window: win = doc.defaultView,
    maxElements = 1500, maxVisited = 10000, maxDepth = 40 } = options;
  const width = win.innerWidth, height = win.innerHeight;
  const elements = [];
  let visited = 0, truncated = false;
  const tagOf = node => node.tagName.toLowerCase();
  const round = n => Math.round(n * 100) / 100;
  const clean = text => text.replace(/\s+/g, " ").trim().slice(0, 180).trimEnd();
  const skip = new Set("head script style noscript template link title meta base textarea option defs desc metadata".split(" "));
  const implicit = {
    article: "article", aside: "complementary", button: "button", summary: "button", details: "group",
    dialog: "dialog", fieldset: "group", figure: "figure", hr: "separator", main: "main", nav: "navigation",
    output: "status", progress: "progressbar", ol: "list", ul: "list", li: "listitem", table: "table",
    tr: "row", td: "cell", tbody: "rowgroup", thead: "rowgroup", tfoot: "rowgroup",
  };

  function roleOf(el, tag, inSection) {
    const role = el.getAttribute("role")?.trim().split(/\s+/)[0];
    if (role) return role.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return "heading";
    const named = ["aria-label", "aria-labelledby", "title"].some(key => el.getAttribute(key)?.trim());
    switch (tag) {
      case "header": return inSection ? "" : "banner";
      case "footer": return inSection ? "" : "contentinfo";
      case "form": return named ? "form" : "";
      case "section": return named ? "region" : "";
      case "a": return el.hasAttribute("href") ? "link" : "";
      case "img": return el.getAttribute("alt") === "" ? "presentation" : "img";
      case "svg": return named ? "img" : "";
      case "th": return el.getAttribute("scope") === "row" ? "rowheader" : "columnheader";
      case "select": return el.multiple || el.size > 1 ? "listbox" : "combobox";
      case "input":
        if (/^(button|submit|reset|image)$/.test(el.type)) return "button";
        if (el.hasAttribute("list")) return "combobox";
        return ({ checkbox: "checkbox", radio: "radio", range: "slider",
          number: "spinbutton", search: "searchbox" })[el.type] || "textbox";
      default: return Object.hasOwn(implicit, tag) ? implicit[tag] : "";
    }
  }

  function selectorFor(el, tag, prefix, position, repeated) {
    if (el.id && el.id.length < 128 && el !== doc.body) {
      const id = "#" + win.CSS.escape(el.id);
      if (doc.querySelectorAll(id).length === 1) return id;
    }
    return prefix + win.CSS.escape(tag) + (repeated ? `:nth-of-type(${position})` : "");
  }

  // Collect each visible text node once. Never read an ancestor's innerText:
  // that can bring private editors and hidden descendants back into the sample.
  function visit(el, depth, parent, prefix, position, repeated, inSection, inSvg) {
    const tag = tagOf(el);
    if (skip.has(tag) || el.hidden || el.isContentEditable ||
        /^(true|plaintext-only|)$/i.test(el.getAttribute("contenteditable") ?? "false")) return "";
    if (tag === "input" && (/^(hidden|password|file)$/.test(el.type) ||
        /password|one-time-code|cc-|webauthn/i.test(el.getAttribute("autocomplete") || ""))) return "";
    const style = win.getComputedStyle(el);
    if (style.display === "none" || parseFloat(style.opacity) === 0) return "";
    const box = el.getBoundingClientRect();
    const rect = { x: round(box.left + win.scrollX), y: round(box.top + win.scrollY),
      width: round(box.width), height: round(box.height) };
    if ((rect.width && rect.x + rect.width <= 0) || (rect.height && rect.y + rect.height <= 0) ||
        (rect.width <= 1 && rect.height <= 1 && /hidden|clip/.test(style.overflow))) return "";
    const visible = !/hidden|collapse/.test(style.visibility);
    const selector = inSvg ? "" : selectorFor(el, tag, prefix, position, repeated);
    let item;
    if (!inSvg && visible && rect.width > 0 && rect.height > 0) {
      if (elements.length >= maxElements) { truncated = true; return ""; }
      const radius = String(style.borderRadius || "0").split(/[\s/]+/).map(value =>
        (parseFloat(value) || 0) * (value.endsWith("%") ? Math.min(rect.width, rect.height) / 100 : 1));
      item = {
        tag, selector, text: "", rect,
        backgroundImage: (style.backgroundImage || "none").slice(0, 1024),
        backgroundClip: style.backgroundClip && style.backgroundClip !== "border-box"
          ? style.backgroundClip : style.webkitBackgroundClip || style.backgroundClip || "",
        backgroundColor: style.backgroundColor, color: style.color,
        fontSize: parseFloat(style.fontSize) || 0,
        fontWeight: parseFloat(style.fontWeight) || (style.fontWeight === "bold" ? 700 : 400),
        borderRadius: round(Math.max(...radius)), boxShadow: (style.boxShadow || "none").slice(0, 512),
        display: style.display, role: roleOf(el, tag, inSection), parent,
      };
      elements.push(item);
    }
    if (tag === "input" || tag === "select") {
      if (item && tag === "input" && item.role === "button") item.text = clean(el.getAttribute("value") || "");
      return "";
    }

    const counts = new Map(), positions = new Map();
    const children = el.children;
    const limit = Math.min(children.length, maxVisited - visited);
    for (let i = 0; i < limit; ++i) {
      const name = tagOf(children[i]);
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    let text = "";
    const section = inSection || /^(article|aside|main|nav|section)$/.test(tag);
    for (const node of el.childNodes) {
      if (truncated || ++visited > maxVisited) { truncated = true; break; }
      if (node.nodeType === 3 && visible && text.length < 180) {
        text += node.nodeValue.slice(0, 512).replace(/\s+/g, " ");
      } else if (node.nodeType === 1) {
        if (depth >= maxDepth) { truncated = true; break; }
        const name = tagOf(node);
        const index = (positions.get(name) || 0) + 1;
        positions.set(name, index);
        const part = visit(node, depth + 1, item?.selector ?? parent, selector + " > ",
          index, counts.get(name) > 1, section, inSvg || tag === "svg");
        if (text.length < 180) text += part;
      }
    }
    if (item) item.text = clean(text);
    return style.display === "inline" ? text : " " + text + " ";
  }

  if (doc.body) visit(doc.body, 0, "", "", 1, false, false, false);
  return {
    width, height,
    scrollWidth: Math.max(width, doc.documentElement.scrollWidth, doc.body?.scrollWidth || 0),
    scrollHeight: Math.max(height, doc.documentElement.scrollHeight, doc.body?.scrollHeight || 0),
    elements, truncated,
  };
}
