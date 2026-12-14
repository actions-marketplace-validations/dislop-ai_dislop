import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { collectWebSnapshot } from "../src/runtime/web-snapshot.mjs";

const EXPECTED_ELEMENT_KEYS = [
  "tag",
  "selector",
  "text",
  "rect",
  "backgroundImage",
  "backgroundClip",
  "backgroundColor",
  "color",
  "fontSize",
  "fontWeight",
  "borderRadius",
  "boxShadow",
  "display",
  "role",
  "parent",
];

function createTextNode(value) {
  return { nodeType: 3, nodeValue: value };
}

function createFakeElement(tagName, opts = {}) {
  const attrs = new Map();
  for (const [k, v] of Object.entries(opts.attrs || {})) {
    attrs.set(k.toLowerCase(), String(v));
  }
  if (opts.id !== undefined) attrs.set("id", String(opts.id));

  const style = {
    display: "block",
    visibility: "visible",
    opacity: "1",
    backgroundImage: "none",
    backgroundClip: "border-box",
    backgroundColor: "rgba(0, 0, 0, 0)",
    color: "rgb(17, 24, 39)",
    fontSize: "16px",
    fontWeight: "400",
    borderRadius: "0px",
    boxShadow: "none",
    overflow: "visible",
    ...(opts.style || {}),
  };

  const rect = {
    left: 0,
    top: 0,
    width: 100,
    height: 32,
    ...(opts.rect || {}),
  };

  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id: attrs.get("id") || "",
    type: attrs.get("type") || opts.type || "",
    value: opts.value ?? attrs.get("value") ?? "",
    hidden: Boolean(opts.hidden) || attrs.has("hidden"),
    isContentEditable: Boolean(opts.isContentEditable),
    parentElement: null,
    parentNode: null,
    children: [],
    childNodes: [],
    _style: style,
    getAttribute(name) {
      const key = String(name).toLowerCase();
      return attrs.has(key) ? attrs.get(key) : null;
    },
    hasAttribute(name) {
      return attrs.has(String(name).toLowerCase());
    },
    getBoundingClientRect() {
      return { ...rect, x: rect.left, y: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height };
    },
  };

  if (typeof opts.text === "string") {
    el.childNodes.push(createTextNode(opts.text));
  }
  for (const child of opts.children || []) {
    if (typeof child === "string") {
      el.childNodes.push(createTextNode(child));
    } else {
      child.parentElement = el;
      child.parentNode = el;
      el.children.push(child);
      el.childNodes.push(child);
    }
  }
  return el;
}

function createFakeDocument(body, winOpts = {}) {
  const all = [];
  const walk = (node) => {
    if (!node || node.nodeType !== 1) return;
    all.push(node);
    for (const c of node.children || []) walk(c);
  };
  walk(body);

  const html = createFakeElement("html", {
    rect: { left: 0, top: 0, width: winOpts.width ?? 1280, height: winOpts.scrollHeight ?? 900 },
  });
  body.parentElement = html;
  body.parentNode = html;
  html.children = [body];
  html.childNodes = [body];
  html.clientWidth = winOpts.width ?? 1280;
  html.clientHeight = winOpts.height ?? 800;
  html.scrollWidth = winOpts.scrollWidth ?? 1280;
  html.scrollHeight = winOpts.scrollHeight ?? 2400;
  body.clientWidth = html.clientWidth;
  body.clientHeight = html.clientHeight;
  body.scrollWidth = html.scrollWidth;
  body.scrollHeight = html.scrollHeight;

  const doc = {
    documentElement: html,
    body,
    querySelectorAll(selector) {
      if (selector.startsWith("#")) {
        const raw = selector.slice(1).replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex) =>
          String.fromCodePoint(parseInt(hex, 16)),
        ).replace(/\\(.)/g, "$1");
        return all.filter((node) => node.getAttribute("id") === raw);
      }
      return [];
    },
  };

  const win = {
    CSS: { escape: s => s.replace(/[.:]/g, char => "\\" + char).replace(/^\d/, n => "\\" + n.charCodeAt(0).toString(16) + " ") },
    innerWidth: winOpts.width ?? 1280,
    innerHeight: winOpts.height ?? 800,
    scrollX: winOpts.scrollX ?? 0,
    scrollY: winOpts.scrollY ?? 0,
    getComputedStyle(node) {
      return node?._style || {};
    },
  };
  doc.defaultView = win;
  return { document: doc, window: win };
}

