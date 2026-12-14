const PRIORITY_ORDER = Object.freeze({
  strong: 0,
  moderate: 1,
  hint: 2,
});

const GRADIENT_RE = /\b(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/i;
const CONIC_GRADIENT_RE = /\b(?:repeating-)?conic-gradient\s*\(/i;

// Browsers serialize named colors as computed color functions.
const NAMED_COLORS = Object.freeze({
  transparent: [0, 0, 0, 0],
  white: [255, 255, 255, 1],
  black: [0, 0, 0, 1],
});

const INTERACTIVE_TAGS = new Set(["a", "button", "input", "select", "textarea", "summary"]);
const INTERACTIVE_ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "option",
  "radio",
  "slider",
  "switch",
  "tab",
]);

const NON_CARD_ITEM_TAGS = new Set([
  "a",
  "b",
  "button",
  "caption",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "input",
  "kbd",
  "label",
  "p",
  "pre",
  "select",
  "small",
  "span",
  "strong",
  "svg",
  "table",
  "tbody",
  "td",
  "textarea",
  "th",
  "thead",
  "time",
  "tr",
]);

const CHART_CONTEXT_RE =
  /\b(?:chart|graph|plot|spark|trend|metric|stat|kpi|analytic|overview|traffic|source|revenue|sales|growth|usage|user|session|retention|cohort|funnel|conversion|latency|throughput|error|rate|volume|share|breakdown|distribution|weekly|monthly|daily|annual|quarter|performance|activity|event|report|benchmark)s?\b/i;

const PRICING_MARKER_RE =
  /(?:[$\u20AC\u00A3\u00A5]\s*\d|\b(?:usd|eur|gbp|cny|jpy)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:\/\s*(?:mo|month|yr|year|seat|user|member|tb|gb)|per\s+(?:month|year|seat|user|member))\b|\bbilled\s+(?:annually|monthly|yearly)\b|\bfree\s+(?:plan|tier|forever)\b|\bcustom\s+pricing\b)/i;

const AXIS_TICK_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|q[1-4]|w[0-9]{1,2}|week\s+\d+|day\s+\d+|20\d\d)\b/gi;

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hslToRgb(h, s, l) {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  if (sat === 0) {
    const gray = clampByte(light * 255);
    return [gray, gray, gray];
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const chan = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [clampByte(chan(hue + 1 / 3) * 255), clampByte(chan(hue) * 255), clampByte(chan(hue - 1 / 3) * 255)];
}

function parseColorToken(raw) {
  if (!raw || typeof raw !== "string") return null;
  const token = raw.trim().toLowerCase();
  if (!token || token === "none" || token === "currentcolor" || token === "inherit") return null;
  if (Object.hasOwn(NAMED_COLORS, token)) {
    const [r, g, b, a] = NAMED_COLORS[token];
    return { r, g, b, a, raw: token };
  }
  if (token.startsWith("#")) {
    const hex = token.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a, raw: token };
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a, raw: token };
    }
    return null;
  }
  const rgbMatch = token.match(/^rgba?\(\s*([^)]+)\)$/);
  if (rgbMatch) {
    const parts = rgbMatch[1]
      .replace(/\//g, " ")
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length >= 3) {
      const parseChan = (s) => (s.endsWith("%") ? clampByte((parseFloat(s) / 100) * 255) : clampByte(parseFloat(s)));
      const r = parseChan(parts[0]);
      const g = parseChan(parts[1]);
      const b = parseChan(parts[2]);
      const a =
        parts.length >= 4
          ? parts[3].endsWith("%")
            ? parseFloat(parts[3]) / 100
            : parseFloat(parts[3])
          : 1;
      if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a, raw: token };
    }
    return null;
  }
  const hslMatch = token.match(/^hsla?\(\s*([^)]+)\)$/);
  if (hslMatch) {
    const parts = hslMatch[1]
      .replace(/\//g, " ")
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length >= 3) {
      const h = parseFloat(parts[0]);
      const s = parseFloat(parts[1]) / 100;
      const l = parseFloat(parts[2]) / 100;
      const a =
        parts.length >= 4
          ? parts[3].endsWith("%")
            ? parseFloat(parts[3]) / 100
            : parseFloat(parts[3])
          : 1;
      if ([h, s, l, a].every(Number.isFinite)) {
        const [r, g, b] = hslToRgb(h, s, l);
        return { r, g, b, a, raw: token };
      }
    }
    return null;
  }
  if (/^(?:oklch|oklab|lab|lch|color)\(/.test(token)) {
    return { r: null, g: null, b: null, a: 1, raw: token.replace(/\s+/g, " ") };
  }
  return null;
}

function extractGradientStops(bgImage) {
  if (!bgImage || !GRADIENT_RE.test(bgImage)) return [];
  const stops = [];
  const tokenRe =
    /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]+\)|#[0-9a-f]{3,8}\b|\b[a-z]{3,16}\b/gi;
  const stripped = bgImage.replace(/\b(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/gi, "(");
  let match;
  while ((match = tokenRe.exec(stripped)) !== null) {
    const raw = match[0].toLowerCase();
    if (/^[a-z]+$/.test(raw) && !Object.hasOwn(NAMED_COLORS, raw)) continue;
    const parsed = parseColorToken(raw);
    if (parsed) stops.push(parsed);
  }
  return stops;
}

