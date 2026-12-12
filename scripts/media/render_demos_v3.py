#!/usr/bin/env python3
"""
Deterministic v3 demo renderer for dislop.

Reads scripts/media/captures.json (written by capture_v3_fixtures.mjs from the
real CLI) and renders seven bilingual scenes into site/assets/demos/:

    <slug>-<lang>-v3.webp, <slug>-<lang>-v3.gif, <slug>-<lang>-v3-poster.png

The interactive site also uses MP4 for seeking and frame-accurate pauses.
The GIF and poster of every rendered scene are mirrored byte-for-byte into
assets/demos/ for the READMEs. `multimodal-tour` is a composite: it replays the
captured `cli-check/draft`, `ui-slop/dirty`, and `deck-office/dirty` steps
(SCENE_SOURCES) instead of a capture of its own.

Every scene is plain HTML/CSS stepped through a virtual clock
(`window.__renderAt(t)`), so frames are reproducible. Rule IDs, counts, exit
codes, and terminal lines are injected from captures.json only.

Usage:
    python3 scripts/media/render_demos_v3.py [--only cli-check,fix-verify] [--lang en|zh]
                                             [--sheets-dir DIR] [--keep-frames DIR]
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MEDIA = Path(__file__).resolve().parent
CAPTURES_PATH = MEDIA / "captures.json"
OUT_DIR = ROOT / "site" / "assets" / "demos"
README_DIR = ROOT / "assets" / "demos"
FONT_SERIF_FILE = ROOT / "site" / "assets" / "fonts" / "source-serif-4-latin-400-normal.woff2"
VERSION_TAG = "v3"
FPS = 12.5  # 80 ms frames: GIF-exact delays, fewer unique frames

PAPER = "#F6F7F5"
SHEET = "#FFFFFF"
INK = "#14171A"
RULE = "#DEE0DB"
MUTED = "#5E646E"
RED = "#B42318"
RED_WASH = "#FCE9E7"
PEN = "#F04438"
BLUE = "#1B52B0"
BLUE_WASH = "#E6EEFC"
GREEN = "#1E6B47"
GREEN_WASH = "#E3F3EB"

# Colors pinned into every GIF palette so flat paper and marks stay exact.
PINNED_COLORS = [PAPER, SHEET, INK, RULE, MUTED, RED, RED_WASH, BLUE, BLUE_WASH, GREEN, GREEN_WASH, PEN]

SCENES = {
    # slug: (width, height)
    "multimodal-tour": (960, 500),
    "cli-check": (960, 500),
    "fix-verify": (960, 500),
    "ui-slop": (960, 500),
    "deck-office": (960, 500),
    "agent-workflow": (960, 500),
    "workbench-live": (1140, 640),
}

# Composite scenes replay steps captured for other scenes: (source slug, step id), in beat order.
SCENE_SOURCES = {
    "multimodal-tour": (("cli-check", "draft"), ("ui-slop", "dirty"), ("deck-office", "dirty")),
}

CJK_RE = re.compile(r"[　-〿㐀-䶿一-鿿＀-￯]")
RULE_ID_RE = re.compile(r"\b(?:common|en|zh)/(?:core|modality|genre)/[a-z0-9-]+/[a-z0-9-]+\b")

# ---------------------------------------------------------------------------
# Localized chrome strings (UI labels only; CLI text always comes from captures)
# ---------------------------------------------------------------------------
L10N = {
    "en": {
        "defect": ("Defect", "Defects"),
        "suggestion": ("Suggestion", "Suggestions"),
        "terminal": "Terminal",
        "facts_kept": "Facts kept",
        "cli_steps": ["Check", "Delete wrapper", "Rerun"],
        "fix_steps": ["fix --auto", "verify: drift", "verify: clean"],
        "ui_steps": ["Check", "Rewrite", "Rerun"],
        "deck_steps": ["Check", "Rebuild slide", "Rerun"],
        "agent_steps": ["Install hook", "Agent check", "Fix + rerun"],
        "tour_tabs": ["Docs (.md)", "Web UI (.html)", "Slides (.pptx)"],
        "safe_fixes": "{n} safe fixes applied",
        "rendered": "Rendered",
        "findings": "Findings",
        "slide": "Slide {i} of {n}",
        "autofit": "Autofit {pct}%",
        "branch": "branch",
        "changed": "changed since origin/main",
        "agent_edit": "Agent edits",
        "hook_ready": "Stop hook installed",
        "wb_title": "Workbench",
        "wb_example": "Example",
        "wb_mydraft": "My draft",
        "wb_local": "Local rules run in this tab",
        "wb_tabs": ["Original", "Still sounds like AI", "Clean", "Diff"],
        "wb_strip": "Strip wrapper",
        "wb_apply": "Apply fix",
        "wb_review": "Review span",
        "wb_fix": "Fix",
        "wb_none": "Nothing to fix. Facts match the original.",
        "wb_diff_title": "original.md → clean.md",
        "wb_lines_chars": "{l} lines · {c} chars",
        "wb_rules": "Rules: Auto",
        "drift": "Drift",
    },
    "zh": {
        "defect": ("处硬伤", "处硬伤"),
        "suggestion": ("条建议", "条建议"),
        "terminal": "终端",
        "facts_kept": "事实保留",
        "cli_steps": ["检查", "删掉寒暄", "复查"],
        "fix_steps": ["自动修复", "拦截改丢", "放行改稿"],
        "ui_steps": ["检查", "改写", "复查"],
        "deck_steps": ["检查", "重做这页", "复查"],
        "agent_steps": ["装好钩子", "Agent 自查", "修复后复查"],
        "tour_tabs": ["文档 (.md)", "网页 (.html)", "幻灯片 (.pptx)"],
        "safe_fixes": "已应用 {n} 处安全修复",
        "rendered": "渲染效果",
        "findings": "检查结果",
        "slide": "第 {i} 页，共 {n} 页",
        "autofit": "自动缩放 {pct}%",
        "branch": "分支",
        "changed": "相对 origin/main 的改动",
        "agent_edit": "Agent 改稿",
        "hook_ready": "已装好 Stop 钩子",
        "wb_title": "工作台",
        "wb_example": "示例",
        "wb_mydraft": "我的草稿",
        "wb_local": "规则在本页本地运行",
        "wb_tabs": ["原稿", "换了种 AI 味", "改后", "对比"],
        "wb_strip": "删掉这句寒暄",
        "wb_apply": "应用修改",
        "wb_review": "复核这段",
        "wb_fix": "改法",
        "wb_none": "没有要改的地方，事实与原稿一致。",
        "wb_diff_title": "original.md → clean.md",
        "wb_lines_chars": "{l} 行 · {c} 字",
        "wb_rules": "规则：自动",
        "drift": "改丢",
    },
}


def count_label(lang: str, d: int, s: int) -> str:
    t = L10N[lang]
    if lang == "zh":
        return f"{d} {t['defect'][0]} · {s} {t['suggestion'][0]}"
    dl = t["defect"][0] if d == 1 else t["defect"][1]
    sl = t["suggestion"][0] if s == 1 else t["suggestion"][1]
    return f"{d} {dl} · {s} {sl}"


def defect_label(lang: str, d: int) -> str:
    t = L10N[lang]
    if lang == "zh":
        return f"{d} {t['defect'][0]}"
    return f"{d} {t['defect'][0] if d == 1 else t['defect'][1]}"


def esc(s: str) -> str:
    return html.escape(s, quote=True)


# ---------------------------------------------------------------------------
# Captures access
# ---------------------------------------------------------------------------
class Captures:
    def __init__(self, path: Path = CAPTURES_PATH):
        self.data = json.loads(path.read_text(encoding="utf-8"))

    def scene(self, slug: str, lang: str) -> dict:
        return self.data["scenes"][slug][lang]

    def step(self, slug: str, lang: str, step_id: str) -> dict:
        for st in self.scene(slug, lang)["steps"]:
            if st["id"] == step_id:
                return st
        raise KeyError(f"{slug}/{lang}/{step_id}")

    def input(self, slug: str, lang: str, file: str, nth: int = -1) -> dict:
        matches = [i for i in self.scene(slug, lang)["inputs"] if i["file"] == file]
        return matches[nth]


# ---------------------------------------------------------------------------
# Runtime (virtual clock). Elements declare their timing via data attributes.
# ---------------------------------------------------------------------------
RUNTIME_JS = r"""
(function () {
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function bez(p1x, p1y, p2x, p2y) {
    const cx = 3 * p1x, bx = 3 * (p2x - p1x) - cx, ax = 1 - cx - bx;
    const cy = 3 * p1y, by = 3 * (p2y - p1y) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const sy = (t) => ((ay * t + by) * t + cy) * t;
    const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return function (x) {
      const u = clamp01(x);
      if (u <= 0 || u >= 1) return u;
      let t = u;
      for (let i = 0; i < 8; i++) {
        const e = sx(t) - u;
        if (Math.abs(e) < 1e-6) break;
        const d = dx(t);
        if (Math.abs(d) < 1e-6) break;
        t -= e / d;
      }
      return sy(clamp01(t));
    };
  }
  const ease = bez(0.2, 0.0, 0.0, 1.0);
  function prog(t, a, d) { return d <= 0 ? (t >= a ? 1 : 0) : ease(clamp01((t - a) / d)); }
  function q(v) { return Math.round(v * 100) / 100; }
  function nums(s) { return String(s).split(',').map((v) => (v.trim() === '' ? NaN : Number(v))); }

  window.__renderAt = function (t) {
    const sig = [];
    document.querySelectorAll('[data-show]').forEach((el) => {
      const [a, b] = nums(el.dataset.show);
      const f = el.dataset.fade !== undefined ? +el.dataset.fade : 0.25;
      let o = prog(t, a, f);
      if (!isNaN(b)) o = Math.min(o, 1 - prog(t, b, f));
      o = q(o);
      el.style.opacity = o;
      el.style.visibility = o <= 0 ? 'hidden' : 'visible';
      sig.push(o);
    });
    document.querySelectorAll('[data-gone]').forEach((el) => {
      // display:none outside [a, b) so layout reflows (terminal screens, swapped panels)
      const [a, b] = nums(el.dataset.gone);
      const on = t >= a && (isNaN(b) || t < b);
      el.style.display = on ? '' : 'none';
      sig.push(on ? 1 : 0);
    });
    document.querySelectorAll('[data-type]').forEach((el) => {
      const [a, cps] = nums(el.dataset.type);
      const full = el.dataset.full;
      const n = Math.max(0, Math.min(full.length, Math.floor((t - a) * cps)));
      if (el.__n !== n) {
        // one nowrap span per whitespace-separated token: "--no-llm --format" never splits at a hyphen
        el.innerHTML = full.slice(0, n)
          .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
          .replace(/\S+/g, (w) => '<span class="nw">' + w + '</span>');
        el.__n = n;
      }
      sig.push(n);
    });
    document.querySelectorAll('[data-caret]').forEach((el) => {
      const [a, b] = nums(el.dataset.caret);
      const on = t >= a && t < b;
      el.style.visibility = on ? 'visible' : 'hidden';
      sig.push(on ? 1 : 0);
    });
    document.querySelectorAll('[data-mark]').forEach((el) => {
      const [a, d, b] = nums(el.dataset.mark);
      let p = prog(t, a, d);
      if (!isNaN(b)) p = Math.min(p, 1 - prog(t, b, 0.3));
      p = q(p);
      el.style.setProperty('--p', p);
      el.style.setProperty('--w', p > 0 ? 1 : 0);
      sig.push(p);
    });
    document.querySelectorAll('[data-strike]').forEach((el) => {
      const [a, d] = nums(el.dataset.strike);
      const p = q(prog(t, a, d));
      el.style.setProperty('--s', p);
      sig.push(p);
    });
    document.querySelectorAll('[data-collapse]').forEach((el) => {
      const [a, d] = nums(el.dataset.collapse);
      const h = +el.dataset.h;
      const p = q(prog(t, a, d));
      el.style.maxHeight = ((1 - p) * h).toFixed(1) + 'px';
      el.style.opacity = q(1 - Math.min(1, p * 1.6));
      sig.push(p);
    });
    document.querySelectorAll('[data-cls]').forEach((el) => {
      el.dataset.cls.split(';').forEach((spec) => {
        const [name, win] = spec.split('@');
        const [a, b] = nums(win);
        const on = t >= a && (isNaN(b) || t < b);
        el.classList.toggle(name, on);
        sig.push(on ? 1 : 0);
      });
    });
    document.querySelectorAll('[data-scroll]').forEach((box) => {
      // keep the newest visible line in view (terminal behavior, no animation)
      const inner = box.firstElementChild;
      inner.style.transform = 'translateY(0px)';
      let bottom = 0;
      inner.querySelectorAll('.ln').forEach((ln) => {
        if (ln.style.visibility !== 'hidden' && ln.offsetParent !== null) {
          bottom = Math.max(bottom, ln.offsetTop + ln.offsetHeight);
        }
      });
      const pad = +(box.dataset.scroll || 0);
      const shift = Math.max(0, bottom - (box.clientHeight - pad));
      inner.style.transform = 'translateY(' + (-shift) + 'px)';
      sig.push(shift);
    });
    if (window.__cursor) {
      const k = window.__cursor;
      let x = k[0][1], y = k[0][2], press = 0;
      for (let i = 1; i < k.length; i++) {
        const [t0, x0, y0] = k[i - 1];
        const [t1, x1, y1] = k[i];
        if (t >= t1) { x = x1; y = y1; continue; }
        if (t > t0) { const p = ease((t - t0) / (t1 - t0)); x = x0 + (x1 - x0) * p; y = y0 + (y1 - y0) * p; }
        break;
      }
      (window.__clicks || []).forEach((c) => { if (t >= c && t < c + 0.25) press = 1; });
      const cur = document.getElementById('cursor');
      cur.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      cur.classList.toggle('press', press === 1);
      sig.push(Math.round(x), Math.round(y), press);
      const ring = document.getElementById('click-ring');
      if (ring) {
        let r = 0, o = 0;
        (window.__clicks || []).forEach((c) => { if (t >= c && t < c + 0.4) { const p = (t - c) / 0.4; r = 6 + 16 * p; o = 1 - p; } });
        const ac = window.__clickAt(t);
        ring.style.transform = 'translate(' + ac[0] + 'px,' + ac[1] + 'px) scale(' + (r / 10).toFixed(2) + ')';
        ring.style.opacity = o.toFixed(2);
        sig.push(Math.round(r), Math.round(o * 10));
      }
    }
    return sig.join('|');
  };
})();
"""

BASE_CSS = """
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; overflow: hidden; background: %(paper)s; color: %(ink)s;
  -webkit-font-smoothing: antialiased; text-rendering: geometricPrecision; }