test("collectWebSnapshot is self-contained when serialized like page.evaluate", () => {
  const deserialized = new Function(`return (${collectWebSnapshot.toString()});`)();
  const body = createFakeElement("body", {
    rect: { left: 0, top: 0, width: 1280, height: 800 },
    children: [
      createFakeElement("h1", {
        id: "hero-title",
        text: "  Solo   Plan  ",
        rect: { left: 24, top: 40, width: 320, height: 48 },
        style: {
          fontSize: "36px",
          fontWeight: "bold",
          borderRadius: "8px",
          backgroundImage: "linear-gradient(90deg, #7c3aed, #ec4899)",
          backgroundClip: "border-box",
          webkitBackgroundClip: "text",
        },
      }),
    ],
  });
  const env = createFakeDocument(body, { width: 1280, height: 800, scrollX: 10, scrollY: 200 });
  const snap = deserialized(env);

  assert.deepEqual(Object.keys(snap), [
    "width",
    "height",
    "scrollWidth",
    "scrollHeight",
    "elements",
    "truncated",
  ]);
  assert.equal(snap.width, 1280);
  assert.equal(snap.height, 800);
  assert.equal(snap.scrollWidth, 1280);
  assert.equal(snap.scrollHeight, 2400);
  assert.equal(snap.truncated, false);
  assert.equal(snap.elements.length, 2);

  const [bodyEl, h1El] = snap.elements;
  assert.deepEqual(Object.keys(h1El), EXPECTED_ELEMENT_KEYS);
  assert.equal(bodyEl.tag, "body");
  assert.equal(bodyEl.selector, "body");
  assert.equal(bodyEl.parent, "");
  assert.equal(h1El.tag, "h1");
  assert.equal(h1El.selector, "#hero-title");
  assert.equal(h1El.parent, "body");
  assert.equal(h1El.text, "Solo Plan");
  assert.deepEqual(h1El.rect, { x: 34, y: 240, width: 320, height: 48 });
  assert.equal(h1El.fontSize, 36);
  assert.equal(h1El.fontWeight, 700);
  assert.equal(h1El.borderRadius, 8);
  assert.equal(h1El.backgroundClip, "text");
  assert.equal(h1El.role, "heading");
});