function hasDistinctGradientStops(bgImage) {
  const stops = extractGradientStops(bgImage);
  if (stops.length < 2) return false;
  for (let i = 0; i < stops.length; i += 1) {
    for (let j = i + 1; j < stops.length; j += 1) {
      const a = stops[i];
      const b = stops[j];
      if (a.r === null || b.r === null) {
        if (a.raw !== b.raw) return true;
        continue;
      }
      if ((a.a < 0.35 && b.a >= 0.6) || (b.a < 0.35 && a.a >= 0.6)) return true;
      if (a.a <= 0.05 && b.a <= 0.05) continue;
      const dist = Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
      if (dist >= 32) return true;
    }
  }
  return false;
}

function isTransparentColor(raw) {
  const parsed = parseColorToken(raw);
  if (!parsed) return !raw || raw === "transparent" || raw === "none";
  return parsed.a <= 0.04;
}

function hasStrongCtaFill(node) {
  if (GRADIENT_RE.test(node.backgroundImage)) return true;
  const parsed = parseColorToken(node.backgroundColor);
  if (!parsed || parsed.a <= 0.12) return false;
  if (parsed.r === null) return true;
  const spread = Math.max(parsed.r, parsed.g, parsed.b) - Math.min(parsed.r, parsed.g, parsed.b);
  if (spread >= 28) return true;
  return colorDistance(node.backgroundColor, effectiveBackdropColor(node)) >= 140;
}

function colorDistance(c1, c2) {
  const a = parseColorToken(c1);
  const b = parseColorToken(c2);
  if (!a || !b) return 0;
  if (a.r === null || b.r === null) return a.raw === b.raw ? 0 : 80;
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function hasBoxShadow(boxShadow) {
  if (!boxShadow || typeof boxShadow !== "string") return false;
  const s = boxShadow.trim().toLowerCase();
  if (!s || s === "none") return false;
  if (/^0(?:px)?\s+0(?:px)?\s+0(?:px)?(?:\s+0(?:px)?)?(?:\s|$)/.test(s)) return false;
  return true;
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function cloneRect(rect) {
  return {
    x: Number(rect.x) || 0,
    y: Number(rect.y) || 0,
    width: Number(rect.width) || 0,
    height: Number(rect.height) || 0,
  };
}

function rectContainsCenter(outer, inner) {
  const cx = inner.x + inner.width / 2;
  const cy = inner.y + inner.height / 2;
  return (
    outer.width >= inner.width &&
    outer.height >= inner.height &&
    cx >= outer.x - 1 &&
    cx <= outer.x + outer.width + 1 &&
    cy >= outer.y - 1 &&
    cy <= outer.y + outer.height + 1
  );
}

function buildSnapshotTree(snapshot) {
  const viewportWidth = Number(snapshot.width) > 0 ? Number(snapshot.width) : 1440;
  const viewportHeight = Number(snapshot.height) > 0 ? Number(snapshot.height) : 900;
  const nodes = [];
  const bySelector = new Map();

  for (let index = 0; index < snapshot.elements.length; index += 1) {
    const raw = snapshot.elements[index];
    if (!raw || typeof raw !== "object") continue;
    const rect = raw.rect && typeof raw.rect === "object" ? cloneRect(raw.rect) : null;
    const selector = typeof raw.selector === "string" ? raw.selector.trim() : "";
    const display = typeof raw.display === "string" ? raw.display.trim().toLowerCase() : "block";
    const visible =
      Boolean(rect) &&
      display !== "none" &&
      Number.isFinite(rect.width) &&
      Number.isFinite(rect.height) &&
      rect.width > 0 &&
      rect.height > 0;

    const node = {
      index,
      raw,
      tag: String(raw.tag || "div").trim().toLowerCase(),
      selector,
      text: String(raw.text || "").replace(/\s+/g, " ").trim(),
      rect: rect || { x: 0, y: 0, width: 0, height: 0 },
      hasValidTarget: Boolean(selector && rect),
      visible,
      backgroundImage: String(raw.backgroundImage || "none"),
      backgroundClip: String(raw.backgroundClip || "border-box").toLowerCase(),
      backgroundColor: String(raw.backgroundColor || "transparent"),
      color: String(raw.color || ""),
      fontSize: Number(raw.fontSize) > 0 ? Number(raw.fontSize) : 16,
      fontWeight: Number(raw.fontWeight) > 0 ? Number(raw.fontWeight) : 400,
      borderRadius: Number(raw.borderRadius) >= 0 ? Number(raw.borderRadius) : 0,
      boxShadow: String(raw.boxShadow || "none"),
      display,
      role: String(raw.role || "").trim().toLowerCase(),
      parentSelector: typeof raw.parent === "string" ? raw.parent.trim() : "",
      parentNode: null,
      children: [],
      _subtreeText: null,
      _descendants: null,
    };
    nodes.push(node);
    if (selector && !bySelector.has(selector)) {
      bySelector.set(selector, node);
    }
  }

  const anyExplicitParent = nodes.some((n) => Boolean(n.parentSelector));
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.parentSelector && bySelector.has(node.parentSelector)) {
      const candidate = bySelector.get(node.parentSelector);
      if (candidate !== node) {
        node.parentNode = candidate;
        candidate.children.push(node);
      }
    } else if (!anyExplicitParent && node.visible && node.tag !== "html" && node.tag !== "body") {
      let best = null;
      let bestArea = Infinity;
      for (let j = i - 1; j >= 0; j -= 1) {
        const prev = nodes[j];
        if (!prev.visible) continue;
        const area = prev.rect.width * prev.rect.height;
        const ownArea = node.rect.width * node.rect.height;
        if (area >= ownArea && area < bestArea && rectContainsCenter(prev.rect, node.rect)) {
          best = prev;
          bestArea = area;
        }
      }
      if (best) {
        node.parentNode = best;
        best.children.push(node);
      }
    }
  }

  for (const node of nodes) {
    if (node.visible && hasAncestor(node, (anc) => anc.display === "none")) {
      node.visible = false;
    }
  }

  return { nodes, bySelector, viewportWidth, viewportHeight };
}