body { font-family: var(--sans); width: %(w)dpx; height: %(h)dpx; position: relative; }
:root {
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", sans-serif;
  --serif: %(serif)s;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "PingFang SC", monospace;
}
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.serif { font-family: var(--serif); }
.abs { position: absolute; }
.card { position: absolute; background: %(sheet)s; border: 1px solid %(rule)s; overflow: hidden; }
.card-hd { height: 34px; padding: 0 14px; border-bottom: 1px solid %(rule)s; display: flex; align-items: center;
  justify-content: space-between; font-family: var(--mono); font-size: 12.5px; color: %(muted)s; white-space: nowrap; }
.card-hd b { color: %(ink)s; font-weight: 600; }
.topbar { position: absolute; left: 20px; right: 20px; top: 0; height: 48px; display: flex; align-items: center;
  justify-content: space-between; }
.brand { display: flex; align-items: center; gap: 10px; font-family: var(--mono); font-size: 13.5px; color: %(ink)s; font-weight: 600; }
.brand svg { width: 22px; height: 22px; }
.steps { display: flex; gap: 6px; align-items: center; font-size: 13px; color: %(muted)s; }
.steps .st { padding: 4px 9px; border: 1px solid transparent; border-radius: 5px; white-space: nowrap; }
.steps .st i { font-style: normal; font-family: var(--mono); font-size: 11.5px; margin-right: 5px; }
.steps .st.on { color: %(ink)s; border-color: %(rule)s; background: %(sheet)s; font-weight: 600; }
.steps .sep { color: #B6BAB2; }

/* terminal */
.term { font-family: var(--mono); font-size: 12.5px; line-height: 18px; color: %(ink)s; }
.term-body { position: absolute; left: 0; right: 0; top: 34px; bottom: 0; overflow: hidden; padding: 12px 14px 0 14px; }
.term-inner { will-change: transform; }
.ln { white-space: pre-wrap; word-break: break-word; min-height: 18px; }
.nw { white-space: nowrap; }
.ln .pr { color: %(muted)s; }
.ln .cmd { color: %(ink)s; font-weight: 600; }
.caret { display: inline-block; width: 7px; height: 14px; background: %(ink)s; vertical-align: -2px; margin-left: 1px; }
.c-mut { color: %(muted)s; }
.c-red { color: %(red)s; }
.c-blue { color: %(blue)s; }
.c-green { color: %(green)s; }
.c-b { font-weight: 700; }
.gap { height: 10px; }

/* chips */
.chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border: 1px solid %(rule)s;
  background: %(sheet)s; border-radius: 5px; font-size: 13px; font-weight: 600; white-space: nowrap; }