test("preorder traversal, unique escaped selectors, duplicate IDs, roles, and borderRadius units", () => {
  const card1 = createFakeElement("article", {
    id: "dup",
    rect: { left: 0, top: 100, width: 300, height: 200 },
    style: { borderRadius: "0px 12px 12px 0px" },
    children: [
      createFakeElement("header", {
        rect: { left: 10, top: 110, width: 280, height: 30 },
        text: "Solo",
      }),
      createFakeElement("a", {
        attrs: { href: "/solo" },
        text: "Choose Solo",
        rect: { left: 10, top: 150, width: 120, height: 40 },
        style: { borderRadius: "50%" },
      }),
    ],
  });
  const card2 = createFakeElement("article", {
    id: "dup",
    rect: { left: 320, top: 100, width: 300, height: 200 },
    children: [
      createFakeElement("button", {
        id: "123:plan.cta",
        attrs: { role: "tab button" },
        text: "Choose Studio",
        rect: { left: 330, top: 150, width: 140, height: 40 },
        style: { borderRadius: "9999px", fontWeight: "600" },
      }),
      createFakeElement("a", {
        text: "Plain anchor without href",
        rect: { left: 330, top: 200, width: 140, height: 20 },
      }),
    ],
  });
  const section = createFakeElement("section", {
    attrs: { "aria-label": "Pricing tiers" },
    rect: { left: 0, top: 80, width: 700, height: 300 },
    children: [card1, card2],
  });
  const header = createFakeElement("header", {
    rect: { left: 0, top: 0, width: 700, height: 60 },
    children: [
      createFakeElement("nav", {
        rect: { left: 10, top: 10, width: 200, height: 40 },
        text: "Docs Pricing",
      }),
    ],
  });
  const body = createFakeElement("body", {
    rect: { left: 0, top: 0, width: 1280, height: 800 },
    children: [header, section],
  });

  const snap = collectWebSnapshot(createFakeDocument(body));
  const tags = snap.elements.map((e) => e.tag);
  assert.deepEqual(tags, [
    "body",
    "header",
    "nav",
    "section",
    "article",
    "header",
    "a",
    "article",
    "button",
    "a",
  ]);

  // Every selector is unique, and every non-root parent points to an earlier element selector
  const seen = new Set();
  for (const item of snap.elements) {
    assert.ok(!seen.has(item.selector), `duplicate selector: ${item.selector}`);
    if (item.parent !== "") {
      assert.ok(seen.has(item.parent), `parent not sampled before child: ${item.parent}`);
    }
    seen.add(item.selector);
  }

  const byTag = (tag) => snap.elements.filter((e) => e.tag === tag);
  const [topHeader, cardHeader] = byTag("header");
  assert.equal(topHeader.role, "banner");
  assert.equal(cardHeader.role, "");

  const [sec] = byTag("section");
  assert.equal(sec.role, "region");

  const [a1, a2] = byTag("article");
  assert.equal(a1.selector, "body > section > article:nth-of-type(1)");
  assert.equal(a2.selector, "body > section > article:nth-of-type(2)");
  assert.equal(a1.borderRadius, 12);
  assert.equal(cardHeader.parent, a1.selector);

  const [linkWithHref, linkNoHref] = byTag("a");
  assert.equal(linkWithHref.role, "link");
  assert.equal(linkWithHref.borderRadius, 20); // 50% of min(120, 40)
  assert.equal(linkNoHref.role, "");

  const [btn] = byTag("button");
  assert.equal(btn.selector, "#\\31 23\\:plan\\.cta");
  assert.equal(btn.role, "tab");
  assert.equal(btn.fontWeight, 600);
  assert.equal(btn.borderRadius, 9999);
  assert.equal(btn.parent, a2.selector);
});