function ancestorsOf(node) {
  const list = [];
  const seen = new Set([node]);
  let cur = node.parentNode;
  while (cur && !seen.has(cur) && list.length < 64) {
    seen.add(cur);
    list.push(cur);
    cur = cur.parentNode;
  }
  return list;
}

function hasAncestor(node, predicate) {
  for (const anc of ancestorsOf(node)) {
    if (predicate(anc)) return true;
  }
  return false;
}

function findAncestor(node, predicate) {
  for (const anc of ancestorsOf(node)) {
    if (predicate(anc)) return anc;
  }
  return null;
}

function descendantsOf(node) {
  if (node._descendants) return node._descendants;
  const out = [];
  const stack = [...node.children].reverse();
  const seen = new Set([node]);
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || seen.has(cur)) continue;
    seen.add(cur);
    out.push(cur);
    for (let i = cur.children.length - 1; i >= 0; i -= 1) {
      stack.push(cur.children[i]);
    }
  }
  node._descendants = out;
  return out;
}

function subtreeText(node) {
  if (node._subtreeText !== null) return node._subtreeText;
  const parts = [];
  if (node.text) parts.push(node.text);
  for (const child of node.children) {
    if (child.display === "none") continue;
    const ct = subtreeText(child);
    if (ct && !parts.some((existing) => existing.includes(ct))) {
      parts.push(ct);
    }
  }
  node._subtreeText = parts.join(" ").replace(/\s+/g, " ").trim();
  return node._subtreeText;
}

function effectiveBackdropColor(node) {
  for (const anc of ancestorsOf(node)) {
    if (!isTransparentColor(anc.backgroundColor)) return anc.backgroundColor;
  }
  return "rgb(255, 255, 255)";
}

function lowestCommonAncestor(items, fallback) {
  if (items.length === 0) return fallback;
  const firstChain = [items[0], ...ancestorsOf(items[0])];
  for (const candidate of firstChain) {
    if (!candidate.hasValidTarget || !candidate.visible) continue;
    const allInside = items.every(
      (item) => item === candidate || ancestorsOf(item).includes(candidate),
    );
    if (allInside) return candidate;
  }
  return fallback;
}

function isHeadingNode(node) {
  return /^h[1-3]$/.test(node.tag) || (node.role === "heading" && node.fontSize >= 20);
}

function isInteractiveNode(node) {
  return INTERACTIVE_TAGS.has(node.tag) || INTERACTIVE_ROLES.has(node.role);
}

function isInNavigationOrChrome(node) {
  return hasAncestor(
    node,
    (anc) =>
      anc.tag === "nav" ||
      anc.tag === "footer" ||
      anc.role === "navigation" ||
      anc.role === "contentinfo" ||
      ((anc.tag === "header" || anc.role === "banner") && anc.rect.height <= 96 && anc.rect.y <= 48),
  );
}