.chip.mono, .chip .mono { font-family: var(--mono); font-size: 12.5px; }
.chip.red { color: %(red)s; border-color: #F3B8B1; background: %(red_wash)s; }
.chip.blue { color: %(blue)s; border-color: #B7CBF0; background: %(blue_wash)s; }
.chip.green { color: %(green)s; border-color: #A9D8BF; background: %(green_wash)s; }
.chip.ink { color: %(ink)s; }
.chiprow { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }

/* manuscript marks */
.mk { --p: 0; --w: 0; -webkit-box-decoration-break: clone; box-decoration-break: clone; background-repeat: no-repeat; padding: 1px 0; }
.mk-d { --s: 0; background-image: linear-gradient(%(pen)s, %(pen)s), linear-gradient(%(red)s, %(red)s), linear-gradient(rgba(252,233,231,var(--w)), rgba(252,233,231,var(--w)));
  background-size: calc(var(--s) * 100%%) 2px, calc(var(--p) * 100%%) 2px, 100%% 100%%; background-position: left 58%%, left bottom, 0 0; }
.mk-s { background-image: repeating-linear-gradient(90deg, %(blue)s 0 6px, transparent 6px 10px), linear-gradient(rgba(230,238,252,var(--w)), rgba(230,238,252,var(--w)));
  background-size: calc(var(--p) * 100%%) 2px, 100%% 100%%; background-position: left bottom, 0 0; }
.mk-k { box-shadow: 0 0 0 calc(var(--p) * 1.5px) rgba(30,107,71,var(--p)); background: rgba(227,243,235,var(--w)); border-radius: 1px; padding: 0; }
.mk-x { --p: 0; color: rgba(180,35,24,var(--p)); }
.collapse { overflow: hidden; }

.sheet-body { position: absolute; left: 0; right: 0; top: 34px; bottom: 0; padding: 14px 16px; }
.ms { display: grid; grid-template-columns: 22px 1fr; column-gap: 10px; font-family: var(--serif); font-size: 17px; line-height: 28px; color: %(ink)s; }
.ms .no { font-family: var(--mono); font-size: 11.5px; color: #9AA0A8; text-align: right; line-height: 28px; }
.ms .tx { min-height: 28px; }
.caption { font-size: 12.5px; color: %(muted)s; }
.label { font-family: var(--mono); font-size: 11.5px; letter-spacing: 0.02em; color: %(muted)s; text-transform: uppercase; }
.zh .label { text-transform: none; letter-spacing: 0; font-family: var(--sans); font-size: 12px; }
.fname { font-family: var(--mono); font-size: 11.5px; color: %(muted)s; }
"""


def logo_svg() -> str:
    return (
        '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#14171A"/>'
        '<line x1="10" y1="38" x2="54" y2="38" stroke="#F4F5F3" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.26"/>'
        '<path d="M10 38H34C44.5 38 52 30.8 52 21.5C52 14.5 47.2 10 41.2 10C34.8 10 30.5 15 30.5 22.2C30.5 33.8 39.5 45.5 53 51" '
        'stroke="#F04438" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    )


def serif_stack(lang: str) -> str:
    if lang == "zh":
        return '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", STSong, serif'
    return '"Source Serif 4", Georgia, "Times New Roman", serif'


def page(lang: str, w: int, h: int, body: str, extra_css: str = "", extra_js: str = "") -> str:
    font_face = ""
    if lang == "en" and FONT_SERIF_FILE.exists():
        font_face = (
            "@font-face { font-family: 'Source Serif 4'; font-style: normal; font-weight: 400; "
            f"src: url('{FONT_SERIF_FILE.as_uri()}') format('woff2'); }}"
        )
    css = BASE_CSS % {
        "paper": PAPER, "ink": INK, "sheet": SHEET, "rule": RULE, "muted": MUTED, "red": RED, "red_wash": RED_WASH,
        "blue": BLUE, "blue_wash": BLUE_WASH, "green": GREEN, "green_wash": GREEN_WASH, "pen": PEN,
        "w": w, "h": h, "serif": serif_stack(lang),
    }
    return (
        f'<!doctype html><html lang="{"zh-CN" if lang == "zh" else "en"}"><head><meta charset="utf-8">'
        f"<style>{font_face}{css}{extra_css}</style></head>"
        f'<body class="{lang}">{body}<script>{RUNTIME_JS}{extra_js}</script></body></html>'
    )


def topbar(lang: str, steps: list[str], windows: list, right_extra: str = "") -> str:
    parts = []
    for i, (label, (a, b)) in enumerate(zip(steps, windows)):
        if i:
            parts.append('<span class="sep">·</span>')
        cls = f'on@{a},{b if b is not None else ""}'
        parts.append(f'<span class="st" data-cls="{cls}"><i>{i + 1}</i>{esc(label)}</span>')
    # no version in the frame: GIFs must not look dated after a patch bump (verify_demos_v3 pins captures to package.json)
    return (
        '<div class="topbar">'
        f'<div class="brand">{logo_svg()}<span>dislop</span></div>'
        f'<div class="steps">{right_extra}{"".join(parts)}</div>'
        "</div>"
    )


# ---------------------------------------------------------------------------
# Terminal line colorizer (input: verbatim captured line)
# ---------------------------------------------------------------------------
NOWRAP_TOKEN_RE = re.compile(r"[!-~]*[-/][!-~]*")


def nowrap_tokens(markup: str) -> str:
    """Wrap ASCII tokens with '-' or '/' (flags, paths, rule IDs) in nowrap spans; text content is unchanged."""
    parts = re.split(r"(<[^>]+>)", markup)
    for i, part in enumerate(parts):
        if part and not part.startswith("<"):
            parts[i] = NOWRAP_TOKEN_RE.sub(lambda m: f'<span class="nw">{m.group(0)}</span>', part)
    return "".join(parts)


def colorize(line: str) -> str:
    return nowrap_tokens(_colorize(line))


def _colorize(line: str) -> str:
    e = esc(line)
    s = line.strip()
    if not s:
        return ""
    # report header: "<file>  (engine: ..., packs: ...)"
    m = re.match(r"^(\S+)(\s+\(engine:.*\))$", line)
    if m:
        return f'<span class="c-b">{esc(m.group(1))}</span><span class="c-mut">{esc(m.group(2))}</span>'
    if s.startswith("[") and "DEFECTS" in s:
        return f'<span class="c-red c-b">{e}</span>'
    if s.startswith("[") and "SUGGESTIONS" in s:
        return f'<span class="c-blue c-b">{e}</span>'
    if s.startswith("# dislop "):
        return f'<span class="c-mut">{e}</span>'
    m = re.match(r"^(\s+)(Reason:|reason:|Prompt:|prompt:|Action:)(.*)$", line)
    if m:
        return f'{m.group(1)}<span class="c-mut">{esc(m.group(2))}{esc(m.group(3))}</span>'
    m = re.match(r"^(\s+)(Quote :|quote:|Fix   :|fix:)(.*)$", line)
    if m:
        return f'{m.group(1)}<span class="c-mut">{esc(m.group(2))}</span>{esc(m.group(3))}'
    m = re.match(r"^(\s+- )(ERROR|WARNING)(\s+.*)$", line)
    if m:
        return f'{m.group(1)}<span class="c-red c-b">{m.group(2)}</span>{_rule_bold(m.group(3))}'
    m = re.match(r"^(\s+- )(STRONG|MODERATE|HINT)(\s+.*)$", line)
    if m:
        return f'{m.group(1)}<span class="c-blue c-b">{m.group(2)}</span>{_rule_bold(m.group(3))}'
    m = re.match(r"^(\[[^\]]+\] )(DEFECT\([^)]*\))(.*)$", line)
    if m:
        return f'<span class="c-mut">{esc(m.group(1))}</span><span class="c-red c-b">{esc(m.group(2))}</span>{_rule_bold(m.group(3))}'
    m = re.match(r"^(\[[^\]]+\] )(SUGGESTION\([^)]*\))(.*)$", line)
    if m:
        return f'<span class="c-mut">{esc(m.group(1))}</span><span class="c-blue c-b">{esc(m.group(2))}</span>{_rule_bold(m.group(3))}'
    if s.startswith("FAIL "):
        return f'<span class="c-red c-b">FAIL</span>{esc(line[4:])}'
    if s.startswith("PASS "):
        return f'<span class="c-green c-b">PASS</span>{esc(line[4:])}'
    if "Fact Gate:" in s:
        return f'<span class="c-red">{e}</span>'
    if "applied" in s and "safe fix" in s:
        m = re.match(r"^(\S+: )(applied \d+ safe fix\(es\))(.*)$", line)
        if m:
            return f'{esc(m.group(1))}<span class="c-green c-b">{esc(m.group(2))}</span>{esc(m.group(3))}'
    if s in ("No artifact defects or editorial suggestions found.", "未发现已知硬伤或去味建议。"):
        return f'<span class="c-green">{e}</span>'
    return e


def _rule_bold(rest: str) -> str:
    out = []
    last = 0
    for m in RULE_ID_RE.finditer(rest):
        out.append(esc(rest[last:m.start()]))
        out.append(f'<span class="c-b">{esc(m.group(0))}</span>')
        last = m.end()
    out.append(esc(rest[last:]))
    return "".join(out)


def hang_indent(line: str) -> int:
    lead = len(line) - len(line.lstrip(" "))
    m = re.match(r"^\s+(Reason: |Quote : |Fix   : |Prompt: |Action: |quote: |reason: |fix: |prompt: |- (?:ERROR|WARNING|STRONG|MODERATE|HINT)\s+)", line)
    if m:
        return lead + len(m.group(1).lstrip(" "))
    if line.startswith("["):
        return 2
    return lead + 2


@dataclass
class Term:
    """Builds terminal lines with absolute reveal times."""

    lines: list[str] = field(default_factory=list)

    def cmd(self, command: str, t0: float, cps: float = 42.0, gone: str | None = None) -> float:
        """Type a command; returns time the command finished typing."""
        body = command[2:] if command.startswith("$ ") else command
        t1 = t0 + len(body) / cps
        g = f' data-gone="{gone}"' if gone else ""
        self.lines.append(
            f'<div class="ln" data-show="{t0:.2f}" data-fade="0"{g}><span class="pr">$ </span>'
            f'<span class="cmd" data-type="{t0:.2f},{cps}" data-full="{esc(body)}"></span>'
            f'<span class="caret" data-caret="{t0:.2f},{t1 + 0.25:.2f}"></span></div>'
        )
        return t1

    def out(self, stdout_lines: list[str], t0: float, step: float = 0.035, gone: str | None = None,
            skip: re.Pattern | None = None) -> float:
        t = t0
        g = f' data-gone="{gone}"' if gone else ""
        for raw in stdout_lines:
            if skip and skip.match(raw):
                continue
            ind = hang_indent(raw)
            self.lines.append(
                f'<div class="ln" data-show="{t:.2f}" data-fade="0"{g} '
                f'style="padding-left:{ind}ch;text-indent:-{ind}ch">{colorize(raw) or "&nbsp;"}</div>'
            )
            t += step
        return t

    def gap(self, t0: float, gone: str | None = None) -> None:
        g = f' data-gone="{gone}"' if gone else ""
        self.lines.append(f'<div class="ln gap" data-show="{t0:.2f}" data-fade="0"{g}></div>')

    def html(self, scroll_pad: int = 14) -> str:
        return (
            f'<div class="term-body" data-scroll="{scroll_pad}"><div class="term-inner">'
            + "".join(self.lines)
            + "</div></div>"
        )


# ---------------------------------------------------------------------------
# Manuscript helpers
# ---------------------------------------------------------------------------
def removed_prefix(quote: str, replacement: str | None) -> str:
    """Span a safe replacement deletes from the front of `quote` (case-insensitive suffix match)."""
    if not replacement:
        return quote
    ql, rl = quote.lower(), replacement.lower()
    n = 0
    while n < min(len(ql), len(rl)) and ql[-1 - n] == rl[-1 - n]:
        n += 1
    pre = quote[: len(quote) - n]
    # keep the boundary on a word edge: give back a partially matched leading token char
    if n < len(replacement) and pre:
        pre = pre[: len(pre) - (len(replacement) - n)]
    return pre if pre.strip() else quote


def wrap_spans(text: str, spans: list[tuple[str, str, str]]) -> str:
    """Wrap each (substring, class, attrs) in text, first occurrence, non-overlapping; escape the rest."""
    hits = []
    for sub, cls, attrs in spans:
        i = text.find(sub)
        if i < 0 or not sub:
            raise ValueError(f"span not found: {sub!r} in {text!r}")
        hits.append((i, i + len(sub), cls, attrs))
    hits.sort()
    out, pos = [], 0
    for a, b, cls, attrs in hits:
        if a < pos:
            raise ValueError(f"overlapping spans in {text!r}")
        out.append(esc(text[pos:a]))
        out.append(f'<span class="{cls}" {attrs}>{esc(text[a:b])}</span>')
        pos = b
    out.append(esc(text[pos:]))
    return "".join(out)


def ms_line(no: int | str, inner_html: str, attrs: str = "") -> str:
    return f'<div class="no" {attrs}>{no}</div><div class="tx" {attrs}>{inner_html}</div>'


# ---------------------------------------------------------------------------
# Scene builders. Each returns (html, duration, poster_t).
# ---------------------------------------------------------------------------
def scene_cli_check(cap: Captures, lang: str):
    w, h = SCENES["cli-check"]
    t = L10N[lang]
    s1 = cap.step("cli-check", lang, "draft")
    s2 = cap.step("cli-check", lang, "rerun")
    draft = cap.input("cli-check", lang, "launch-note.md", 0)["content"].rstrip("\n").split("\n")
    defect = next(i for i in s1["items"] if i["kind"] == "defect")
    sugg = next(i for i in s1["items"] if i["kind"] == "suggestion")

    T_CMD1 = 0.7
    term = Term()
    t_typed = term.cmd(s1["command"], T_CMD1, gone="0,6.9")
    t_out = t_typed + 0.35
    t_end1 = term.out(s1["stdoutLines"], t_out, gone="0,6.9")
    T_MARK = t_out + 0.25
    T_STEP2 = 6.2
    T_CMD2 = 7.0
    t_typed2 = term.cmd(s2["command"], T_CMD2, gone="6.9,")
    t_out2 = t_typed2 + 0.35
    t_end2 = term.out(s2["stdoutLines"], t_out2, gone="6.9,")
    T_VERDICT = t_end2 + 0.2
    DUR = round(T_VERDICT + 3.4, 2)

    # manuscript: line 1 wrapper (Defect), line 2 claim with removable opener (Suggestion)
    opener = removed_prefix(sugg["quote"], sugg.get("replacement"))
    keep_tokens = ["v2.4", "8 attempts"] if lang == "en" else ["v2.4", "8 次"]
    line2 = draft[1]
    spans2 = [(opener, "mk mk-s", f'data-mark="{T_MARK + 0.15:.2f},0.5"')]
    for tok in keep_tokens:
        spans2.append((tok, "mk mk-k", f'data-mark="{T_VERDICT:.2f},0.4"'))
    l1 = wrap_spans(draft[0], [(defect["quote"], "mk mk-d strike", f'data-mark="{T_MARK:.2f},0.5" data-strike="{T_STEP2:.2f},0.5"')])
    T_GONE = T_STEP2 + 0.55
    ms = (
        '<div class="ms">'
        f'<div class="no collapse" data-collapse="{T_STEP2 + 0.55:.2f},0.45" data-h="56">1</div>'
        f'<div class="tx collapse" data-collapse="{T_STEP2 + 0.55:.2f},0.45" data-h="56">{l1}</div>'
        f'<div class="no"><span data-gone="0,{T_GONE + 0.45:.2f}">2</span><span data-gone="{T_GONE + 0.45:.2f},">1</span></div>'
        f'<div class="tx">{wrap_spans(line2, spans2)}</div>'
        "</div>"
    )
    d1, s1n = s1["counts"]["defects"], s1["counts"]["suggestions"]
    d2, s2n = s2["counts"]["defects"], s2["counts"]["suggestions"]
    kept = " · ".join(keep_tokens)
    sheet = (
        f'<div class="card" style="left:20px;top:56px;width:330px;height:424px">'
        f'<div class="card-hd"><b>launch-note.md</b><span>Markdown</span></div>'
        f'<div class="sheet-body">{ms}'
        f'<div class="abs" style="left:16px;right:16px;bottom:16px" data-show="{T_VERDICT:.2f}">'
        f'<div class="label" style="margin-bottom:6px">{esc(t["facts_kept"])}</div>'
        f'<div class="chip green mono">{esc(kept)}</div></div>'
        "</div></div>"
    )
    chips = (
        f'<div class="abs chiprow" style="right:34px;bottom:34px" data-show="{T_MARK:.2f},{T_STEP2 + 0.3:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, d1, s1n))}</span>'
        f'<span class="chip red mono">exit {s1["exitCode"]}</span></div>'
        f'<div class="abs chiprow" style="right:34px;bottom:34px" data-show="{T_VERDICT:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, d2, s2n))}</span>'
        f'<span class="chip green mono">exit {s2["exitCode"]}</span></div>'
    )
    termcard = (
        f'<div class="card term" style="left:364px;top:56px;width:576px;height:424px">'
        f'<div class="card-hd"><span>~/acme-api</span><span>{esc(t["terminal"])}</span></div>'
        f"{term.html(56)}</div>"
    )
    bar = topbar(lang, t["cli_steps"], [(0, T_STEP2), (T_STEP2, T_CMD2), (T_CMD2, None)])
    return page(lang, w, h, bar + sheet + termcard + chips), DUR, T_MARK + 1.6


def scene_fix_verify(cap: Captures, lang: str):
    w, h = SCENES["fix-verify"]
    t = L10N[lang]
    pre = cap.step("fix-verify", lang, "before-fix")
    fx = cap.step("fix-verify", lang, "fix")
    vd = cap.step("fix-verify", lang, "verify-drifted")
    vc = cap.step("fix-verify", lang, "verify-clean")
    src = cap.input("fix-verify", lang, "release-note.md")["content"]
    before = cap.input("fix-verify", lang, "before.md")["content"].strip()
    drifted = cap.input("fix-verify", lang, "drifted.md")["content"].strip()
    clean = cap.input("fix-verify", lang, "clean.md")["content"].strip()
    after_fix = fx["after"]["release-note.md"].strip()
    assert after_fix == before, "before.md must equal the fixed release note"

    B2, B3 = 5.6, 11.0
    term = Term()
    # beat 1: fix --auto
    t1 = term.cmd(fx["command"], 0.7, gone="0,%.2f" % B2)
    T_FIXOUT = t1 + 0.35
    term.out(fx["stdoutLines"], T_FIXOUT, gone="0,%.2f" % B2)
    # beat 2: verify drifted
    t2 = term.cmd(vd["command"], B2 + 0.3, gone="%.2f,%.2f" % (B2, B3))
    T_FAIL = t2 + 0.35
    term.out(vd["stdoutLines"], T_FAIL, gone="%.2f,%.2f" % (B2, B3))
    # beat 3: verify clean
    t3 = term.cmd(vc["command"], B3 + 0.3, gone="%.2f," % B3)
    T_PASS = t3 + 0.35
    term.out(vc["stdoutLines"], T_PASS, gone="%.2f," % B3)
    DUR = round(T_PASS + 3.6, 2)

    # left panel beat 1: release-note.md paragraphs with defect marks, wrapper + closer struck then collapsed
    paras = [p for p in src.strip("\n").split("\n\n")]
    defects = [i for i in pre["items"] if i["kind"] == "defect"]
    dq = {d["quote"] for d in defects}
    rows = []
    for i, ptxt in enumerate(paras):
        if ptxt in dq:
            inner = wrap_spans(ptxt, [(ptxt, "mk mk-d strike", f'data-mark="0.9,0.5" data-strike="{T_FIXOUT:.2f},0.45"')])
            c = f'class="collapse" data-collapse="{T_FIXOUT + 0.5:.2f},0.45" data-h="64"'
            rows.append(f'<div class="no {""}" {c}>{i * 2 + 1}</div><div class="tx" {c}>{inner}</div>')
        else:
            rows.append(f'<div class="no">{i * 2 + 1}</div><div class="tx">{esc(ptxt)}</div>')
    beat1 = (
        f'<div class="abs" style="inset:0" data-gone="0,{B2:.2f}">'
        f'<div class="card-hd"><b>release-note.md</b><span>{esc(count_label(lang, len(defects), 0))}</span></div>'
        f'<div class="sheet-body"><div class="ms">{"".join(rows)}</div>'
        f'<div class="abs" style="left:16px;bottom:16px" data-show="{T_FIXOUT + 0.3:.2f}">'
        f'<span class="chip green">{esc(t["safe_fixes"].format(n=len(defects)))}</span></div></div></div>'
    )

    # beat 2: before vs drifted, mark dropped tokens
    if lang == "en":
        drop_before = [("8 attempts", "8"), ("42 ms", "42 ms")]
        drift_marks = ["3 attempts", "short"]
        keep_clean = ["v2.4", "8 attempts", "42 ms"]
    else:
        drop_before = [("8 次", "8"), ("42 ms", "42 ms")]
        drift_marks = ["3 次", "很短"]
        keep_clean = ["v2.4", "8 次", "42 ms"]
    T_DM = T_FAIL + 0.2
    bspans = [(tok, "mk mk-d", f'data-mark="{T_DM:.2f},0.4"') for tok, _ in drop_before]
    dspans = [(tok, "mk mk-d", f'data-mark="{T_DM + 0.2:.2f},0.4"') for tok in drift_marks]
    beat2 = (
        f'<div class="abs" style="inset:0" data-gone="{B2:.2f},{B3:.2f}">'
        f'<div class="card-hd"><b>before.md → drifted.md</b><span class="c-red">{esc(t["drift"])}</span></div>'
        f'<div class="sheet-body">'
        f'<div class="fname">before.md</div>'
        f'<div class="serif" style="font-size:17px;line-height:28px;margin:4px 0 18px">{wrap_spans(before, bspans)}</div>'
        f'<div class="fname">drifted.md</div>'
        f'<div class="serif" style="font-size:17px;line-height:28px;margin:4px 0 0">{wrap_spans(drifted, dspans)}</div>'
        f'<div class="abs chiprow" style="left:16px;bottom:16px" data-show="{T_DM:.2f}">'
        f'<span class="chip red mono">FAIL · exit {vd["exitCode"]}</span></div>'
        "</div></div>"
    )
    T_KM = T_PASS + 0.2
    cspans = [(tok, "mk mk-k", f'data-mark="{T_KM:.2f},0.4"') for tok in keep_clean]
    beat3 = (
        f'<div class="abs" style="inset:0" data-gone="{B3:.2f},">'
        f'<div class="card-hd"><b>before.md → clean.md</b><span class="c-green">PASS</span></div>'
        f'<div class="sheet-body">'
        f'<div class="fname">before.md</div>'
        f'<div class="serif" style="font-size:17px;line-height:28px;margin:4px 0 18px;color:{MUTED}">{esc(before)}</div>'
        f'<div class="fname">clean.md</div>'
        f'<div class="serif" style="font-size:17px;line-height:28px;margin:4px 0 0">{wrap_spans(clean, cspans)}</div>'
        f'<div class="abs" style="left:16px;right:16px;bottom:16px" data-show="{T_KM:.2f}">'
        f'<div class="label" style="margin-bottom:6px">{esc(t["facts_kept"])}</div>'
        f'<div class="chiprow"><span class="chip green mono">{esc(" · ".join(keep_clean))}</span>'
        f'<span class="chip green mono">PASS · exit {vc["exitCode"]}</span></div></div>'
        "</div></div>"
    )
    sheet = f'<div class="card" style="left:20px;top:56px;width:380px;height:424px">{beat1}{beat2}{beat3}</div>'
    termcard = (
        f'<div class="card term" style="left:414px;top:56px;width:526px;height:424px">'
        f'<div class="card-hd"><span>~/acme-api</span><span>{esc(t["terminal"])}</span></div>'
        f"{term.html(14)}</div>"
    )
    bar = topbar(lang, t["fix_steps"], [(0, B2), (B2, B3), (B3, None)])
    return page(lang, w, h, bar + sheet + termcard), DUR, T_DM + 1.4


UI_PREVIEW_CSS = """
.pv { position: absolute; inset: 34px 0 0 0; display: flex; align-items: center; justify-content: center; background: #F1F3F0; }
.pv iframe { border: 0; background: transparent; }
.flist { list-style: none; margin: 0; padding: 0; }
.fi { display: grid; grid-template-columns: 24px 1fr; column-gap: 8px; padding: 9px 0; border-top: 1px solid %(rule)s; }
.fi:first-child { border-top: 0; }
.fi .n { width: 20px; height: 20px; border-radius: 10px; font-family: var(--mono); font-size: 11px; font-weight: 700; color: #fff;
  display: flex; align-items: center; justify-content: center; margin-top: 1px; }
.fi.d .n { background: %(red)s; }
.fi.s .n { background: %(blue)s; }
.fi > div { min-width: 0; }
.fi .rid { font-family: var(--mono); font-size: 11.5px; font-weight: 600; line-height: 17px; white-space: nowrap; }
.fi.d .rid { color: %(red)s; }
.fi.s .rid { color: %(blue)s; }
.fi .q { font-family: var(--mono); font-size: 11.5px; line-height: 16px; color: %(muted)s; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fi .sev { font-family: var(--mono); font-size: 10px; font-weight: 700; margin-right: 6px; }
.pin { position: absolute; width: 20px; height: 20px; border-radius: 10px; font-family: var(--mono); font-size: 11px; font-weight: 700;
  color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px #fff; }
.pin.d { background: %(red)s; } .pin.s { background: %(blue)s; }
.box { position: absolute; border-radius: 3px; }
.box.d { border: 2px solid %(red)s; }
.box.s { border: 2px dashed %(blue)s; }
.box.k { border: 2px solid %(green)s; }
.cmdline { font-family: var(--mono); font-size: 12px; line-height: 18px; color: %(ink)s; white-space: pre-wrap; word-break: break-word; }
.cmdline .pr { color: %(muted)s; }
"""


def ui_css() -> str:
    return UI_PREVIEW_CSS % {"rule": RULE, "red": RED, "blue": BLUE, "muted": MUTED, "ink": INK, "green": GREEN}


def short_quote(q: str, n: int = 60) -> str:
    q = " ".join(q.split())
    return q if len(q) <= n else q[: n - 1] + "…"


def findings_list(items: list[dict], lang: str, t0: float, step: float = 0.18, fade: float = 0.2) -> tuple[str, float]:
    rows = []
    t = t0
    for idx, it in enumerate(items, 1):
        kind = "d" if it["kind"] == "defect" else "s"
        sev = (it.get("severity") or it.get("priority") or "").upper()
        rows.append(
            f'<li class="fi {kind}" data-show="{t:.2f}" data-fade="{fade}"><span class="n">{idx}</span><div>'
            f'<div class="rid"><span class="sev">{esc(sev)}</span>{esc(it["ruleId"])}</div>'
            f'<div class="q">{esc(short_quote(it["quote"]))}</div></div></li>'
        )
        t += step
    return f'<ul class="flist">{"".join(rows)}</ul>', t


def preview_doc(fixture_html: str, extra_css: str) -> str:
    """Wrap a captured HTML fixture for display; adds only layout helpers for its utility classes."""
    inject = f"<style>{extra_css}</style>"
    return fixture_html.replace("</head>", inject + "</head>", 1)


UI_FIXTURE_HELPERS = """
html, body { margin: 0; background: transparent; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
body { padding: 0; display: flex; align-items: center; justify-content: center; height: 100vh; }
section { box-sizing: border-box; width: 396px; }
.hero h1 { font-size: 25px; line-height: 1.2; margin: 14px 0 8px; font-weight: 800; letter-spacing: -0.01em; }
.hero p { margin: 0 0 14px; font-size: 14px; opacity: .92; }
.rounded-full { border-radius: 999px; display: inline-block; background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.35); }
.px-3 { padding: 3px 11px; } .text-xs { font-size: 11.5px; font-weight: 700; }
.flex { display: flex; flex-wrap: wrap; } .gap-2 { gap: 7px; }
.flex .rounded-full { font-size: 12.5px; }
.hero .cta { display: inline-block; margin-top: 16px; padding: 9px 18px; border-radius: 10px; background: #fff; color: #7c3aed; font-weight: 700; text-decoration: none; font-size: 14px; }
.card h1 { font-size: 22px; line-height: 1.25; margin: 0 0 8px; font-weight: 700; color: #14171a; }
.card p { margin: 0 0 14px; font-size: 14.5px; color: #3A3F46; }
.card .cta { color: #1B52B0; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; }
"""


def ui_pin_map(items: list[dict], t_list: float, step: float, fade: float = 0.2) -> list[dict]:
    """Numbered pin per finding over the rendered hero card; selectors map captured rule IDs to fixture nodes."""
    out = []
    for idx, it in enumerate(items, 1):
        rid = it["ruleId"].split("/")[-1]
        kind = "d" if it["kind"] == "defect" else "s"
        if rid == "placeholder-dead-link":
            sel = "a.cta"
        elif rid == "neon-ai-gradient":
            sel = "section.hero"
        elif rid == "pill-badge-soup":
            sel = "div.flex"
        elif rid == "prompt-echo-copy":
            sel = "text:" + it["quote"]
        else:
            sel = "section"
        out.append({"n": idx, "kind": kind, "sel": sel, "t": round(t_list + (idx - 1) * step, 2), "fade": fade})
    return out


# Places boxes + numbered pins over nodes inside a srcdoc iframe; positions are measured in-page from the iframe DOM.
UI_PINS_JS = r"""
window.__placePins = function (frameId, overlayId, pins, hideT) {
  const ov = document.getElementById(overlayId);
  const fd = document.getElementById(frameId);
  const fr = fd.getBoundingClientRect(), orc = ov.getBoundingClientRect();
  const doc = fd.contentDocument;
  const used = {};
  pins.forEach((p) => {
    const el = p.sel.startsWith('text:')
      ? [...doc.body.querySelectorAll('*')].find((n) => n.children.length === 0 && n.textContent.trim() === p.sel.slice(5))
      : doc.querySelector(p.sel);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = fr.left - orc.left + r.left, y = fr.top - orc.top + r.top;
    const pad = p.sel === 'section.hero' ? 4 : 3;
    const box = document.createElement('div');
    box.className = 'box ' + p.kind;
    box.style.cssText = `left:${x - pad}px;top:${y - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
    box.dataset.show = p.t + ',' + hideT; box.dataset.fade = String(p.fade);
    ov.appendChild(box);
    const k = p.sel; used[k] = (used[k] || 0) + 1;
    const pin = document.createElement('div');
    pin.className = 'pin ' + p.kind; pin.textContent = p.n;
    const px = p.sel === 'section.hero' ? x + r.width - 12 : x + r.width + 4 + (used[k] - 1) * 22;
    const py = p.sel === 'section.hero' ? y - 10 : y + r.height / 2 - 10;
    pin.style.cssText = `left:${px}px;top:${py}px`;
    pin.dataset.show = p.t + ',' + hideT; pin.dataset.fade = String(p.fade);
    ov.appendChild(pin);
  });
};
"""


def scene_ui_slop(cap: Captures, lang: str):
    w, h = SCENES["ui-slop"]
    t = L10N[lang]
    dirty = cap.step("ui-slop", lang, "dirty")
    clean = cap.step("ui-slop", lang, "clean")
    dirty_html = cap.input("ui-slop", lang, "hero-card.html", 0)["content"]
    clean_html = cap.input("ui-slop", lang, "hero-card.html", 1)["content"]

    T_CMD = 0.6
    T_SWAP = 7.4
    cps = 40.0
    cmd_body = dirty["command"]
    t_typed = T_CMD + len(cmd_body) / cps
    T_LIST = t_typed + 0.4
    items = dirty["items"]
    # Defects first, then suggestions (CLI order)
    flist, t_list_end = findings_list(items, lang, T_LIST)
    T_CMD2 = T_SWAP + 0.9
    t_typed2 = T_CMD2 + len(cmd_body) / cps
    T_OK = t_typed2 + 0.4
    DUR = round(T_OK + 3.4, 2)

    pin_map = ui_pin_map(items, T_LIST, 0.18)

    keep = ["18 ms", "40M"]
    dsrc = esc(preview_doc(dirty_html, UI_FIXTURE_HELPERS))
    csrc = esc(preview_doc(clean_html, UI_FIXTURE_HELPERS))
    left = (
        f'<div class="card" style="left:20px;top:56px;width:450px;height:424px">'
        f'<div class="card-hd"><b>hero-card.html</b><span>{esc(t["rendered"])}</span></div>'
        f'<div class="pv" data-gone="0,{T_SWAP:.2f}"><iframe id="f-dirty" width="450" height="390" srcdoc="{dsrc}"></iframe></div>'
        f'<div class="pv" data-gone="{T_SWAP:.2f},"><iframe id="f-clean" width="450" height="390" srcdoc="{csrc}"></iframe></div>'
        f'<div id="overlay" class="abs" style="inset:34px 0 0 0;pointer-events:none"></div>'
        "</div>"
    )
    d, s = dirty["counts"]["defects"], dirty["counts"]["suggestions"]
    right = (
        f'<div class="card" style="left:484px;top:56px;width:456px;height:424px">'
        f'<div class="card-hd"><span>{esc(t["findings"])}</span><span>~/acme-web</span></div>'
        f'<div class="abs" style="left:14px;right:14px;top:46px">'
        f'<div class="cmdline" data-gone="0,{T_SWAP:.2f}"><span class="pr">$ </span><span class="cmd c-b" data-type="{T_CMD:.2f},{cps}" data-full="{esc(cmd_body)}"></span>'
        f'<span class="caret" data-caret="{T_CMD:.2f},{t_typed + 0.25:.2f}"></span></div>'
        f'<div class="cmdline" data-gone="{T_SWAP:.2f},"><span class="pr">$ </span><span class="cmd c-b" data-type="{T_CMD2:.2f},{cps}" data-full="{esc(cmd_body)}"></span>'
        f'<span class="caret" data-caret="{T_CMD2:.2f},{t_typed2 + 0.25:.2f}"></span></div>'
        f'<div style="margin-top:10px" data-gone="0,{T_SWAP:.2f}">{flist}</div>'
        f'<div style="margin-top:12px" data-gone="{T_SWAP:.2f},">'
        + "".join(
            f'<div class="ln term" data-show="{T_OK + i * 0.04:.2f}" data-fade="0" style="padding-left:{hang_indent(l)}ch;text-indent:-{hang_indent(l)}ch">{colorize(l) or "&nbsp;"}</div>'
            for i, l in enumerate(clean["stdoutLines"])
        )
        + "</div></div>"
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{t_list_end:.2f},{T_SWAP:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, d, s))}</span><span class="chip red mono">exit {dirty["exitCode"]}</span></div>'
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{T_OK + 0.2:.2f}">'
        f'<span class="chip ink">{esc(defect_label(lang, clean["counts"]["defects"]))}</span>'
        f'<span class="chip green mono">exit {clean["exitCode"]}</span>'
        f'<span class="chip green mono">{esc(t["facts_kept"])}: 18 ms · 40M</span></div>'
        "</div>"
    )
    js = (
        "window.__pins=" + json.dumps(pin_map) + ";"
        "window.__keep=" + json.dumps(keep) + ";"
        "window.__keepT=" + json.dumps(round(T_OK + 0.2, 2)) + ";"
        "window.__swapT=" + json.dumps(T_SWAP) + ";"
        + UI_PINS_JS
        + r"""
window.__setup = function () {
  window.__placePins('f-dirty', 'overlay', window.__pins, window.__swapT);
  const ov = document.getElementById('overlay');
  const fc = document.getElementById('f-clean');
  const cdoc = fc.contentDocument;
  const walker = cdoc.createTreeWalker(cdoc.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    window.__keep.forEach((tok) => {
      const i = node.textContent.indexOf(tok);
      if (i < 0) return;
      const rg = cdoc.createRange(); rg.setStart(node, i); rg.setEnd(node, i + tok.length);
      const b = document.createElement('div'); b.className = 'box k';
      b.dataset.measure = tok; b.__range = rg; b.dataset.show = window.__keepT; b.dataset.fade = '0.3';
      ov.appendChild(b);
    });
  }
};
window.__measure = function () {
  // clean iframe is display:none until swap; measure when visible
  const ov = document.getElementById('overlay');
  const fc = document.getElementById('f-clean');
  const fr = fc.getBoundingClientRect(), orc = ov.getBoundingClientRect();
  ov.querySelectorAll('[data-measure]').forEach((b) => {
    if (b.dataset.done) return;
    const r = b.__range.getBoundingClientRect();
    if (!r.width) return;
    b.style.cssText = `left:${fr.left - orc.left + r.left - 2}px;top:${fr.top - orc.top + r.top - 1}px;width:${r.width + 4}px;height:${r.height + 2}px`;
    b.dataset.done = '1';
  });
};
"""
    )
    bar = topbar(lang, t["ui_steps"], [(0, T_SWAP), (T_SWAP, T_CMD2), (T_CMD2, None)])
    return page(lang, w, h, bar + left + right, ui_css(), js), DUR, t_list_end + 1.2


DECK_CSS = """
.slide { position: absolute; background: #fff; border: 1px solid %(rule)s; box-shadow: 0 1px 0 rgba(20,23,26,.04); overflow: hidden; }
.slide .st { position: absolute; left: 26px; right: 26px; top: 15px; font-size: 19px; font-weight: 700; line-height: 1.2; color: %(ink)s; }
.slide .sb { position: absolute; left: 26px; right: 26px; top: 46px; bottom: 26px; overflow: hidden; color: #2A2E34; }
.slide .sb p { margin: 0 0 4px; }
.slide .ft { position: absolute; left: 26px; right: 26px; bottom: 9px; display: flex; justify-content: space-between;
  font-family: var(--mono); font-size: 10.5px; color: #9AA0A8; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 18px; }
.kpi { border-top: 2px solid %(ink)s; padding-top: 8px; font-size: 12px; line-height: 1.35; color: #2A2E34; }
.kpi b { display: block; font-size: 21px; font-weight: 700; color: %(ink)s; margin-bottom: 4px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.thumbs { position: absolute; left: 14px; right: 14px; bottom: 14px; display: flex; gap: 8px; }
.thumb { flex: 1; height: 54px; border: 1px solid %(rule)s; background: #fff; padding: 6px 7px; font-size: 8.5px; line-height: 1.25; color: %(ink)s; font-weight: 600; overflow: hidden; }
.thumb.on { border: 2px solid %(ink)s; padding: 5px 6px; }
.thumb i { display: block; font-style: normal; font-family: var(--mono); font-size: 8px; color: #9AA0A8; margin-bottom: 2px; font-weight: 400; }
"""


def deck_kpis(lang: str, body: list[str]) -> str:
    # body lines are the fixture's literal bullet text; the large figure is extracted from each line
    out = []
    for line in body:
        m = re.search(r"\d+% -> \d+%|[+]?\d+%", line)
        fig = m.group(0) if m else ""
        out.append(f'<div class="kpi"><b>{esc(fig)}</b>{esc(line)}</div>')
    return f'<div class="kpis">{"".join(out)}</div>'


def deck_dirty_slide(lang: str, slides: list[dict], items: list[dict], t_list: float, step: float, t_off: float,
                     autofit_label: str, fade: float | None = None, mark_d: float = 0.4) -> tuple[str, str]:
    """Last captured slide at its autofit scale, plus numbered marks timed to the findings list (item n at t_list + (n-1)*step).

    fade=None keeps the deck-office timing (0.2 s marks, runtime-default label fade)."""
    t = L10N[lang]
    label_fade = "" if fade is None else f' data-fade="{fade}"'
    fade = 0.2 if fade is None else fade
    s4 = slides[-1]
    scale = (s4.get("fontScale") or 100000) / 1000
    md = next(i for i in items if i["ruleId"].endswith("raw-markdown-leak"))
    autofit = next((i for i in items if i["ruleId"].endswith("slide-autofit-shrink")), None)
    wall = next((i for i in items if i["ruleId"].endswith("slide-word-wall")), None)
    idx_of = {it["ruleId"]: n for n, it in enumerate(items, 1)}

    def at(rule: dict) -> float:
        return t_list + (idx_of[rule["ruleId"]] - 1) * step

    lead = s4["body"][0]
    star = re.match(r"^(\*\*[^*]+\*\*)", lead).group(1)
    base_px = 13.0
    sw, sh = 432, 243  # 16:9
    t_fit = at(autofit) if autofit else t_list
    slide = (
        f'<div class="slide" style="left:9px;top:48px;width:{sw}px;height:{sh}px">'
        f'<div class="st" id="s-title">{esc(s4["title"])}</div>'
        f'<div class="sb" style="font-size:{base_px * scale / 100:.2f}px;line-height:1.25">'
        f'<p style="font-weight:600">{wrap_spans(lead, [(star, "mk mk-d", f"data-mark=\"{at(md):.2f},{mark_d}\"")])}</p>'
        + "".join(f"<p>{esc(p)}</p>" for p in s4["body"][1:])
        + "</div>"
        f'<div class="ft"><span>{esc(t["slide"].format(i=len(slides), n=len(slides)))}</span>'
        f'<span class="c-red" data-show="{t_fit:.2f},{t_off:.2f}"{label_fade} style="font-weight:700">{esc(autofit_label)}</span></div>'
        "</div>"
    )
    # boxes: autofit (defect warning) around body, word wall (suggestion) around body inset
    boxes = ""
    if autofit:
        n = idx_of[autofit["ruleId"]]
        boxes += (
            f'<div class="box d" style="left:29px;top:91px;width:{sw - 40}px;height:{sh - 72}px" data-show="{at(autofit):.2f},{t_off:.2f}" data-fade="{fade}"></div>'
            f'<div class="pin d" style="left:{sw - 18}px;top:81px" data-show="{at(autofit):.2f},{t_off:.2f}" data-fade="{fade}">{n}</div>'
        )
    if wall:
        n = idx_of[wall["ruleId"]]
        boxes += (
            f'<div class="box s" style="left:33px;top:107px;width:{sw - 48}px;height:{sh - 92}px" data-show="{at(wall):.2f},{t_off:.2f}" data-fade="{fade}"></div>'
            f'<div class="pin s" style="left:{sw - 18}px;top:101px" data-show="{at(wall):.2f},{t_off:.2f}" data-fade="{fade}">{n}</div>'
        )
    n_md = idx_of[md["ruleId"]]
    boxes += f'<div class="pin d" style="left:12px;top:88px" data-show="{at(md):.2f},{t_off:.2f}" data-fade="{fade}">{n_md}</div>'
    return slide, boxes


def scene_deck_office(cap: Captures, lang: str):
    w, h = SCENES["deck-office"]
    t = L10N[lang]
    dirty = cap.step("deck-office", lang, "dirty")
    clean = cap.step("deck-office", lang, "clean")
    dslides = cap.input("deck-office", lang, "quarterly-review.pptx", 0)["slides"]
    cslides = cap.input("deck-office", lang, "quarterly-review.pptx", 1)["slides"]
    s4, c4 = dslides[-1], cslides[-1]

    T_CMD = 0.6
    cps = 40.0
    cmd_body = dirty["command"]
    t_typed = T_CMD + len(cmd_body) / cps
    T_LIST = t_typed + 0.4
    flist, t_list_end = findings_list(dirty["items"], lang, T_LIST, step=0.25)
    T_SWAP = 7.6
    T_CMD2 = T_SWAP + 0.8
    t_typed2 = T_CMD2 + len(cmd_body) / cps
    T_OK = t_typed2 + 0.4
    DUR = round(T_OK + 3.4, 2)

    sw, sh = 432, 243  # 16:9
    autofit_label = f'normAutofit fontScale="{s4.get("fontScale")}"'
    slide_dirty, boxes = deck_dirty_slide(lang, dslides, dirty["items"], T_LIST, 0.25, T_SWAP, autofit_label)

    slide_clean = (
        f'<div class="slide" style="left:9px;top:48px;width:{sw}px;height:{sh}px">'
        f'<div class="st">{esc(c4["title"])}</div>'
        f'<div class="sb" style="font-size:15px">{deck_kpis(lang, c4["body"])}</div>'
        f'<div class="ft"><span>{esc(t["slide"].format(i=len(cslides), n=len(cslides)))}</span><span>100%</span></div>'
        "</div>"
    )
    thumbs_d = "".join(
        f'<div class="thumb{" on" if i == len(dslides) - 1 else ""}"><i>{i + 1}</i>{esc(s["title"])}</div>' for i, s in enumerate(dslides)
    )
    thumbs_c = "".join(
        f'<div class="thumb{" on" if i == len(cslides) - 1 else ""}"><i>{i + 1}</i>{esc(s["title"])}</div>' for i, s in enumerate(cslides)
    )
    keep = " · ".join(["48%", "31%", "34% -> 19%"])
    left = (
        f'<div class="card" style="left:20px;top:56px;width:450px;height:424px;background:#F1F3F0">'
        f'<div class="card-hd" style="background:#fff"><b>quarterly-review.pptx</b><span>PPTX</span></div>'
        f'<div data-gone="0,{T_SWAP:.2f}">{slide_dirty}{boxes}<div class="thumbs">{thumbs_d}</div></div>'
        f'<div data-gone="{T_SWAP:.2f},">{slide_clean}<div class="thumbs">{thumbs_c}</div></div>'
        "</div>"
    )
    d, s = dirty["counts"]["defects"], dirty["counts"]["suggestions"]
    right = (
        f'<div class="card" style="left:484px;top:56px;width:456px;height:424px">'
        f'<div class="card-hd"><span>{esc(t["findings"])}</span><span>~/board-deck</span></div>'
        f'<div class="abs" style="left:14px;right:14px;top:46px">'
        f'<div class="cmdline" data-gone="0,{T_SWAP:.2f}"><span class="pr">$ </span><span class="cmd c-b" data-type="{T_CMD:.2f},{cps}" data-full="{esc(cmd_body)}"></span>'
        f'<span class="caret" data-caret="{T_CMD:.2f},{t_typed + 0.25:.2f}"></span></div>'
        f'<div class="cmdline" data-gone="{T_SWAP:.2f},"><span class="pr">$ </span><span class="cmd c-b" data-type="{T_CMD2:.2f},{cps}" data-full="{esc(cmd_body)}"></span>'
        f'<span class="caret" data-caret="{T_CMD2:.2f},{t_typed2 + 0.25:.2f}"></span></div>'
        f'<div style="margin-top:10px" data-gone="0,{T_SWAP:.2f}">{flist}</div>'
        f'<div style="margin-top:12px" data-gone="{T_SWAP:.2f},">'
        + "".join(
            f'<div class="ln term" data-show="{T_OK + i * 0.04:.2f}" data-fade="0" style="padding-left:{hang_indent(l)}ch;text-indent:-{hang_indent(l)}ch">{colorize(l) or "&nbsp;"}</div>'
            for i, l in enumerate(clean["stdoutLines"])
        )
        + "</div></div>"
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{t_list_end:.2f},{T_SWAP:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, d, s))}</span><span class="chip red mono">exit {dirty["exitCode"]}</span></div>'
        f'<div class="abs" style="left:14px;right:14px;bottom:14px" data-show="{T_OK + 0.2:.2f}">'
        f'<div class="label" style="margin-bottom:6px">{esc(t["facts_kept"])}</div>'
        f'<div class="chiprow"><span class="chip green mono">{esc(keep)}</span>'
        f'<span class="chip ink">{esc(count_label(lang, clean["counts"]["defects"], clean["counts"]["suggestions"]))}</span>'
        f'<span class="chip green mono">exit {clean["exitCode"]}</span></div></div>'
        "</div>"
    )
    css = ui_css() + DECK_CSS % {"rule": RULE, "ink": INK}
    bar = topbar(lang, t["deck_steps"], [(0, T_SWAP), (T_SWAP, T_CMD2), (T_CMD2, None)])
    return page(lang, w, h, bar + left + right, css), DUR, t_list_end + 1.2


AGENT_SKIP = re.compile(r"^\s+(reason|prompt):")


def scene_agent_workflow(cap: Captures, lang: str):
    w, h = SCENES["agent-workflow"]
    t = L10N[lang]
    rec = cap.scene("agent-workflow", lang)
    init = cap.step("agent-workflow", lang, "init")
    chk = cap.step("agent-workflow", lang, "agent-check")
    fx = cap.step("agent-workflow", lang, "fix")
    rchk = cap.step("agent-workflow", lang, "agent-recheck")
    edited = cap.input("agent-workflow", lang, "docs/rollout.md")["content"]
    git = rec["git"]

    term = Term()
    # screen A: install hook, agent edits, agent-format check
    t1 = term.cmd(init["command"], 0.6)
    T_INIT = t1 + 0.3
    term.out(init["stdoutLines"], T_INIT)
    T_EDIT = T_INIT + 1.0
    term.gap(T_EDIT + 0.9)
    t2 = term.cmd(chk["command"], T_EDIT + 1.0, cps=48)
    T_CHK = t2 + 0.35
    t_chk_end = term.out(chk["stdoutLines"], T_CHK, skip=AGENT_SKIP)
    T_FIX0 = t_chk_end + 2.6
    # screen B (terminal cleared): safe fix, rerun
    term.lines = [l.replace('class="ln', f'data-gone="0,{T_FIX0:.2f}" class="ln', 1) for l in term.lines]
    gb = f"{T_FIX0:.2f},"
    t3 = term.cmd(fx["command"], T_FIX0 + 0.1, gone=gb)
    T_FIX = t3 + 0.3
    term.out(fx["stdoutLines"], T_FIX, gone=gb)
    term.gap(T_FIX + 0.6, gone=gb)
    t4 = term.cmd(rchk["command"], T_FIX + 0.7, cps=60, gone=gb)
    T_R = t4 + 0.35
    t_r_end = term.out(rchk["stdoutLines"], T_R, gone=gb, skip=AGENT_SKIP)
    DUR = round(t_r_end + 3.4, 2)

    defect = next(i for i in chk["items"] if i["kind"] == "defect")
    sugg = next(i for i in chk["items"] if i["kind"] == "suggestion")
    lines = edited.rstrip("\n").split("\n")
    rows = []
    for n, ln in enumerate(lines, 1):
        if defect["quote"] == ln.strip():
            inner = wrap_spans(ln, [(ln, "mk mk-d strike", f'data-mark="{T_CHK:.2f},0.4" data-strike="{T_FIX:.2f},0.4"')])
            c = f'class="collapse" data-collapse="{T_FIX + 0.45:.2f},0.4" data-h="44"'
            rows.append(f'<div class="no" {c}>{n}</div><div class="tx" {c}>{inner}</div>')
            continue
        if sugg["quote"] in ln:
            inner = wrap_spans(ln, [(sugg["quote"], "mk mk-s", f'data-mark="{T_CHK + 0.2:.2f},0.4"')])
        else:
            inner = esc(ln) if ln else "&nbsp;"
        if ln.startswith("# "):
            inner = f"<b>{inner}</b>"
        rows.append(f'<div class="no">{n}</div><div class="tx">{inner}</div>')
    file_view = (
        '<div class="ms" style="font-family:var(--mono);font-size:12px;line-height:18px;grid-template-columns:16px 1fr">'
        + "".join(rows).replace('class="no"', 'class="no" style="line-height:18px"').replace('data-h="44"', 'data-h="36"')
        + "</div>"
    )
    left = (
        f'<div class="card" style="left:20px;top:56px;width:330px;height:424px">'
        f'<div class="card-hd"><b>{esc(git["repo"])}</b><span>{esc(t["branch"])} {esc(git["branch"])}</span></div>'
        f'<div class="sheet-body" style="padding:10px 14px">'
        f'<div class="label" style="margin-bottom:4px">{esc(t["changed"])}</div>'
        f'<div class="mono" style="font-size:12px;line-height:19px">'
        f'<div data-show="{T_INIT:.2f}"><span class="c-green c-b">A</span>  .claude/settings.json</div>'
        f'<div data-show="{T_EDIT:.2f}"><span class="c-blue c-b">M</span>  docs/rollout.md</div></div>'
        f'<div style="border-top:1px solid {RULE};margin:8px -14px 0;padding:8px 14px 0" data-show="{T_EDIT:.2f}">'
        f'<div class="label" style="margin-bottom:5px">{esc(t["agent_edit"])}</div>'
        f"{file_view}</div>"
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{T_INIT:.2f},{T_CHK:.2f}"><span class="chip ink">{esc(t["hook_ready"])}</span></div>'
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{T_CHK + 0.3:.2f},{T_R:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, chk["counts"]["defects"], chk["counts"]["suggestions"]))}</span>'
        f'<span class="chip red mono">exit {chk["exitCode"]}</span></div>'
        f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{T_R + 0.3:.2f}">'
        f'<span class="chip ink">{esc(count_label(lang, rchk["counts"]["defects"], rchk["counts"]["suggestions"]))}</span>'
        f'<span class="chip green mono">exit {rchk["exitCode"]}</span></div>'
        "</div></div>"
    )
    termcard = (
        f'<div class="card term" style="left:364px;top:56px;width:576px;height:424px">'
        f'<div class="card-hd"><span>~/{esc(git["repo"])} ({esc(git["branch"])})</span><span>{esc(t["terminal"])}</span></div>'
        f"{term.html(14)}</div>"
    )
    bar = topbar(lang, t["agent_steps"], [(0, T_EDIT), (T_EDIT, T_FIX0), (T_FIX0, None)])
    return page(lang, w, h, bar + left + termcard), DUR, t_chk_end + 1.2


WB_CSS = """
.wb-head { position: absolute; left: 0; right: 0; top: 0; height: 58px; border-bottom: 1px solid %(rule)s; display: flex;
  align-items: center; justify-content: space-between; padding: 0 24px; background: %(paper)s; }
.wb-head h2 { margin: 0 14px 0 0; font-size: 17px; font-weight: 700; }
.seg { display: inline-flex; gap: 2px; padding: 2px; background: #ECEEE9; border-radius: 6px; }
.seg span { padding: 5px 12px; font-size: 13px; border-radius: 5px; color: #474C55; }
.seg span.on { background: #fff; color: %(ink)s; box-shadow: inset 0 0 0 1px #CDD0C9; font-weight: 600; }
.wb-local { font-family: var(--mono); font-size: 12px; color: #474C55; display: flex; align-items: center; gap: 7px; }
.wb-local i { width: 6px; height: 6px; border-radius: 3px; background: %(green)s; display: inline-block; }
.galley { position: absolute; left: 0; top: 58px; width: 760px; bottom: 0; background: #fff; border-right: 1px solid %(rule)s; }
.gbar { height: 52px; border-bottom: 1px solid %(rule)s; display: flex; align-items: center; padding: 0 20px; gap: 6px; }
.tab { padding: 6px 12px; font-size: 13px; border: 1px solid transparent; border-radius: 6px; color: #474C55; white-space: nowrap; }
.tab.on { border-color: #80868F; color: %(ink)s; font-weight: 600; background: #fff; }
.tab.hot { background: #ECEEE9; }
.stage { position: absolute; left: 0; right: 0; top: 52px; bottom: 44px; padding: 28px 40px 0 36px; }
.gfoot { position: absolute; left: 0; right: 0; bottom: 0; height: 44px; border-top: 1px solid %(rule)s; display: flex; align-items: center;
  padding: 0 20px; gap: 16px; font-family: var(--mono); font-size: 12px; color: %(muted)s; }
.proof { display: grid; grid-template-columns: 26px 1fr; column-gap: 18px; font-family: var(--serif); font-size: 20px; line-height: 33px; }
.proof .no { font-family: var(--mono); font-size: 12px; color: #9AA0A8; text-align: right; border-right: 1px solid %(rule)s; padding-right: 12px; margin-right: -12px; }
.rail { position: absolute; left: 760px; right: 0; top: 58px; bottom: 0; background: %(paper)s; }
.sum { height: 52px; border-bottom: 1px solid %(rule)s; display: flex; align-items: center; padding: 0 18px; gap: 10px;
  font-family: var(--mono); font-size: 13px; font-weight: 700; background: #fff; }
.sum .gl-d { display: inline-block; width: 18px; height: 0; border-top: 2px solid %(red)s; vertical-align: middle; margin-right: 6px; }
.sum .gl-s { display: inline-block; width: 18px; height: 0; border-top: 2px dashed %(blue)s; vertical-align: middle; margin-right: 6px; }
.sum .dot { color: #9AA0A8; font-weight: 400; }
.note { background: #fff; border-bottom: 1px solid %(rule)s; padding: 14px 18px 14px 16px; border-left: 3px solid transparent; }
.note.d { border-left-color: %(red)s; }
.note.s { border-left-color: %(blue)s; }
.note .nt { display: flex; justify-content: space-between; align-items: baseline; font-family: var(--mono); font-size: 12px; font-weight: 700; }
.note.d .nt { color: %(red)s; } .note.s .nt { color: %(blue)s; }
.note .nt span:last-child { color: #9AA0A8; font-weight: 400; }
.note .nq { font-family: var(--serif); font-size: 15.5px; line-height: 22px; margin: 8px 0 6px; color: %(ink)s; }
.note .nf { font-size: 13px; line-height: 19px; color: #474C55; }
.note .nf b { color: %(ink)s; }
.btn { display: inline-block; margin-top: 10px; padding: 6px 12px; border: 1px solid #80868F; border-radius: 6px; font-size: 13px; font-weight: 600; background: #fff; }
.btn.press { background: #ECEEE9; }
.okbox { margin: 18px; padding: 16px; background: #fff; border: 1px solid #A9D8BF; border-left: 3px solid %(green)s; font-size: 14px; line-height: 21px; }
.okbox .mono { font-size: 12px; line-height: 18px; color: %(ink)s; margin-top: 10px; white-space: pre-wrap; word-break: break-word; }
.diff .del { background: #FCE9E7; color: #7A271A; text-decoration: line-through; text-decoration-color: %(red)s; }
.diff .add { background: #E3F3EB; }
.diff .sgn { font-family: var(--mono); font-size: 13px; color: #9AA0A8; }
#cursor { position: absolute; left: 0; top: 0; width: 22px; height: 26px; z-index: 50; pointer-events: none; }
#cursor.press svg { transform: scale(0.9); transform-origin: 3px 3px; }
#click-ring { position: absolute; left: -10px; top: -10px; width: 20px; height: 20px; border-radius: 10px; border: 2px solid %(ink)s; z-index: 49; opacity: 0; }
"""


def scene_workbench_live(cap: Captures, lang: str):
    w, h = SCENES["workbench-live"]
    t = L10N[lang]
    st = {k: cap.step("workbench-live", lang, k) for k in ("original", "stripped", "still-ai", "clean", "verify")}
    txt = {k: cap.input("workbench-live", lang, f"{k}.md")["content"].rstrip("\n") for k in ("original", "stripped", "still-ai", "clean")}
    keep = ["12 minutes", "500,000 rows"] if lang == "en" else ["12 分钟", "500,000 行"]

    # timeline
    T_ORIG = 0.0
    T_CLICK_STRIP = 3.4
    T_STRIPPED = T_CLICK_STRIP + 0.25
    T_CLICK_TRAP = 6.6
    T_TRAP = T_CLICK_TRAP + 0.2
    T_CLICK_CLEAN = 10.0
    T_CLEAN = T_CLICK_CLEAN + 0.2
    T_CLICK_DIFF = 13.0
    T_DIFF = T_CLICK_DIFF + 0.2
    DUR = round(T_DIFF + 4.4, 2)

    def proof(text: str, items: list[dict], t0: float, strike: dict | None = None, collapse_line: int | None = None,
              t_collapse: float = 0) -> str:
        rows = []
        for n, ln in enumerate(text.split("\n"), 1):
            spans = []
            for it in items:
                if it.get("line") != n:
                    continue
                if it["kind"] == "defect":
                    attrs = f'data-mark="{t0:.2f},0.45"'
                    cls = "mk mk-d"
                    if strike is not None and strike["quote"] == it["quote"]:
                        cls += " strike"
                        attrs += f' data-strike="{strike["t"]:.2f},0.25"'
                    spans.append((it["quote"], cls, attrs))
                else:
                    sub = removed_prefix(it["quote"], it.get("replacement")) if it.get("fixSafety") == "safe" else it["quote"]
                    spans.append((sub, "mk mk-s", f'data-mark="{t0 + 0.15:.2f},0.45"'))
            inner = wrap_spans(ln, spans) if spans else (esc(ln) if ln else "&nbsp;")
            if collapse_line == n:
                c = f'class="collapse" data-collapse="{t_collapse:.2f},0.35" data-h="62"'
                rows.append(f'<div class="no" {c}>{n}</div><div class="tx" {c}>{inner}</div>')
            else:
                rows.append(f'<div class="no">{n}</div><div class="tx">{inner}</div>')
        return f'<div class="proof">{"".join(rows)}</div>'

    orig_items = st["original"]["items"]
    wrapper = next(i for i in orig_items if i["kind"] == "defect")
    # Original -> strip wrapper: line 1 struck then collapsed (line 2 blank collapses too)
    orig_view = proof(txt["original"], orig_items, 0.6, strike={"quote": wrapper["quote"], "t": T_STRIPPED},
                      collapse_line=None)
    stripped_view = proof(txt["stripped"], st["stripped"]["items"], T_STRIPPED + 0.15)
    trap_view = proof(txt["still-ai"], st["still-ai"]["items"], T_TRAP + 0.3)
    clean_view = proof(txt["clean"], [], 0)
    # diff view: original lines removed, clean line added; kept facts outlined
    olines = [l for l in txt["original"].split("\n") if l.strip()]
    clean_line = txt["clean"]
    kspans = [(k, "mk mk-k", f'data-mark="{T_DIFF + 0.5:.2f},0.4"') for k in keep]
    diff_rows = "".join(
        f'<div class="sgn">−</div><div><span class="del">{esc(l)}</span></div>' for l in olines
    ) + f'<div class="sgn">+</div><div><span class="add">{wrap_spans(clean_line, kspans)}</span></div>'
    diff_view = f'<div class="proof diff" style="row-gap:10px">{diff_rows}</div>'

    stage = (
        f'<div class="stage">'
        f'<div data-gone="0,{T_STRIPPED + 0.3:.2f}">{orig_view}</div>'
        f'<div data-gone="{T_STRIPPED + 0.3:.2f},{T_TRAP:.2f}">{stripped_view}</div>'
        f'<div data-gone="{T_TRAP:.2f},{T_CLEAN:.2f}">{trap_view}</div>'
        f'<div data-gone="{T_CLEAN:.2f},{T_DIFF:.2f}">{clean_view}</div>'
        f'<div data-gone="{T_DIFF:.2f},">{diff_view}</div>'
        "</div>"
    )

    tabs = t["wb_tabs"]
    tab_html = (
        f'<span class="tab" data-cls="on@0,{T_TRAP:.2f}">{esc(tabs[0])}</span>'
        f'<span class="tab" data-cls="on@{T_TRAP:.2f},{T_CLEAN:.2f};hot@{T_CLICK_TRAP - 0.5:.2f},{T_TRAP:.2f}">{esc(tabs[1])}</span>'
        f'<span class="tab" data-cls="on@{T_CLEAN:.2f},{T_DIFF:.2f};hot@{T_CLICK_CLEAN - 0.5:.2f},{T_CLEAN:.2f}">{esc(tabs[2])}</span>'
        f'<span class="tab" data-cls="on@{T_DIFF:.2f},;hot@{T_CLICK_DIFF - 0.5:.2f},{T_DIFF:.2f}">{esc(tabs[3])}</span>'
    )

    def stats(text: str) -> str:
        n = len(text.split("\n"))
        out = t["wb_lines_chars"].format(l=n, c=len(text))
        return out.replace("1 lines", "1 line") if lang == "en" else out

    foot = (
        '<div class="gfoot">'
        f'<span data-gone="0,{T_STRIPPED + 0.3:.2f}">original.md</span>'
        f'<span data-gone="{T_STRIPPED + 0.3:.2f},{T_TRAP:.2f}">stripped.md</span>'
        f'<span data-gone="{T_TRAP:.2f},{T_CLEAN:.2f}">still-ai.md</span>'
        f'<span data-gone="{T_CLEAN:.2f},{T_DIFF:.2f}">clean.md</span>'
        f'<span data-gone="{T_DIFF:.2f},">{esc(t["wb_diff_title"])}</span>'
        f'<span data-gone="0,{T_STRIPPED + 0.3:.2f}">{esc(stats(txt["original"]))}</span>'
        f'<span data-gone="{T_STRIPPED + 0.3:.2f},{T_TRAP:.2f}">{esc(stats(txt["stripped"]))}</span>'
        f'<span data-gone="{T_TRAP:.2f},{T_CLEAN:.2f}">{esc(stats(txt["still-ai"]))}</span>'
        f'<span data-gone="{T_CLEAN:.2f},">{esc(stats(txt["clean"]))}</span>'
        "</div>"
    )
    galley = (
        '<div class="galley">'
        f'<div class="gbar">{tab_html}</div>{stage}{foot}</div>'
    )

    def summary(d: int, s: int, a: float, b: float | None) -> str:
        win = f"{a:.2f},{'' if b is None else f'{b:.2f}'}"
        if lang == "zh":
            dl, sl = f"{d} 处硬伤", f"{s} 条建议"
        else:
            dl = f"{d} {'Defect' if d == 1 else 'Defects'}"
            sl = f"{s} {'Suggestion' if s == 1 else 'Suggestions'}"
        color_d = RED if d else MUTED
        color_s = BLUE if s else MUTED
        return (
            f'<div class="abs sum" style="left:0;right:0;top:0" data-gone="{win}">'
            f'<span style="color:{color_d}"><span class="gl-d"></span>{esc(dl)}</span><span class="dot">·</span>'
            f'<span style="color:{color_s}"><span class="gl-s"></span>{esc(sl)}</span></div>'
        )

    def note(it: dict, btn: str | None = None, btn_id: str = "", press_t: float | None = None) -> str:
        kind = "d" if it["kind"] == "defect" else "s"
        loc = f'{it["line"]}:1'
        fix = ""
        if it.get("replacement") is not None:
            rep = it["replacement"]
            fix_txt = esc(rep) if rep else ("(Delete span)" if lang == "en" else "（删除整句）")
            fix = f'<div class="nf"><b>{esc(t["wb_fix"])}:</b> {fix_txt}</div>'
        b = ""
        if btn:
            cls = f' data-cls="press@{press_t:.2f},{press_t + 0.25:.2f}"' if press_t is not None else ""
            b = f'<span class="btn" id="{btn_id}"{cls}>{esc(btn)}</span>'
        return (
            f'<div class="note {kind}"><div class="nt"><span>{esc(it["ruleId"])}</span><span>{loc}</span></div>'
            f'<div class="nq">“{esc(short_quote(it["quote"], 90))}”</div>{fix}{b}</div>'
        )

    o = st["original"]
    sp = st["stripped"]
    tr = st["still-ai"]
    cl = st["clean"]
    vf = st["verify"]
    o_def = next(i for i in o["items"] if i["kind"] == "defect")
    o_sug = next(i for i in o["items"] if i["kind"] == "suggestion")
    rail = (
        '<div class="rail">'
        + summary(o["counts"]["defects"], o["counts"]["suggestions"], 0, T_STRIPPED)
        + summary(sp["counts"]["defects"], sp["counts"]["suggestions"], T_STRIPPED, T_TRAP)
        + summary(tr["counts"]["defects"], tr["counts"]["suggestions"], T_TRAP, T_CLEAN)
        + summary(cl["counts"]["defects"], cl["counts"]["suggestions"], T_CLEAN, None)
        + '<div class="abs" style="left:0;right:0;top:52px">'
        f'<div data-gone="0,{T_STRIPPED:.2f}" data-show="0.7" data-fade="0">{note(o_def, t["wb_strip"], "btn-strip", T_CLICK_STRIP)}{note(o_sug)}</div>'
        f'<div data-gone="{T_STRIPPED:.2f},{T_TRAP:.2f}">{note(sp["items"][0], t["wb_apply"])}</div>'
        f'<div data-gone="{T_TRAP:.2f},{T_CLEAN:.2f}" data-show="{T_TRAP + 0.3:.2f}" data-fade="0">{note(tr["items"][0], t["wb_review"])}</div>'
        f'<div data-gone="{T_CLEAN:.2f},{T_DIFF:.2f}"><div class="okbox"><b class="c-green">✓</b> {esc(t["wb_none"])}</div></div>'
        f'<div data-gone="{T_DIFF:.2f},"><div class="okbox" data-show="{T_DIFF + 0.3:.2f}" data-fade="0">'
        f'<div class="label" style="margin-bottom:6px">{esc(t["facts_kept"])}</div>'
        f'<div class="chiprow"><span class="chip green mono">{esc(keep[0])}</span><span class="chip green mono">{esc(keep[1])}</span></div>'
        f'<div class="mono"><span class="c-mut">$ </span>{esc(vf["command"])}</div>'
        f'<div class="mono">{colorize(vf["stdoutLines"][0])}</div></div></div>'
        "</div></div>"
    )
    head = (
        '<div class="wb-head"><div style="display:flex;align-items:center">'
        f'<h2>{esc(t["wb_title"])}</h2><div class="seg"><span class="on">{esc(t["wb_example"])}</span><span>{esc(t["wb_mydraft"])}</span></div></div>'
        f'<div class="wb-local"><i></i>{esc(t["wb_local"])}</div></div>'
    )
    cursor = (
        '<div id="click-ring"></div>'
        '<div id="cursor"><svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L13.6 22.6 L10.2 15.3 L17 15.3 Z" '
        f'fill="{INK}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>'
    )
    js = (
        f"window.__clicks=[{T_CLICK_STRIP},{T_CLICK_TRAP},{T_CLICK_CLEAN},{T_CLICK_DIFF}];"
        + r"""
window.__setup = function () {
  const pos = (sel, fx, fy) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
  const strip = pos('#btn-strip', 0.45, 0.6);
  const tabs = [...document.querySelectorAll('.gbar .tab')].map((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.6]; });
  const c = window.__clicks;
  window.__clickPts = [strip, tabs[1], tabs[2], tabs[3]];
  window.__cursor = [
    [0, 640, 470], [c[0] - 0.8, 640, 470], [c[0], strip[0], strip[1]],
    [c[1] - 0.7, strip[0], strip[1]], [c[1], tabs[1][0], tabs[1][1]],
    [c[2] - 0.6, tabs[1][0], tabs[1][1]], [c[2], tabs[2][0], tabs[2][1]],
    [c[3] - 0.6, tabs[2][0], tabs[2][1]], [c[3], tabs[3][0], tabs[3][1]],
    [c[3] + 0.9, tabs[3][0], tabs[3][1]], [c[3] + 1.7, 600, 540],
  ];
  window.__clickAt = function (t) {
    let p = window.__clickPts[0];
    c.forEach((ct, i) => { if (t >= ct) p = window.__clickPts[i]; });
    return p;
  };
};
"""
    )
    css = WB_CSS % {"rule": RULE, "paper": PAPER, "ink": INK, "muted": MUTED, "red": RED, "blue": BLUE, "green": GREEN}
    body = head + galley + rail + cursor
    return page(lang, w, h, body, css, js), DUR, 2.2


TOUR_CSS = """
.beat { position: absolute; inset: 0; }
.tour-doc { position: absolute; left: 0; right: 0; top: 34px; bottom: 0; display: flex; align-items: center; padding: 0 22px 18px 16px; }
.tour-doc .ms { font-size: 19.5px; line-height: 34px; row-gap: 10px; grid-template-columns: 22px 1fr; }
.tour-doc .ms .no { line-height: 34px; }
.ipin { display: inline-flex; width: 18px; height: 18px; border-radius: 9px; font-family: var(--mono); font-size: 10.5px; font-weight: 700;
  color: #fff; align-items: center; justify-content: center; vertical-align: 2px; margin-right: 7px; }
.ipin.d { background: %(red)s; } .ipin.s { background: %(blue)s; }
"""


def scene_multimodal_tour(cap: Captures, lang: str):
    """Three modality beats (Markdown, HTML, PPTX), each replaying one captured `dislop check` step verbatim."""
    w, h = SCENES["multimodal-tour"]
    t = L10N[lang]
    (doc_src, doc_id), (web_src, web_id), (deck_src, deck_id) = SCENE_SOURCES["multimodal-tour"]
    s_doc = cap.step(doc_src, lang, doc_id)
    s_web = cap.step(web_src, lang, web_id)
    s_deck = cap.step(deck_src, lang, deck_id)

    B1, B2, B3 = 0.0, 3.2, 6.4  # tab windows: ~3.2 s, ~3.2 s, then the Slides tab holds to the end
    DUR = 10.2
    cps = 80.0
    # Findings, pins, and chips appear in one frame (as CLI output does) and marks draw in two frames:
    # each partial-opacity frame re-encodes the anti-aliased text, which kept the lossless WebP over 250 KB.
    MARK_D = 0.16

    def windows(b: float, b_end: float | None) -> str:
        return f"{b:.2f},{'' if b_end is None else f'{b_end:.2f}'}"

    def findings_panel(step: dict, b: float, b_end: float | None, cwd: str, list_step: float) -> tuple[str, float]:
        cmd_body = step["command"]
        t_cmd = b + 0.2
        t_typed = t_cmd + len(cmd_body) / cps
        t_list = t_typed + 0.15
        flist, t_end = findings_list(step["items"], lang, t_list, step=list_step, fade=0)
        d, s = step["counts"]["defects"], step["counts"]["suggestions"]
        html_out = (
            f'<div class="beat" data-gone="{windows(b, b_end)}">'
            f'<div class="card-hd"><span>{esc(t["findings"])}</span><span>{esc(cwd)}</span></div>'
            f'<div class="abs" style="left:14px;right:14px;top:46px">'
            f'<div class="cmdline"><span class="pr">$ </span><span class="cmd c-b" data-type="{t_cmd:.2f},{cps}" data-full="{esc(cmd_body)}"></span>'
            f'<span class="caret" data-caret="{t_cmd:.2f},{t_typed + 0.25:.2f}"></span></div>'
            f'<div style="margin-top:10px">{flist}</div></div>'
            f'<div class="abs chiprow" style="left:14px;bottom:14px" data-show="{t_end:.2f}" data-fade="0">'
            f'<span class="chip ink">{esc(count_label(lang, d, s))}</span>'
            f'<span class="chip red mono">exit {step["exitCode"]}</span></div>'
            "</div>"
        )
        return html_out, t_list

    def list_start(step: dict, b: float) -> float:
        return b + 0.2 + len(step["command"]) / cps + 0.15

    # beat 1: Markdown draft, numbered marks timed to the findings list
    right1, tl1 = findings_panel(s_doc, B1, B2, "~/acme-api", 0.16)
    draft = cap.input(doc_src, lang, "launch-note.md", 0)["content"].rstrip("\n").split("\n")
    items1 = s_doc["items"]
    rows = []
    for n, line in enumerate(draft, 1):
        spans, pins = [], ""
        for idx, it in enumerate(items1, 1):
            if it.get("line") not in (None, n) or it["quote"] not in line:
                continue
            kind = "d" if it["kind"] == "defect" else "s"
            t_on = tl1 + (idx - 1) * 0.16
            sub = it["quote"] if kind == "d" else removed_prefix(it["quote"], it.get("replacement")).rstrip()
            spans.append((sub, f"mk mk-{kind}", f'data-mark="{t_on:.2f},{MARK_D}"'))
            pins += f'<span class="ipin {kind}" data-show="{t_on:.2f}" data-fade="0">{idx}</span>'
        rows.append(ms_line(n, pins + wrap_spans(line, spans) if spans else esc(line)))
    left1 = (
        f'<div class="beat" data-gone="{windows(B1, B2)}">'
        f'<div class="card-hd"><b>launch-note.md</b><span>Markdown</span></div>'
        f'<div class="tour-doc"><div class="ms">{"".join(rows)}</div></div></div>'
    )

    # beat 2: rendered HTML hero card with pins placed over the iframe DOM
    right2, tl2 = findings_panel(s_web, B2, B3, "~/acme-web", 0.16)
    web_html = cap.input(web_src, lang, "hero-card.html", 0)["content"]
    left2 = (
        f'<div class="beat" data-gone="{windows(B2, B3)}">'
        f'<div class="card-hd"><b>hero-card.html</b><span>{esc(t["rendered"])}</span></div>'
        f'<div class="pv"><iframe id="f-tour" width="450" height="390" srcdoc="{esc(preview_doc(web_html, UI_FIXTURE_HELPERS))}"></iframe></div>'
        f'<div id="tour-ov" class="abs" style="inset:34px 0 0 0;pointer-events:none"></div></div>'
    )
    pins2 = ui_pin_map(s_web["items"], tl2, 0.16, fade=0)

    # beat 3: last slide of the captured deck at its autofit scale
    right3, tl3 = findings_panel(s_deck, B3, None, "~/board-deck", 0.16)
    slides = cap.input(deck_src, lang, "quarterly-review.pptx", 0)["slides"]
    pct = round((slides[-1].get("fontScale") or 100000) / 1000)
    slide, boxes = deck_dirty_slide(lang, slides, s_deck["items"], tl3, 0.16, DUR + 1, t["autofit"].format(pct=pct),
                                    fade=0, mark_d=MARK_D)
    thumbs = "".join(
        f'<div class="thumb{" on" if i == len(slides) - 1 else ""}"><i>{i + 1}</i>{esc(s["title"])}</div>' for i, s in enumerate(slides)
    )
    left3 = (
        f'<div class="beat" data-gone="{windows(B3, None)}" style="background:#F1F3F0">'
        f'<div class="card-hd" style="background:#fff"><b>quarterly-review.pptx</b><span>PPTX</span></div>'
        f'{slide}{boxes}<div class="thumbs">{thumbs}</div></div>'
    )
    assert abs(tl1 - list_start(s_doc, B1)) < 1e-9 and tl3 + 3 * 0.16 + 0.25 <= DUR - 1.8, "tour timing drifted"

    left = f'<div class="card" style="left:20px;top:56px;width:450px;height:424px">{left1}{left2}{left3}</div>'
    right = f'<div class="card" style="left:484px;top:56px;width:456px;height:424px">{right1}{right2}{right3}</div>'
    bar = topbar(lang, t["tour_tabs"], [(B1, B2), (B2, B3), (B3, None)])
    js = (
        UI_PINS_JS
        + "window.__tourPins=" + json.dumps(pins2) + ";"
        + f"window.__setup = function () {{ window.__placePins('f-tour', 'tour-ov', window.__tourPins, {B3}); }};"
    )
    css = ui_css() + DECK_CSS % {"rule": RULE, "ink": INK} + TOUR_CSS % {"red": RED, "blue": BLUE}
    # poster: the Web UI beat once every pin and the count/exit chips are on screen
    return page(lang, w, h, bar + left + right, css, js), DUR, B2 + 2.7


BUILDERS = {
    "multimodal-tour": scene_multimodal_tour,
    "cli-check": scene_cli_check,
    "fix-verify": scene_fix_verify,
    "ui-slop": scene_ui_slop,
    "deck-office": scene_deck_office,
    "agent-workflow": scene_agent_workflow,
    "workbench-live": scene_workbench_live,
}


def build_scene_html(slug: str, lang: str, cap: Captures | None = None):
    """Public for verify_demos_v3.py: returns (html, duration, poster_t)."""
    return BUILDERS[slug](cap or Captures(), lang)


def visible_text_of(html_text: str) -> str:
    """Rough visible-text extraction (tags, scripts, styles stripped; srcdoc fixtures included)."""
    s = re.sub(r"<script>.*?</script>", " ", html_text, flags=re.S)
    s = re.sub(r"<style>.*?</style>", " ", s, flags=re.S)
    srcdocs = [html.unescape(m) for m in re.findall(r'srcdoc="([^"]*)"', s)]
    s = re.sub(r'srcdoc="[^"]*"', " ", s)
    data_full = [html.unescape(m) for m in re.findall(r'data-full="([^"]*)"', s)]
    text = re.sub(r"<[^>]+>", " ", s)
    parts = [html.unescape(text)] + data_full
    for d in srcdocs:
        d = re.sub(r"<style>.*?</style>", " ", d, flags=re.S)
        d = re.sub(r"<title>.*?</title>", " ", d, flags=re.S)
        parts.append(html.unescape(re.sub(r"<[^>]+>", " ", d)))
    return " ".join(parts)


# ---------------------------------------------------------------------------
# Rendering + encoding
# ---------------------------------------------------------------------------
def hex_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def pin_palette(palette_png: Path) -> None:
    """Force exact brand colors into the ffmpeg palette (nearest free slot) so flat areas stay pure."""
    from PIL import Image

    im = Image.open(palette_png).convert("RGB")
    px = [im.getpixel((x, y)) for y in range(im.height) for x in range(im.width)]
    pinned: set[int] = set()
    for hx in PINNED_COLORS:
        c = hex_rgb(hx)
        if c in px:
            pinned.add(px.index(c))
            continue
        best, bd = None, 1e9
        for i, p in enumerate(px):
            if i in pinned:
                continue
            d = sum((a - b) ** 2 for a, b in zip(p, c))
            if d < bd:
                best, bd = i, d
        px[best] = c
        pinned.add(best)
    for i, c in enumerate(px):
        im.putpixel((i % im.width, i // im.width), c)
    im.save(palette_png)


def encode_gif(groups: list[tuple[Path, int]], out: Path, tmp: Path) -> None:
    concat = tmp / "concat.txt"
    lines = ["ffconcat version 1.0"]
    for fp, dur in groups:
        lines.append(f"file '{fp.name}'")
        lines.append(f"duration {dur / 1000:.3f}")
    lines.append(f"file '{groups[-1][0].name}'")
    concat.write_text("\n".join(lines) + "\n")
    palette = tmp / "palette.png"
    base = ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat)]
    subprocess.run(base + ["-vf", "palettegen=max_colors=96:stats_mode=diff", "-update", "1", str(palette)], check=True)
    pin_palette(palette)
    raw = tmp / "raw.gif"
    subprocess.run(
        base + ["-i", str(palette), "-lavfi", "[0:v][1:v]paletteuse=dither=none:diff_mode=rectangle",
                "-fps_mode", "vfr", "-loop", "0", str(raw)],
        check=True,
    )
    subprocess.run(["gifsicle", "-O3", "--no-comments", str(raw), "-o", str(out)], check=True)


def encode_webp(groups: list[tuple[Path, int]], out: Path, lossless: bool, q: int = 84) -> None:
    cmd = ["img2webp", "-loop", "0", "-min_size"]
    cmd += ["-lossless", "-m", "4"] if lossless else ["-lossy", "-q", str(q), "-m", "4", "-sharp_yuv"]
    for fp, dur in groups:
        cmd += ["-d", str(dur), str(fp)]
    cmd += ["-o", str(out)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def encode_video(webp: Path) -> None:
    # Keep the source timeline, including the hold on the last result.
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", str(webp),
        "-vf", f"fps={FPS},format=yuv420p", "-c:v", "libx264", "-crf", "15",
        "-preset", "slow", "-movflags", "+faststart", str(webp.with_suffix(".mp4")),
    ], check=True)


def save_poster(src: Path, out: Path) -> None:
    from PIL import Image

    im = Image.open(src).convert("RGB")
    for colors in (128, 96, 64):
        q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        q.save(out, format="PNG", optimize=True)
        if out.stat().st_size <= 78 * 1024:
            return


def contact_sheet(frames: list[Path], out: Path, title: str) -> None:
    from PIL import Image, ImageDraw

    cols = 3
    rows = math.ceil(len(frames) / cols)
    sample = Image.open(frames[0])
    tw = 420
    th = int(tw * sample.height / sample.width)
    pad = 14
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * pad, rows * th + (rows + 1) * pad + 26), hex_rgb(PAPER))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 8), title, fill=hex_rgb(INK))
    for i, fp in enumerate(frames):
        r, c = divmod(i, cols)
        x, y = pad + c * (tw + pad), 26 + pad + r * (th + pad)
        sheet.paste(Image.open(fp).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
        d.rectangle([x, y, x + tw - 1, y + th - 1], outline=hex_rgb(RULE))
    sheet.save(out, optimize=True)


WEBP_BUDGET = 220 * 1024


def render_one(browser, cap: Captures, slug: str, lang: str, sheets: Path | None, keep: Path | None) -> dict:
    w, h = SCENES[slug]
    html_text, duration, poster_t = build_scene_html(slug, lang, cap)
    name = f"{slug}-{lang}-{VERSION_TAG}"
    with tempfile.TemporaryDirectory(prefix=f"dislop-v3-{name}-") as td:
        tmp = Path(td)
        page_file = tmp / "scene.html"
        page_file.write_text(html_text, encoding="utf-8")
        ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1,
                                  locale="zh-CN" if lang == "zh" else "en-US")
        pg = ctx.new_page()
        pg.goto(page_file.as_uri(), wait_until="load")
        pg.evaluate("document.fonts.ready")
        pg.wait_for_timeout(250)
        pg.evaluate("window.__setup && window.__setup()")
        total = int(round(duration * FPS))
        frame_ms = int(round(1000 / FPS))
        groups: list[tuple[Path, int]] = []
        last_sig = None
        last_hash = None
        poster_idx = min(total - 1, int(round(poster_t * FPS)))
        poster_src = None
        sample_idx = sorted({0, int(total * 0.2), int(total * 0.4), poster_idx, int(total * 0.7), total - 1})
        samples: list[Path] = []
        for i in range(total):
            t = i / FPS
            sig = pg.evaluate(f"window.__renderAt({t:.4f})")
            pg.evaluate("window.__measure && window.__measure()")
            if sig == last_sig and groups:
                fp, d = groups[-1]
                groups[-1] = (fp, d + frame_ms)
            else:
                fp = tmp / f"f{i:05d}.png"
                pg.screenshot(path=str(fp))
                hsh = hashlib.sha1(fp.read_bytes()).hexdigest()
                if hsh == last_hash and groups:
                    pfp, d = groups[-1]
                    groups[-1] = (pfp, d + frame_ms)
                    fp.unlink()
                    fp = pfp
                else:
                    groups.append((fp, frame_ms))
                    last_hash = hsh
                last_sig = sig
            cur = groups[-1][0]
            if i == poster_idx:
                poster_src = cur
            if i in sample_idx:
                samples.append(cur)
        ctx.close()

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        out_webp = OUT_DIR / f"{name}.webp"
        out_gif = OUT_DIR / f"{name}.gif"
        out_poster = OUT_DIR / f"{name}-poster.png"
        encode_webp(groups, out_webp, lossless=True)
        mode = "lossless"
        if out_webp.stat().st_size > WEBP_BUDGET:
            for q in (84, 80, 76):
                encode_webp(groups, out_webp, lossless=False, q=q)
                mode = f"lossy-q{q}"
                if out_webp.stat().st_size <= WEBP_BUDGET:
                    break
        if slug != "multimodal-tour":
            encode_video(out_webp)
        encode_gif(groups, out_gif, tmp)
        save_poster(poster_src, out_poster)
        # README copies (GIF + poster) stay byte-identical to the site copies
        README_DIR.mkdir(parents=True, exist_ok=True)
        for src in (out_gif, out_poster):
            shutil.copyfile(src, README_DIR / src.name)
        if sheets:
            sheets.mkdir(parents=True, exist_ok=True)
            contact_sheet(samples, sheets / f"{name}-sheet.png", f"{name}  {w}x{h}  {duration:.1f}s  poster@{poster_t:.1f}s")
        if keep:
            dst = keep / name
            if dst.exists():
                shutil.rmtree(dst)
            dst.mkdir(parents=True)
            for fp, _ in groups:
                shutil.copy(fp, dst / fp.name)
            (dst / "scene.html").write_text(html_text, encoding="utf-8")
        return {
            "name": name,
            "duration": duration,
            "unique_frames": len(groups),
            "final_hold_ms": groups[-1][1],
            "webp_kb": round(out_webp.stat().st_size / 1024, 1),
            "webp_mode": mode,
            "gif_kb": round(out_gif.stat().st_size / 1024, 1),
            "poster_kb": round(out_poster.stat().st_size / 1024, 1),
        }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", default="", help="comma-separated slugs")
    ap.add_argument("--lang", default="", choices=["", "en", "zh"])
    ap.add_argument("--sheets-dir", default=str(Path(tempfile.gettempdir()) / "dislop-v3-sheets"))
    ap.add_argument("--keep-frames", default="", help="copy unique frames + scene.html here for inspection")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    cap = Captures()
    pkg_ver = json.loads((ROOT / "package.json").read_text())["version"]
    if cap.data.get("dislopVersion") != pkg_ver:
        print(f"captures.json was taken from {cap.data.get('dislopVersion')}, expected {pkg_ver}", file=sys.stderr)
        return 1
    only = [s for s in args.only.split(",") if s] or list(SCENES)
    langs = [args.lang] if args.lang else ["en", "zh"]
    sheets = Path(args.sheets_dir) if args.sheets_dir else None
    keep = Path(args.keep_frames) if args.keep_frames else None
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for slug in only:
            for lang in langs:
                r = render_one(browser, cap, slug, lang, sheets, keep)
                results.append(r)
                print(
                    f"  [ok] {r['name']}: {r['duration']:.1f}s, {r['unique_frames']} unique frames, final hold {r['final_hold_ms']} ms, "
                    f"webp {r['webp_kb']} KB ({r['webp_mode']}), gif {r['gif_kb']} KB, poster {r['poster_kb']} KB",
                    flush=True,
                )
        browser.close()
    if sheets:
        print(f"contact sheets: {sheets}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