test("ignores hidden elements, script/style, private editable areas, and avoids leaking form values", () => {
  const form = createFakeElement("form", {
    attrs: { "aria-label": "Account" },
    rect: { left: 0, top: 0, width: 400, height: 300 },
    children: [
      createFakeElement("label", { text: "Email", rect: { left: 0, top: 0, width: 80, height: 20 } }),
      createFakeElement("input", {
        attrs: { type: "email" },
        value: "secret@private.example",
        rect: { left: 0, top: 24, width: 200, height: 32 },
      }),
      createFakeElement("input", {
        attrs: { type: "password" },
        value: "hunter2-secret",
        rect: { left: 0, top: 64, width: 200, height: 32 },
      }),
      createFakeElement("input", {
        attrs: { type: "text", autocomplete: "cc-number" },
        value: "4111-1111-1111-1111",
        rect: { left: 0, top: 100, width: 200, height: 32 },
      }),
      createFakeElement("textarea", {
        text: "private diary entry",
        value: "private diary entry",
        rect: { left: 0, top: 140, width: 200, height: 80 },
      }),
      createFakeElement("div", {
        attrs: { contenteditable: "true" },
        isContentEditable: true,
        rect: { left: 0, top: 230, width: 200, height: 40 },
        children: [
          createFakeElement("p", { text: "secret editable draft", rect: { left: 0, top: 230, width: 200, height: 20 } }),
        ],
      }),
      createFakeElement("select", {
        rect: { left: 0, top: 280, width: 160, height: 32 },
        children: [
          createFakeElement("option", { text: "Secret Account #99", rect: { left: 0, top: 280, width: 160, height: 20 } }),
        ],
      }),
      createFakeElement("input", {
        attrs: { type: "submit", value: "Save changes" },
        rect: { left: 0, top: 320, width: 120, height: 36 },
      }),
      createFakeElement("script", { text: "window.__SECRET = 1;" }),
      createFakeElement("style", { text: ".secret { color: red; }" }),
      createFakeElement("div", {
        text: "Display none secret",
        style: { display: "none" },
      }),
      createFakeElement("div", {
        text: "Opacity zero secret",
        style: { opacity: "0" },
      }),
      createFakeElement("span", {
        text: "SR only hidden text",
        rect: { left: 0, top: 0, width: 1, height: 1 },
        style: { overflow: "hidden", clip: "rect(0px, 0px, 0px, 0px)" },
      }),
      createFakeElement("div", {
        text: "Offscreen skip link",
        rect: { left: -9999, top: 0, width: 100, height: 20 },
      }),
      createFakeElement("div", {
        text: "Hidden parent text",
        style: { visibility: "hidden" },
        children: [
          createFakeElement("span", {
            text: "Visible child",
            style: { visibility: "visible", display: "inline" },
            rect: { left: 10, top: 10, width: 80, height: 20 },
          }),
        ],
      }),
    ],
  });

  const body = createFakeElement("body", {
    rect: { left: 0, top: 0, width: 1280, height: 800 },
    children: [form],
  });
  const snap = collectWebSnapshot(createFakeDocument(body));
  const serialized = JSON.stringify(snap);

  for (const forbidden of [
    "secret@private.example",
    "hunter2-secret",
    "4111-1111-1111-1111",
    "private diary entry",
    "secret editable draft",
    "Secret Account #99",
    "__SECRET",
    ".secret",
    "Display none secret",
    "Opacity zero secret",
    "SR only hidden text",
    "Offscreen skip link",
    "Hidden parent text",
  ]) {
    assert.ok(!serialized.includes(forbidden), `snapshot leaked forbidden string: ${forbidden}`);
  }

  const tags = snap.elements.map((e) => e.tag);
  assert.ok(!tags.includes("textarea"));
  assert.ok(!tags.includes("script"));
  assert.ok(!tags.includes("style"));
  assert.ok(!tags.includes("option"));

  const inputs = snap.elements.filter((e) => e.tag === "input");
  assert.equal(inputs.length, 2); // email (empty text) + submit button
  assert.equal(inputs[0].text, "");
  assert.equal(inputs[0].role, "textbox");
  assert.equal(inputs[1].text, "Save changes");
  assert.equal(inputs[1].role, "button");

  const selectEl = snap.elements.find((e) => e.tag === "select");
  assert.equal(selectEl.text, "");
  assert.equal(selectEl.role, "combobox");

  const visibleChild = snap.elements.find((e) => e.text === "Visible child");
  assert.ok(visibleChild, "visibility:visible descendant should still be sampled");
  assert.equal(visibleChild.parent, "body > form");
});

test("text truncation at 180 chars, SVG chart labels without primitive noise, and truncation bounds", () => {
  const longText = "word ".repeat(60).trim();
  const svg = createFakeElement("svg", {
    attrs: { "aria-label": "Weekly retention" },
    rect: { left: 20, top: 200, width: 480, height: 220 },
    children: [
      createFakeElement("defs", {
        children: [createFakeElement("style", { text: ".bar { fill: blue; }" })],
      }),
      createFakeElement("title", { text: "Tooltip ignored" }),
      createFakeElement("rect", { rect: { left: 20, top: 200, width: 40, height: 100 } }),
      createFakeElement("text", { text: "Week 1" }),
      createFakeElement("text", { text: "72%" }),
    ],
  });
  const body = createFakeElement("body", {
    rect: { left: 0, top: 0, width: 1280, height: 800 },
    children: [
      createFakeElement("p", { text: longText, rect: { left: 0, top: 0, width: 600, height: 60 } }),
      svg,
      createFakeElement("img", { attrs: { alt: "Product preview" }, rect: { left: 0, top: 450, width: 200, height: 120 } }),
      createFakeElement("canvas", { rect: { left: 220, top: 450, width: 200, height: 120 } }),
    ],
  });

  const full = collectWebSnapshot(createFakeDocument(body));
  assert.equal(full.truncated, false);
  assert.deepEqual(
    full.elements.map((e) => e.tag),
    ["body", "p", "svg", "img", "canvas"],
  );
  const pEl = full.elements.find((e) => e.tag === "p");
  assert.ok(pEl.text.length <= 180);
  assert.equal(pEl.text.length, 179); // "word ".repeat(36) sliced to 180 then trimEnd

  const svgEl = full.elements.find((e) => e.tag === "svg");
  assert.equal(svgEl.role, "img");
  assert.equal(svgEl.text, "Week 1 72%");

  // Exact bound fits without setting truncated
  const exact = collectWebSnapshot({ ...createFakeDocument(body), maxElements: 5 });
  assert.equal(exact.elements.length, 5);
  assert.equal(exact.truncated, false);

  // Lower bound triggers truncated
  const capped = collectWebSnapshot({ ...createFakeDocument(body), maxElements: 3 });
  assert.equal(capped.elements.length, 3);
  assert.equal(capped.truncated, true);

  // Depth bound triggers truncated
  const shallow = collectWebSnapshot({ ...createFakeDocument(body), maxDepth: 0 });
  assert.equal(shallow.elements.length, 1);
  assert.equal(shallow.truncated, true);
});