function isBrandWordmark(node) {
  const brandTokenRe = /(?:^|[.#_-])(?:brand|logo|wordmark)(?:$|[.#_-\s:])/i;
  if (brandTokenRe.test(node.selector) && node.fontSize <= 28) return true;
  if (
    node.fontSize <= 26 &&
    node.rect.y <= 96 &&
    (isInteractiveNode(node) || hasAncestor(node, (anc) => anc.tag === "a" || brandTokenRe.test(anc.selector)))
  ) {
    return true;
  }
  return isInNavigationOrChrome(node) && node.fontSize <= 28;
}

function makeFinding(ruleId, priority, targetNode, reason, rewritePrompt) {
  return {
    ruleId,
    priority,
    selector: targetNode.selector,
    rect: cloneRect(targetNode.raw.rect),
    reason,
    rewritePrompt,
  };
}

function detectGradientHeadlines(tree) {
  const { nodes, viewportHeight } = tree;
  const candidates = [];

  for (const node of nodes) {
    if (!node.visible || !node.hasValidTarget) continue;
    if (!/\btext\b/.test(node.backgroundClip)) continue;
    if (!GRADIENT_RE.test(node.backgroundImage)) continue;
    if (!hasDistinctGradientStops(node.backgroundImage)) continue;

    const text = subtreeText(node);
    if (text.length < 2) continue;
    if (isBrandWordmark(node)) continue;

    const headingSelf = isHeadingNode(node);
    const headingAncestor = findAncestor(node, isHeadingNode);
    const displayTitle =
      !headingSelf &&
      !headingAncestor &&
      node.fontSize >= 28 &&
      node.fontWeight >= 600 &&
      /\p{L}{3,}/u.test(text) &&
      !/^\s*[$\u20AC\u00A3\u00A5+-]?\d[\d,.\s%a-z]{0,5}\s*$/i.test(text) &&
      !hasAncestor(node, (anc) => anc.children.filter((c) => c.visible).length >= 3 && anc.rect.width >= 240);

    if (!headingSelf && !headingAncestor && !displayTitle) continue;
    candidates.push({ node, headingAncestor });
  }

  const results = [];
  const coveredHeadings = new Set();
  for (const { node, headingAncestor } of candidates) {
    if (hasAncestor(node, (anc) => candidates.some((c) => c.node === anc))) continue;
    const groupKey = headingAncestor || node;
    if (coveredHeadings.has(groupKey)) continue;
    coveredHeadings.add(groupKey);

    const isHero =
      (node.tag === "h1" || headingAncestor?.tag === "h1" || node.fontSize >= 32) &&
      node.rect.y < viewportHeight;
    const priority = isHero ? "strong" : "moderate";

    results.push(
      makeFinding(
        "decorative-gradient-headline",
        priority,
        node,
        `The ${Math.round(node.fontSize)}px headline uses gradient text. Check the lightest letters against the background.`,
        `Compare a solid color from the existing palette. Keep brand marks and nearby actions intact.`,
      ),
    );
    if (results.length >= 2) break;
  }

  return results;
}

function findCssBarChildren(node) {
  if (node.rect.width < 100 || node.rect.height < 44) return null;
  const visibleChildren = node.children.filter((c) => c.visible);
  if (visibleChildren.length < 4 || visibleChildren.length > 40) return null;

  const bars = visibleChildren.filter(
    (c) =>
      subtreeText(c) === "" &&
      c.children.filter((gc) => gc.visible).length === 0 &&
      (!isTransparentColor(c.backgroundColor) || GRADIENT_RE.test(c.backgroundImage)),
  );
  if (bars.length < 4 || bars.length < visibleChildren.length * 0.75) return null;

  const verticalBars = bars.every(
    (b) => b.rect.width >= 3 && b.rect.width <= 110 && b.rect.height >= 12,
  );
  if (verticalBars) {
    const heights = bars.map((b) => Math.round(b.rect.height));
    const xs = bars.map((b) => Math.round(b.rect.x));
    const distinctHeights = new Set(heights).size;
    const distinctXs = new Set(xs).size;
    const range = Math.max(...heights) - Math.min(...heights);
    if (distinctXs >= 4 && distinctHeights >= 3 && range >= 14) {
      return { kind: "bars", count: bars.length };
    }
  }

  const horizontalBars = bars.every(
    (b) => b.rect.height >= 12 && b.rect.height <= 64 && b.rect.width >= 16,
  );
  if (horizontalBars) {
    const widths = bars.map((b) => Math.round(b.rect.width));
    const ys = bars.map((b) => Math.round(b.rect.y));
    const distinctWidths = new Set(widths).size;
    const distinctYs = new Set(ys).size;
    const range = Math.max(...widths) - Math.min(...widths);
    if (distinctYs >= 4 && distinctWidths >= 3 && range >= 24) {
      return { kind: "bars", count: bars.length };
    }
  }

  return null;
}

function countNumericReadings(text) {
  if (!text) return 0;
  const matches = text.match(/(?:[$\u20AC\u00A3\u00A5]?\d[\d,.]*%?)/g);
  return matches ? matches.length : 0;
}

function countAxisTicks(text) {
  if (!text) return 0;
  const matches = text.match(AXIS_TICK_RE);
  return matches ? new Set(matches.map((m) => m.toLowerCase())).size : 0;
}

function resolveChartContextContainer(chartNode, allChartNodes, viewportWidth, viewportHeight) {
  const figureAnc = findAncestor(
    chartNode,
    (anc) =>
      (anc.tag === "figure" || anc.role === "figure") &&
      anc.visible &&
      !allChartNodes.some((other) => other !== chartNode && ancestorsOf(other).includes(anc)),
  );
  if (figureAnc) return figureAnc;

  let best = chartNode;
  for (const anc of ancestorsOf(chartNode)) {
    if (!anc.visible) continue;
    if (anc.tag === "body" || anc.tag === "html" || anc.tag === "main" || anc.tag === "aside") break;
    if (anc.rect.width > viewportWidth * 0.94) break;
    if (anc.rect.height > Math.max(viewportHeight * 0.85, chartNode.rect.height + 240)) break;
    const holdsOtherChart = allChartNodes.some(
      (other) => other !== chartNode && (other === anc || ancestorsOf(other).includes(anc)),
    );
    if (holdsOtherChart) break;
    best = anc;
  }
  return best;
}

function hasReadableChartContext(chartNode, contextContainer) {
  const scopeNodes = [contextContainer, ...descendantsOf(contextContainer)];
  const hasCompanionTable = scopeNodes.some(
    (n) => (n.tag === "table" || n.role === "table" || n.role === "grid") && n.visible && subtreeText(n).length >= 8,
  );
  if (hasCompanionTable) return true;

  const combinedText = subtreeText(contextContainer);
  if (countNumericReadings(combinedText) >= 2) return true;
  if (countAxisTicks(combinedText) >= 3) return true;

  const captionNode = scopeNodes.find((n) => n.tag === "figcaption" && n.visible);
  if (captionNode) {
    const words = subtreeText(captionNode).split(/\s+/).filter(Boolean);
    if (words.length >= 8 && !CHART_CONTEXT_RE.test(subtreeText(captionNode))) {
      return true;
    }
  }

  return false;
}

function detectUnlabeledCharts(tree) {
  const { nodes, viewportWidth, viewportHeight } = tree;
  const rawCandidates = [];

  const mainCardCount = nodes.filter(
    (n) =>
      n.visible &&
      (n.borderRadius >= 8 || hasBoxShadow(n.boxShadow)) &&
      n.rect.width >= 160 &&
      n.rect.width <= viewportWidth * 0.75 &&
      !isInNavigationOrChrome(n),
  ).length;

  for (const node of nodes) {
    if (!node.visible || !node.hasValidTarget) continue;
    if (isInNavigationOrChrome(node)) continue;
    if (isInteractiveNode(node) || hasAncestor(node, isInteractiveNode)) continue;

    const barInfo = findCssBarChildren(node);
    if (barInfo) {
      rawCandidates.push({ node, kind: "bars", barCount: barInfo.count });
      continue;
    }

    const aspect = node.rect.height > 0 ? node.rect.width / node.rect.height : 0;
    if (
      CONIC_GRADIENT_RE.test(node.backgroundImage) &&
      hasDistinctGradientStops(node.backgroundImage) &&
      node.rect.width >= 72 &&
      node.rect.height >= 72 &&
      aspect >= 0.7 &&
      aspect <= 1.45
    ) {
      rawCandidates.push({ node, kind: "donut", barCount: 0 });
      continue;
    }

    if ((node.tag === "canvas" || node.tag === "svg") && node.rect.width >= 140 && node.rect.height >= 70) {
      const isFullBleedWallpaper =
        node.rect.width >= viewportWidth * 0.88 && node.rect.height >= viewportHeight * 0.72;
      if (isFullBleedWallpaper) continue;

      if (node.tag === "svg") {
        const inFigure = hasAncestor(node, (a) => a.tag === "figure" || a.role === "figure");
        const nearContext = findAncestor(
          node,
          (a) => a.rect.width <= viewportWidth * 0.94 && a.rect.height <= node.rect.height + 200,
        );
        const contextStr = `${node.selector} ${nearContext ? nearContext.selector : ""} ${nearContext ? subtreeText(nearContext) : ""}`;
        if (!inFigure && !CHART_CONTEXT_RE.test(contextStr) && mainCardCount < 2) {
          continue;
        }
      }
      rawCandidates.push({ node, kind: node.tag, barCount: 0 });
    }
  }

  const chartNodes = rawCandidates.map((c) => c.node);
  const results = [];
  const flaggedElements = new Set();

  for (const cand of rawCandidates) {
    if (hasAncestor(cand.node, (anc) => chartNodes.includes(anc))) continue;
    const contextContainer = resolveChartContextContainer(
      cand.node,
      chartNodes,
      viewportWidth,
      viewportHeight,
    );
    if (hasReadableChartContext(cand.node, contextContainer)) continue;

    const target =
      (contextContainer.tag === "figure" || contextContainer.role === "figure") &&
      contextContainer.hasValidTarget
        ? contextContainer
        : cand.node;
    if (flaggedElements.has(target)) continue;
    flaggedElements.add(target);

    const dims = `${Math.round(target.rect.width)}x${Math.round(target.rect.height)}px`;

    let reason;
    if (cand.kind === "bars") {
      reason = `The chart has ${cand.barCount} bars (${dims}) without visible axis ticks, units, or data values.`;
    } else if (cand.kind === "donut") {
      reason = `The ring chart (${dims}) renders a multi-stop conic gradient without visible slice labels, shares, or a legend.`;
    } else {
      reason = `No separate axis labels or values were found near this plot (${dims}). Check labels inside the graphic.`;
    }

    results.push(
      makeFinding(
        "unlabeled-chart-figure",
        "strong",
        target,
        reason,
        `Use the source data to label the axes or add a table. Keep verified values and units. Leave missing figures open.`,
      ),
    );
    if (results.length >= 2) break;
  }

  return { findings: results, flaggedCharts: flaggedElements, rawChartNodes: chartNodes };
}

function hasDecorativeIconTile(cardNode) {
  for (const desc of descendantsOf(cardNode)) {
    if (!desc.visible) continue;
    if (isInteractiveNode(desc)) continue;
    if (desc.rect.width < 22 || desc.rect.width > 72) continue;
    if (desc.rect.height < 22 || desc.rect.height > 72) continue;
    const ratio = desc.rect.width / desc.rect.height;
    if (ratio < 0.72 || ratio > 1.38) continue;
    const hasTileFill =
      desc.borderRadius >= 6 &&
      (!isTransparentColor(desc.backgroundColor) || GRADIENT_RE.test(desc.backgroundImage));
    if (!hasTileFill) continue;
    const text = subtreeText(desc);
    if (text.length <= 4 && !/\d{2,}/.test(text)) {
      return true;
    }
  }
  return false;
}

function isPricingOrRealComparison(items) {
  let pricedCount = 0;
  let interactiveCount = 0;
  let structuredListCount = 0;
  let statusCount = 0;

  for (const item of items) {
    const text = subtreeText(item);
    if (PRICING_MARKER_RE.test(text)) pricedCount += 1;

    const scope = [item, ...descendantsOf(item)];
    if (scope.some((n) => n.visible && isInteractiveNode(n))) {
      interactiveCount += 1;
    }
    if (scope.some((n) => n.role === "status" || n.role === "alert")) {
      statusCount += 1;
    }
    const listRows = scope.filter((n) => n.visible && (n.tag === "li" || n.tag === "dd" || n.tag === "tr"));
    if (listRows.length >= 3) {
      structuredListCount += 1;
    }
  }

  if (pricedCount >= 2) return true;
  if (interactiveCount >= 2) return true;
  if (statusCount >= 2) return true;
  if (structuredListCount >= 2) return true;
  return false;
}

function extractPeerCardItems(container) {
  const directVisible = container.children.filter((c) => c.visible);
  if (directVisible.length < 3 || directVisible.length > 12) return null;

  if (container.tag === "ul" || container.tag === "ol") {
    const unwrapped = directVisible.map((li) => {
      const inner = li.children.filter((c) => c.visible);
      return inner.length === 1 && !NON_CARD_ITEM_TAGS.has(inner[0].tag) ? inner[0] : li;
    });
    return unwrapped;
  }
  if (directVisible.some((c) => NON_CARD_ITEM_TAGS.has(c.tag))) return null;
  return directVisible;
}

function detectRepetitiveDecorativeCards(tree) {
  const { nodes, viewportWidth } = tree;
  const matchedGroups = [];

  for (const container of nodes) {
    if (!container.visible || !container.hasValidTarget) continue;
    if (NON_CARD_ITEM_TAGS.has(container.tag)) continue;
    if (
      container.tag === "nav" ||
      container.tag === "footer" ||
      container.tag === "form" ||
      isInNavigationOrChrome(container) ||
      hasAncestor(
        container,
        (a) =>
          a.tag === "table" ||
          a.tag === "form" ||
          a.role === "tablist" ||
          a.role === "menu" ||
          a.role === "listbox" ||
          a.role === "radiogroup" ||
          a.role === "toolbar",
      )
    ) {
      continue;
    }

    const items = extractPeerCardItems(container);
    if (!items || items.length < 3) continue;

    const widths = items.map((it) => it.rect.width);
    const heights = items.map((it) => it.rect.height);
    const medW = median(widths);
    const medH = median(heights);
    if (medW < 110 || medH < 56) continue;

    const uniformItems = items.filter(
      (it) =>
        Math.abs(it.rect.width - medW) <= medW * 0.16 &&
        Math.abs(it.rect.height - medH) <= medH * 0.24,
    );
    if (uniformItems.length < Math.max(3, Math.ceil(items.length * 0.8))) continue;

    const hasSharedRow = uniformItems.some((a, idx) =>
      uniformItems.some(
        (b, jdx) =>
          jdx > idx &&
          Math.abs(a.rect.y - b.rect.y) <= 12 &&
          Math.abs(a.rect.x - b.rect.x) >= medW * 0.7,
      ),
    );
    const medX = median(uniformItems.map((it) => it.rect.x));
    const isMobileStack =
      viewportWidth <= 640 && uniformItems.every((it) => Math.abs(it.rect.x - medX) <= 12);
    if (!hasSharedRow && !isMobileStack) continue;

    if (isPricingOrRealComparison(uniformItems)) continue;

    const backdrop = effectiveBackdropColor(container);
    const decoratedCards = uniformItems.filter((it) => {
      if (it.borderRadius < 12) return false;
      return (
        hasBoxShadow(it.boxShadow) ||
        hasDecorativeIconTile(it) ||
        !isTransparentColor(it.backgroundColor) ||
        GRADIENT_RE.test(it.backgroundImage) ||
        it.borderRadius >= 16
      );
    });

    const isBannerStatStrip =
      container.borderRadius >= 14 &&
      (GRADIENT_RE.test(container.backgroundImage) ||
        (!isTransparentColor(container.backgroundColor) &&
          colorDistance(container.backgroundColor, backdrop) >= 8)) &&
      uniformItems.every((it) => {
        const text = subtreeText(it);
        const wordCount = text.split(/\s+/).filter(Boolean).length;
        const maxFont = Math.max(it.fontSize, ...descendantsOf(it).map((d) => d.fontSize));
        return wordCount >= 2 && wordCount <= 8 && maxFont >= 26 && /\d/.test(text);
      });

    if (decoratedCards.length < 3 && !isBannerStatStrip) continue;

    matchedGroups.push({
      container,
      items: uniformItems,
      medW,
      medH,
      medRadius: median(uniformItems.map((it) => it.borderRadius)),
      isBannerStatStrip,
      iconTileCount: uniformItems.filter(hasDecorativeIconTile).length,
    });
  }

  const results = [];
  for (const group of matchedGroups) {
    const wrapsTighterGroup = matchedGroups.some(
      (other) =>
        other.container !== group.container &&
        ancestorsOf(other.container).includes(group.container),
    );
    if (wrapsTighterGroup) continue;

    const { container, items, medW, medH, medRadius, isBannerStatStrip, iconTileCount } = group;
    const dims = `~${Math.round(medW)}x${Math.round(medH)}px`;
    const reason = isBannerStatStrip
      ? `The banner repeats ${items.length} equal-width stat callouts (${dims}) without time windows, baselines, or drill-down links.`
      : `The grid repeats ${items.length} uniform rounded cards (${dims}, ${Math.round(medRadius)}px radius${iconTileCount >= 3 ? ", matching icon badges" : ""}) at equal visual weight without per-item actions or comparison terms.`;

    results.push(
      makeFinding(
        "repetitive-decorative-cards",
        "moderate",
        container,
        reason,
        `Try a compact list or table. Keep grouping that helps comparison and preserve labels, numbers and units.`,
      ),
    );
    if (results.length >= 2) break;
  }

  return results;
}

function isDistinctCardBox(node, backdrop, viewportWidth) {
  if (!node.visible || NON_CARD_ITEM_TAGS.has(node.tag)) return false;
  if (node.tag === "body" || node.tag === "html" || node.tag === "main") return false;
  if (isInNavigationOrChrome(node)) return false;
  if (node.rect.width < 130 || node.rect.height < 64) return false;
  if (node.rect.width > viewportWidth * 0.9) return false;
  if (node.role === "status" || node.role === "alert") return false;
  const distinctSurface =
    (!isTransparentColor(node.backgroundColor) && colorDistance(node.backgroundColor, backdrop) >= 8) ||
    GRADIENT_RE.test(node.backgroundImage);
  return (node.borderRadius >= 10 && (hasBoxShadow(node.boxShadow) || distinctSurface)) || hasBoxShadow(node.boxShadow);
}

function detectFirstScreenHierarchy(tree, chartOutcome) {
  const { nodes, viewportWidth, viewportHeight } = tree;
  const foldY = viewportHeight;

  const firstScreenNodes = nodes.filter(
    (n) => n.visible && n.rect.y < foldY - 24 && !isInNavigationOrChrome(n),
  );

  const h1 = firstScreenNodes.find(
    (n) =>
      n.hasValidTarget &&
      (n.tag === "h1" || (n.role === "heading" && n.fontSize >= 28)) &&
      subtreeText(n).length >= 2 &&
      n.rect.y < foldY * 0.75,
  );

  const bodyFontSamples = nodes
    .filter((n) => n.visible && (n.tag === "p" || n.tag === "li" || n.tag === "td") && subtreeText(n).length >= 12)
    .map((n) => n.fontSize);
  const bodySize = bodyFontSamples.length > 0 ? median(bodyFontSamples) : 16;

  const rawCards = firstScreenNodes.filter((n) =>
    isDistinctCardBox(n, effectiveBackdropColor(n), viewportWidth),
  );
  const leafCards = rawCards.filter(
    (card) => !rawCards.some((other) => other !== card && ancestorsOf(other).includes(card)),
  );

  if (h1) {
    const nonPricingCards = isPricingOrRealComparison(leafCards) ? [] : leafCards;
    const rivalCards = nonPricingCards.filter((card) => {
      if (ancestorsOf(h1).includes(card)) return false;
      const maxTextSize = Math.max(
        ...descendantsOf(card)
          .filter((d) => d.visible && subtreeText(d).length >= 1 && d.fontWeight >= 600)
          .map((d) => d.fontSize),
        0,
      );
      return maxTextSize >= h1.fontSize * 0.95;
    });

    if (rivalCards.length >= 3) {
      const topRivalFont = Math.max(
        ...rivalCards.map((card) =>
          Math.max(
            ...descendantsOf(card)
              .filter((d) => d.visible && subtreeText(d).length >= 1)
              .map((d) => d.fontSize),
            card.fontSize,
          ),
        ),
      );
      return [
        makeFinding(
          "flat-first-screen-hierarchy",
          "strong",
          h1,
          `The main heading (${Math.round(h1.fontSize)}px) fails to lead the first screen against ${rivalCards.length} equal-weight cards rendering ${Math.round(topRivalFont)}px figures.`,
          `Try leading with the table that answers the main question. Move secondary summaries below it. Keep existing navigation, metric values, and action destinations intact.`,
        ),
      ];
    }

    const subheadings = firstScreenNodes.filter(
      (n) =>
        n !== h1 &&
        !ancestorsOf(n).includes(h1) &&
        (/^h[2-4]$/.test(n.tag) || n.role === "heading") &&
        subtreeText(n).length >= 2,
    );
    const maxSubSize = subheadings.length > 0 ? Math.max(...subheadings.map((s) => s.fontSize)) : 0;

    if (h1.fontSize <= bodySize * 1.25 || (subheadings.length >= 3 && maxSubSize >= h1.fontSize * 0.9)) {
      const refLabel =
        subheadings.length >= 3 && maxSubSize >= h1.fontSize * 0.9
          ? `${subheadings.length} first-screen subheadings (${Math.round(maxSubSize)}px)`
          : `body copy (${Math.round(bodySize)}px)`;
      return [
        makeFinding(
          "flat-first-screen-hierarchy",
          "strong",
          h1,
          `The main heading (${Math.round(h1.fontSize)}px) sits too close in scale to ${refLabel} to establish a clear reading order.`,
          `Increase typographic contrast between the main title and subordinate headings or body text so the main page purpose reads first. Keep all existing section copy, conditions, and links unchanged.`,
        ),
      ];
    }
  }

  if (leafCards.length >= 6 && !isPricingOrRealComparison(leafCards)) {
    const areas = [...leafCards.map((c) => c.rect.width * c.rect.height)].sort((a, b) => b - a);
    const hasDominantLead = areas[0] >= areas[2] * 2.4;
    if (!hasDominantLead) {
      const fallback = nodes.find((n) => n.tag === "main" && n.hasValidTarget) || leafCards[0];
      const anchor = lowestCommonAncestor(leafCards, fallback);
      return [
        makeFinding(
          "flat-first-screen-hierarchy",
          "strong",
          anchor,
          `The first screen contains ${leafCards.length} similarly weighted card containers without a dominant primary table or lead view.`,
          `Give one primary table or workflow panel dominant space and demote secondary cards into compact list rows below. Keep all existing metrics, status notices, and working controls.`,
        ),
      ];
    }
  }

  const filledCtas = nodes.filter((n) => {
    if (!n.visible || !n.hasValidTarget) return false;
    if (n.rect.y >= foldY - 16) return false;
    if (!(n.tag === "a" || n.tag === "button" || n.role === "button")) return false;
    if (n.rect.width < 88 || n.rect.height < 30) return false;
    if (subtreeText(n).length < 2) return false;
    if (hasAncestor(n, (a) => a.role === "tablist" || a.role === "toolbar" || a.tag === "table")) return false;
    return hasStrongCtaFill(n) && n.fontWeight >= 600;
  });

  if (filledCtas.length >= 3) {
    const pricingScopedCtas = filledCtas.filter((cta) =>
      hasAncestor(cta, (anc) => PRICING_MARKER_RE.test(subtreeText(anc)) && anc.rect.width < viewportWidth * 0.6),
    );
    if (filledCtas.length - pricingScopedCtas.length >= 3) {
      const competing = filledCtas.filter((cta) => !pricingScopedCtas.includes(cta));
      const fallback = nodes.find((n) => n.tag === "main" && n.hasValidTarget) || competing[0];
      const anchor = lowestCommonAncestor(competing, fallback);
      return [
        makeFinding(
          "flat-first-screen-hierarchy",
          "moderate",
          anchor,
          `The first screen has ${competing.length} high-emphasis filled action buttons, splitting focus across competing primary actions.`,
          `Keep one primary filled button and restyle secondary actions as quiet outline or plain links. Preserve every button label, adjacent condition, and destination URL.`,
        ),
      ];
    }
  }

  for (const box of firstScreenNodes) {
    if (!box.hasValidTarget) continue;
    if (box.rect.width < 260 || box.rect.height < 130) continue;
    if (box.rect.width * box.rect.height < viewportWidth * viewportHeight * 0.12) continue;
    if (subtreeText(box) !== "") continue;
    const overlapsChart = chartOutcome.rawChartNodes.some(
      (cn) => cn === box || ancestorsOf(cn).includes(box) || ancestorsOf(box).includes(cn),
    );
    if (overlapsChart) continue;
    const blankShapes = descendantsOf(box).filter(
      (d) =>
        d.visible &&
        d.children.length === 0 &&
        (!isTransparentColor(d.backgroundColor) || GRADIENT_RE.test(d.backgroundImage)),
    );
    if (blankShapes.length >= 4) {
      return [
        makeFinding(
          "flat-first-screen-hierarchy",
          "moderate",
          box,
          `The preview (${Math.round(box.rect.width)}x${Math.round(box.rect.height)}px) renders ${blankShapes.length} blank wireframe shapes without readable product labels.`,
          `Replace the blank placeholder blocks with a labeled product table, real workflow preview, or concise example output. Keep nearby hero actions and verified product claims intact.`,
        ),
      ];
    }
  }

  return [];
}

/**
 * Deterministically review a rendered viewport snapshot for high-value P0 visual
 * hierarchy, decorative template layout, unlabeled chart/figure, and gradient-headline
 * issues, returning localized agent briefs with explicit keep guidance.
 *
 * @param {Object} snapshot
 * @returns {Array<{
 *   ruleId: string,
 *   priority: 'strong' | 'moderate' | 'hint',
 *   selector: string,
 *   rect: { x: number, y: number, width: number, height: number },
 *   reason: string,
 *   rewritePrompt: string
 * }>}
 */
export function reviewViewport(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !Array.isArray(snapshot.elements) || snapshot.elements.length === 0) {
    return [];
  }

  const tree = buildSnapshotTree(snapshot);
  if (tree.nodes.length === 0) return [];

  const gradientFindings = detectGradientHeadlines(tree);
  const chartOutcome = detectUnlabeledCharts(tree);
  const cardFindings = detectRepetitiveDecorativeCards(tree);
  const hierarchyFindings = detectFirstScreenHierarchy(tree, chartOutcome);

  const combined = [
    ...gradientFindings,
    ...chartOutcome.findings,
    ...hierarchyFindings,
    ...cardFindings,
  ];

  combined.sort((a, b) => {
    const pa = PRIORITY_ORDER[a.priority] ?? 9;
    const pb = PRIORITY_ORDER[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    if (a.rect.y !== b.rect.y) return a.rect.y - b.rect.y;
    return a.rect.x - b.rect.x;
  });

  return combined;
}