async function tryLoadPlaywright() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_MODULE) {
    const raw = process.env.PLAYWRIGHT_MODULE;
    candidates.push(raw.startsWith("file://") ? raw : pathToFileURL(raw).href);
  }
  candidates.push("playwright");
  for (const spec of candidates) {
    try {
      const mod = await import(spec);
      const chromium = mod.chromium || mod.default?.chromium;
      if (chromium) return chromium;
    } catch {
      // Optional dependency not installed
    }
  }
  return null;
}

test("optional offline real DOM sampling via Playwright", async (t) => {
  const chromium = await tryLoadPlaywright();
  if (!chromium) {
    t.skip("Playwright not installed");
    return;
  }

  let browser = null;
  try {
    try {
      browser = await chromium.launch({ channel: "chrome", headless: true });
    } catch {
      browser = await chromium.launch({ headless: true });
    }
  } catch (err) {
    t.skip(`Browser unavailable: ${err.message}`);
    return;
  }

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.setContent(
      `<!doctype html>
      <html>
        <head>
          <style>
            body { margin: 0; font-family: sans-serif; background: #ffffff; color: #111827; }
            .hero { padding: 32px; min-height: 1200px; }
            h1 {
              font-size: 40px; font-weight: 700; margin: 0 0 16px;
              background-image: linear-gradient(90deg, #7c3aed, #ec4899);
              -webkit-background-clip: text;
              color: transparent;
            }
            .pill { display: inline-block; padding: 4px 12px; border-radius: 9999px; background: #eef2ff; }
            .avatar { width: 40px; height: 40px; border-radius: 50%; background: #cbd5e1; }
            .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
          </style>
        </head>
        <body>
          <main class="hero">
            <h1 id="123:hero">Photo Storage Plans</h1>
            <span class="pill">Billed annually</span>
            <div class="avatar"></div>
            <div class="dup" id="dup-card">Card 1</div>
            <div class="dup" id="dup-card">Card 2</div>
            <div style="display:contents"><p>Unwrapped by display contents</p></div>
            <div class="sr-only">Screen reader only text</div>
            <div style="display:none">Hidden promo</div>
            <form aria-label="Signup">
              <label for="email">Work email</label>
              <input id="email" type="email" value="alice@secret.example" />
              <input id="live" type="text" />
              <input id="pw" type="password" value="top-secret-pw" />
              <textarea>My private notes</textarea>
              <div contenteditable="true"><p>Editable secret draft</p></div>
              <select><option selected>Private tier</option></select>
              <input type="submit" value="Start trial" />
            </form>
            <table>
              <thead><tr><th>Cohort</th><th>W1</th></tr></thead>
              <tbody><tr><td>Dec 1</td><td>68%</td></tr></tbody>
            </table>
            <svg width="240" height="80" aria-label="Retention chart">
              <defs><style>.bar{fill:#3b82f6}</style></defs>
              <title>Ignored SVG title</title>
              <rect class="bar" x="0" y="20" width="40" height="40"></rect>
              <text x="5" y="75">W1</text>
              <text x="55" y="75">68%</text>
            </svg>
            <canvas width="100" height="50"></canvas>
          </main>
          <script>window.__NO_LEAK = "script-secret";</script>
        </body>
      </html>`,
      { waitUntil: "domcontentloaded" },
    );

    await page.fill("#live", "runtime-typed-secret");
    await page.evaluate(() => window.scrollTo(0, 120));
    const snap = await page.evaluate(collectWebSnapshot);

    assert.equal(snap.width, 1280);
    assert.equal(snap.height, 720);
    assert.ok(snap.scrollHeight >= 1200);
    assert.equal(snap.truncated, false);

    // Every emitted element matches schema types, unique selectors, and exact parent chain
    const seenSelectors = new Set();
    for (const el of snap.elements) {
      assert.deepEqual(Object.keys(el), EXPECTED_ELEMENT_KEYS);
      assert.equal(el.tag, el.tag.toLowerCase());
      assert.equal(typeof el.fontSize, "number");
      assert.equal(typeof el.fontWeight, "number");
      assert.equal(typeof el.borderRadius, "number");
      assert.equal(typeof el.backgroundImage, "string");
      assert.equal(typeof el.backgroundClip, "string");
      assert.equal(typeof el.backgroundColor, "string");
      assert.equal(typeof el.color, "string");
      assert.equal(typeof el.boxShadow, "string");
      assert.equal(typeof el.display, "string");
      assert.equal(typeof el.role, "string");
      assert.ok(!seenSelectors.has(el.selector), `duplicate selector: ${el.selector}`);
      if (el.parent !== "") {
        assert.ok(seenSelectors.has(el.parent), `parent missing from earlier elements: ${el.parent}`);
      }
      seenSelectors.add(el.selector);
    }

    const domCheck = await page.evaluate((items) => {
      return items.map(({ selector, parent }) => {
        const matches = document.querySelectorAll(selector);
        const node = matches[0] || null;
        const parentNode = parent ? document.querySelector(parent) : null;
        return {
          selector,
          count: matches.length,
          parentContains: !parent || Boolean(parentNode && node && parentNode.contains(node)),
        };
      });
    }, snap.elements.map(({ selector, parent }) => ({ selector, parent })));
    for (const entry of domCheck) {
      assert.equal(entry.count, 1, `selector not unique in real DOM: ${entry.selector}`);
      assert.equal(entry.parentContains, true, `parent does not contain child: ${entry.selector}`);
    }

    const unwrapped = snap.elements.find((e) => e.text === "Unwrapped by display contents");
    assert.ok(unwrapped);
    assert.equal(unwrapped.parent, "body > main");

    const h1 = snap.elements.find((e) => e.tag === "h1");
    assert.ok(h1);
    assert.equal(h1.text, "Photo Storage Plans");
    assert.equal(h1.fontSize, 40);
    assert.equal(h1.fontWeight, 700);
    assert.equal(h1.backgroundClip, "text");
    assert.match(h1.backgroundImage, /linear-gradient/);
    assert.equal(h1.role, "heading");
    assert.ok(Math.abs(h1.rect.y - 32) <= 2, `expected document y ~32, got ${h1.rect.y}`);

    const pill = snap.elements.find((e) => e.text === "Billed annually");
    assert.ok(pill);
    assert.equal(pill.borderRadius, 9999);

    const avatar = snap.elements.find((e) => e.borderRadius === 20);
    assert.ok(avatar, "50% border-radius on 40x40 box should resolve to 20px");

    const svg = snap.elements.find((e) => e.tag === "svg");
    assert.ok(svg);
    assert.equal(svg.role, "img");
    assert.equal(svg.text, "W1 68%");

    const canvas = snap.elements.find((e) => e.tag === "canvas");
    assert.ok(canvas);

    const serialized = JSON.stringify(snap);
    for (const secret of [
      "alice@secret.example",
      "runtime-typed-secret",
      "top-secret-pw",
      "My private notes",
      "Editable secret draft",
      "Private tier",
      "Hidden promo",
      "Screen reader only text",
      "script-secret",
      "Ignored SVG title",
    ]) {
      assert.ok(!serialized.includes(secret), `real DOM snapshot leaked: ${secret}`);
    }
  } finally {
    await browser.close();
  }
});
