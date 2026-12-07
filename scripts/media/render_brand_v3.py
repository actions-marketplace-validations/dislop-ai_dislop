#!/usr/bin/env python3
"""
Regenerate README banners, Open Graph cards, and the GitHub social preview from captures.json.

Outputs:
    assets/banner-{light,dark,zh-light,zh-dark}.svg   (copied to site/assets/)
    assets/og-card.svg, assets/og-card.png,
    assets/og-card-zh.svg, assets/og-card-zh.png      (copied to site/assets/)
    assets/social-preview.png                         (1280x640 RGB, GitHub repository social preview; assets/ only)

The specimen lines, rule IDs, and the "1 Defect · 1 Suggestion" counts come from
the `brand-specimen` scene in captures.json (real `dislop check --no-llm` output).
Specimen text nodes carry data-dislop-ignore="true" so `dislop check assets/` stays 0/0.

Specimen layout is pinned for every renderer:
  - the Suggestion line is two <text> elements (opener, remainder) with explicit x, never a
    <tspan> that relies on a trailing space (librsvg drops it and renders "thatp95");
  - widths are measured in Chromium with the same system serif that rsvg-convert resolves
    (Georgia / Songti SC), and pinned with textLength + lengthAdjust so browsers that fall back
    to another font keep the washes, the dashed underline, and the dele loop aligned.
  An embedded web font is deliberately not used: librsvg ignores @font-face and textLength, so
  marks measured against an embedded face would drift from the glyphs rsvg actually draws.

Usage: python3 scripts/media/render_brand_v3.py
"""

from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
CAPTURES = Path(__file__).resolve().parent / "captures.json"
ASSETS = ROOT / "assets"
SITE_ASSETS = ROOT / "site" / "assets"
SOCIAL_PREVIEW = ASSETS / "social-preview.png"
SOCIAL_PREVIEW_MAX = 300 * 1024

SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
SANS_ZH = "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', -apple-system, sans-serif"
SERIF = "Georgia, 'Times New Roman', serif"
SERIF_ZH = "'Songti SC', 'Noto Serif CJK SC', STSong, Georgia, serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

LIGHT = {
    "stage": "#F6F7F5", "sheet": "#FFFFFF", "rule": "#D5D7D2", "ink": "#14171A", "muted": "#474C55",
    "dim": "#5E646E", "red": "#B42318", "red_wash": "#FEF3F2", "pen": "#F04438", "blue": "#1B52B0",
    "blue_wash": "#EFF4FF", "tile_ring": None,
}
DARK = {
    "stage": "#0E1012", "sheet": "#15181C", "rule": "#2A2F37", "ink": "#ECEEF0", "muted": "#A6ACB5",
    "dim": "#8C939E", "red": "#FF7A6B", "red_wash": "#381917", "pen": "#F04438", "blue": "#85B4FF",
    "blue_wash": "#162640", "tile_ring": "#3E4551",
}

COPY = {
    "en": {
        "tagline": "Cutting AI slop is real productivity.",
        "sub": "Flags chat leftovers, stock phrases, and template UI offline.",
        "scope": "Docs · Web UI · PDF · DOCX · PPTX  ·  Offline CLI · MCP · Agent Plugins",
        "url": "dislop.com",
        "defect": "Defect",
        "suggestion": "Suggestion",
    },
    "zh": {
        "tagline": "去 AI 味才是真正的生产力！",
        "sub": "离线标出文档、网页和 PPT 里的 AI 残留与套话。",
        "scope": "文档 · 网页 · PDF · Word · PPT  ·  本地 CLI · MCP · Agent 插件",
        "url": "dislop.com/zh",
        "defect": "处硬伤",
        "suggestion": "条建议",
    },
}

PIN = 'lengthAdjust="spacingAndGlyphs" data-dislop-ignore="true"'


def load_specimen(lang: str) -> dict:
    cap = json.loads(CAPTURES.read_text(encoding="utf-8"))
    rec = cap["scenes"]["brand-specimen"][lang]
    draft = next(s for s in rec["steps"] if s["id"] == "draft")
    text = rec["inputs"][0]["content"].rstrip("\n").split("\n")
    defect = next(i for i in draft["items"] if i["kind"] == "defect")
    sugg = next(i for i in draft["items"] if i["kind"] == "suggestion")
    assert defect["quote"] == text[0], "specimen line 1 must be the Defect quote"
    # the Suggestion's safe fix removes a prefix; mark exactly that prefix
    q, r = sugg["quote"], sugg["replacement"]
    n = 0
    while n < min(len(q), len(r)) and q[-1 - n].lower() == r[-1 - n].lower():
        n += 1
    opener = q[: len(q) - n]
    if n < len(r):
        opener = opener[: len(opener) - (len(r) - n)]
    rest = q[len(opener):]
    assert opener.strip() and rest.strip() and rest == rest.lstrip(), (opener, rest)
    return {
        "line1": text[0],
        "quote": q,
        "opener": opener.rstrip(),
        "rest": rest,
        "defect_id": defect["ruleId"],
        "sugg_id": sugg["ruleId"],
        "counts": draft["counts"],
        "exit": draft["exitCode"],
    }


def status_line(lang: str, sp: dict) -> str:
    d, s = sp["counts"]["defects"], sp["counts"]["suggestions"]
    if lang == "zh":
        return f"dislop check  ·  {d} 处硬伤  ·  {s} 条建议"
    return f"dislop check  ·  {d} Defect{'s' if d != 1 else ''}  ·  {s} Suggestion{'s' if s != 1 else ''}"


def logo(x: float, y: float, scale: float, word_size: int, ink: str, ring: str | None) -> str:
    ring_el = f'<rect x="0.5" y="0.5" width="63" height="63" rx="11.5" stroke="{ring}" stroke-width="1"/>' if ring else ""
    return (
        f'<g transform="translate({x}, {y})"><g transform="scale({scale})">'
        '<rect width="64" height="64" rx="12" fill="#14171A"/>'
        f"{ring_el}"
        '<line x1="10" y1="38" x2="54" y2="38" stroke="#F4F5F3" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.26"/>'
        '<path d="M10 38H34C44.5 38 52 30.8 52 21.5C52 14.5 47.2 10 41.2 10C34.8 10 30.5 15 30.5 22.2C30.5 33.8 39.5 45.5 53 51" '
        'stroke="#F04438" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>'
        f'<text x="{round(76 * scale / 0.875)}" y="{round(43 * scale / 0.875)}" fill="{ink}" font-family="{SANS}" '
        f'font-size="{word_size}" font-weight="700" letter-spacing="-1.2">dislop</text></g>'
    )


def dele_path(x0: float, x1: float, y: float, k: float) -> str:
    """Strike from x0 to x1 at height y, ending in the proofreader's dele loop (scale k)."""
    a = x1
    return (
        f"M{x0:.1f} {y:.1f}H{a - 15 * k:.1f}"
        f"C{a - 7 * k:.1f} {y:.1f} {a:.1f} {y - 6 * k:.1f} {a:.1f} {y - 13 * k:.1f}"
        f"C{a:.1f} {y - 18 * k:.1f} {a - 4 * k:.1f} {y - 21 * k:.1f} {a - 9 * k:.1f} {y - 21 * k:.1f}"
        f"C{a - 14 * k:.1f} {y - 21 * k:.1f} {a - 17 * k:.1f} {y - 17 * k:.1f} {a - 17 * k:.1f} {y - 12 * k:.1f}"
        f"C{a - 17 * k:.1f} {y - 3 * k:.1f} {a - 10 * k:.1f} {y + 5 * k:.1f} {a + 1 * k:.1f} {y + 9 * k:.1f}"
    )


class Measurer:
    """Measures text extents by rendering SVG <text> in Chromium."""

    def __init__(self, page):
        self.page = page

    def widths(self, items: list[tuple[str, str, int, str]]) -> list[float]:
        # items: (text, font-family, size, weight); whitespace preserved as it will be rendered
        svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="200">']
        for i, (txt, fam, size, weight) in enumerate(items):
            svg.append(
                f'<text id="m{i}" x="0" y="100" xml:space="preserve" style="white-space:pre" '
                f'font-family="{escape(fam, {chr(34): "&quot;"})}" font-size="{size}" font-weight="{weight}">{escape(txt)}</text>'
            )
        svg.append("</svg>")
        self.page.set_content(f"<html><body style='margin:0'>{''.join(svg)}</body></html>")
        self.page.evaluate("document.fonts.ready")
        return self.page.evaluate(
            f"[...Array({len(items)}).keys()].map(i => document.getElementById('m'+i).getComputedTextLength())"
        )


def specimen(sp: dict, serif: str, size: int, line1_weight: str, m: Measurer) -> dict:
    """Measured geometry for the two specimen lines (all widths in user units at `size`)."""
    w1, wo, wr, wq = m.widths([
        (sp["line1"], serif, size, line1_weight),
        (sp["opener"], serif, size, "400"),
        (sp["rest"], serif, size, "400"),
        (sp["quote"], serif, size, "400"),
    ])
    # remainder starts where it sits in the unbroken sentence (keeps the real space and kerning)
    return {"w1": w1, "wo": wo, "wr": wr, "rest_dx": wq - wr}


def specimen_svg(sp: dict, g: dict, x: float, y1: float, y2: float, serif: str, size: int, t: dict,
                 line1_weight: str = "400") -> list[str]:
    w1, wo, wr, dx = g["w1"], g["wo"], g["wr"], g["rest_dx"]
    assert dx >= wo - 0.5, f"remainder overlaps the opener ({dx:.1f} < {wo:.1f})"
    if sp["quote"][len(sp["opener"])].isspace():  # EN "that p95": the word space must survive every renderer
        assert dx > wo + 1, f"no gap between opener and remainder ({dx:.1f} <= {wo:.1f})"
    fw = f' font-weight="{line1_weight}"' if line1_weight != "400" else ""
    return [
        f'<text x="{x}" y="{y1}" fill="{t["dim"]}" font-family="{serif}" font-size="{size}"{fw} '
        f'textLength="{w1:.1f}" {PIN} data-specimen="line1">{escape(sp["line1"])}</text>',
        f'<text x="{x}" y="{y2}" fill="{t["ink"]}" font-family="{serif}" font-size="{size}" '
        f'textLength="{wo:.1f}" {PIN} data-specimen="opener">{escape(sp["opener"])}</text>',
        f'<text x="{x + dx:.1f}" y="{y2}" fill="{t["ink"]}" font-family="{serif}" font-size="{size}" '
        f'textLength="{wr:.1f}" {PIN} data-specimen="rest">{escape(sp["rest"])}</text>',
    ]


def banner_svg(lang: str, theme: dict, sp: dict, m: Measurer) -> str:
    c = COPY[lang]
    serif = SERIF_ZH if lang == "zh" else SERIF
    sans_tag = SANS_ZH if lang == "zh" else SANS
    size = 20
    g = specimen(sp, serif, size, "400", m)
    (w_scope,) = m.widths([(c["scope"], sans_tag, 14, "400")])
    x = 640
    title = f"dislop — {c['tagline']}"
    y1, y2 = 140, 206
    w1, wo = g["w1"], g["wo"]
    spec = specimen_svg(sp, g, x, y1, y2, serif, size, theme)
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" width="1200" height="300" fill="none" role="img" aria-label="{escape(title)}">',
        f"  <title>{escape(title)}</title>",
        f'  <rect width="1200" height="300" fill="{theme["stage"]}"/>',
        f'  <rect x="600" y="32" width="552" height="236" fill="{theme["sheet"]}"/>',
        f'  <rect x="48" y="32" width="1104" height="236" stroke="{theme["rule"]}" stroke-width="1"/>',
        f'  <line x1="600" y1="32" x2="600" y2="268" stroke="{theme["rule"]}" stroke-width="1"/>',
        "  " + logo(88, 76, 0.875, 46, theme["ink"], theme["tile_ring"]),
        f'  <text x="88" y="184" fill="{theme["ink"]}" font-family="{sans_tag}" font-size="{26 if lang == "zh" else 25}" '
        f'font-weight="{700 if lang == "zh" else 600}">{escape(c["tagline"])}</text>',
        f'  <text x="88" y="218" fill="{theme["muted"]}" font-family="{sans_tag}" font-size="14" xml:space="preserve" '
        f'style="white-space:pre">{escape(c["scope"])}</text>',
        f'  <text x="{x}" y="84" fill="{theme["muted"]}" font-family="{MONO if lang == "en" else SANS_ZH}" font-size="15" '
        f'xml:space="preserve" style="white-space:pre">{escape(status_line(lang, sp))}</text>',
        # line 1: Defect (chat wrapper) with wash + dele loop
        f'  <rect x="{x - 3}" y="{y1 - 21}" width="{w1 + 6:.1f}" height="29" fill="{theme["red_wash"]}"/>',
        "  " + spec[0],
        f'  <path data-dele="true" d="{dele_path(x - 1, x + w1 + 14, y1 - 7, 0.85)}" stroke="{theme["pen"]}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
        f'  <text x="{x}" y="{y1 + 24}" fill="{theme["red"]}" font-family="{MONO}" font-size="12">{escape(sp["defect_id"])}</text>',
        # line 2: Suggestion opener with wash + dashed underline, remainder positioned explicitly
        f'  <rect x="{x - 3}" y="{y2 - 21}" width="{wo + 6:.1f}" height="29" fill="{theme["blue_wash"]}"/>',
        "  " + spec[1],
        "  " + spec[2],
        f'  <line x1="{x}" y1="{y2 + 6}" x2="{x + wo:.1f}" y2="{y2 + 6}" stroke="{theme["blue"]}" stroke-width="2" stroke-dasharray="6 4"/>',
        f'  <text x="{x}" y="{y2 + 26}" fill="{theme["blue"]}" font-family="{MONO}" font-size="12">{escape(sp["sugg_id"])}</text>',
        "</svg>",
        "",
    ]
    assert x + g["rest_dx"] + g["wr"] < 1140, f"banner line 2 overflows ({lang})"
    assert 88 + w_scope < 600 - 24, f"banner scope line overflows the left panel ({lang}: {w_scope:.0f}px)"
    return "\n".join(out)


def og_svg(lang: str, sp: dict, m: Measurer) -> str:
    c = COPY[lang]
    t = LIGHT
    serif = SERIF_ZH if lang == "zh" else SERIF
    sans_tag = SANS_ZH if lang == "zh" else SANS
    size = 36
    g = specimen(sp, serif, size, "700", m)
    w1, wo = g["w1"], g["wo"]
    x = 120
    y1, y2 = 268, 356
    title = f"dislop — {c['tagline']}"
    spec = specimen_svg(sp, g, x, y1, y2, serif, size, t, line1_weight="700")
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" fill="none" role="img" aria-label="{escape(title)}">',
        f"  <title>{escape(title)}</title>",
        '  <rect width="1200" height="630" fill="#14171A"/>',
        '  <rect x="60" y="52" width="1080" height="526" fill="#FFFFFF"/>',
        "  " + logo(120, 96, 0.90625, 44, t["ink"], None),
        f'  <text x="1080" y="138" text-anchor="end" fill="{t["muted"]}" font-family="{MONO}" font-size="24" font-weight="600">{escape(c["url"])}</text>',
        f'  <text x="{x}" y="206" fill="{t["muted"]}" font-family="{MONO if lang == "en" else SANS_ZH}" font-size="20" '
        f'xml:space="preserve" style="white-space:pre">{escape(status_line(lang, sp))}</text>',
        f'  <rect x="{x - 4}" y="{y1 - 36}" width="{w1 + 8:.1f}" height="48" fill="{t["red_wash"]}"/>',
        "  " + spec[0],
        f'  <path data-dele="true" d="{dele_path(x - 2, x + w1 + 24, y1 - 12, 1.45)}" stroke="{t["pen"]}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>',
        f'  <text x="{x}" y="{y1 + 30}" fill="{t["red"]}" font-family="{MONO}" font-size="16">{escape(sp["defect_id"])}</text>',
        f'  <rect x="{x - 4}" y="{y2 - 36}" width="{wo + 8:.1f}" height="48" fill="{t["blue_wash"]}"/>',
        "  " + spec[1],
        "  " + spec[2],
        f'  <line x1="{x}" y1="{y2 + 9}" x2="{x + wo:.1f}" y2="{y2 + 9}" stroke="{t["blue"]}" stroke-width="3" stroke-dasharray="9 6"/>',
        f'  <text x="{x}" y="{y2 + 34}" fill="{t["blue"]}" font-family="{MONO}" font-size="16">{escape(sp["sugg_id"])}</text>',
        f'  <text x="{x}" y="484" fill="{t["ink"]}" font-family="{sans_tag}" font-size="{48 if lang == "zh" else 46}" font-weight="700" '
        f'letter-spacing="{0 if lang == "zh" else -1}">{escape(c["tagline"])}</text>',
        f'  <text x="{x}" y="532" fill="{t["muted"]}" font-family="{sans_tag}" font-size="22" font-weight="500">{escape(c["sub"])}</text>',
        "</svg>",
        "",
    ]
    assert x + g["rest_dx"] + g["wr"] < 1110 and x + w1 + 50 < 1110, f"og line overflows ({lang})"
    return "\n".join(out)


def social_svg(sp: dict, m: Measurer) -> str:
    """1280x640 GitHub social preview (EN). Content stays inside a 96 px margin (>= 64 px safe area)."""
    c = COPY["en"]
    t = LIGHT
    size = 42
    g = specimen(sp, SERIF, size, "400", m)
    tag_size, scope_size = 50, 25
    w_tag, w_scope = m.widths([(c["tagline"], SANS, tag_size, "700"), (c["scope"], SANS, scope_size, "500")])
    w1, wo = g["w1"], g["wo"]
    x, right = 96, 1184
    y1, y2 = 318, 398
    d, s = sp["counts"]["defects"], sp["counts"]["suggestions"]
    spec = specimen_svg(sp, g, x, y1, y2, SERIF, size, t)
    title = f"dislop — {c['tagline']}"
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640" fill="none" role="img" aria-label="{escape(title)}">',
        f"  <title>{escape(title)}</title>",
        '  <rect width="1280" height="640" fill="#14171A"/>',
        '  <rect x="32" y="32" width="1216" height="576" rx="4" fill="#FFFFFF"/>',
        "  " + logo(x, 84, 1.0, 54, t["ink"], None),
        f'  <text x="{right}" y="130" text-anchor="end" fill="{t["muted"]}" font-family="{MONO}" font-size="28" font-weight="600">{escape(c["url"])}</text>',
        f'  <text x="{x}" y="236" font-family="{MONO}" font-size="26" xml:space="preserve" style="white-space:pre">'
        f'<tspan fill="{t["muted"]}">dislop check  ·  </tspan><tspan fill="{t["red"]}" font-weight="700">{d} Defect{"s" if d != 1 else ""}</tspan>'
        f'<tspan fill="{t["muted"]}">  ·  </tspan><tspan fill="{t["blue"]}" font-weight="700">{s} Suggestion{"s" if s != 1 else ""}</tspan></text>',
        f'  <rect x="{x - 5}" y="{y1 - 40}" width="{w1 + 10:.1f}" height="54" fill="{t["red_wash"]}"/>',
        "  " + spec[0],
        f'  <path data-dele="true" d="{dele_path(x - 2, x + w1 + 26, y1 - 14, 1.6)}" stroke="{t["pen"]}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>',
        f'  <rect x="{x - 5}" y="{y2 - 40}" width="{wo + 10:.1f}" height="54" fill="{t["blue_wash"]}"/>',
        "  " + spec[1],
        "  " + spec[2],
        f'  <line x1="{x}" y1="{y2 + 10}" x2="{x + wo:.1f}" y2="{y2 + 10}" stroke="{t["blue"]}" stroke-width="3.4" stroke-dasharray="10 7"/>',
        f'  <text x="{x}" y="506" fill="{t["ink"]}" font-family="{SANS}" font-size="{tag_size}" font-weight="700" letter-spacing="-1">{escape(c["tagline"])}</text>',
        f'  <text x="{x}" y="556" fill="{t["muted"]}" font-family="{SANS}" font-size="{scope_size}" font-weight="500" '
        f'xml:space="preserve" style="white-space:pre">{escape(c["scope"])}</text>',
        "</svg>",
        "",
    ]
    for label, end in (("specimen", x + g["rest_dx"] + g["wr"]), ("dele loop", x + w1 + 30), ("tagline", x + w_tag),
                       ("scope", x + w_scope)):
        assert end <= right, f"social preview {label} overflows the safe area ({end:.0f} > {right})"
    return "\n".join(out)


def svg_to_png(page, svg_path: Path, png_path: Path, w: int, h: int) -> None:
    from PIL import Image

    page.set_viewport_size({"width": w, "height": h})
    page.set_content(f"<html><body style='margin:0;background:#14171A'>{svg_path.read_text(encoding='utf-8')}</body></html>")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(100)
    with tempfile.TemporaryDirectory() as td:
        raw = Path(td) / "raw.png"
        page.screenshot(path=str(raw), clip={"x": 0, "y": 0, "width": w, "height": h})
        im = Image.open(raw).convert("RGB")
        im.quantize(colors=160, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(png_path, optimize=True)


def render_social_preview(browser, svg: str, out: Path) -> None:
    """Render at device_scale_factor=2, Lanczos-downsample to 1280x640, save 24-bit RGB (no palette)."""
    from PIL import Image

    pg = browser.new_page(viewport={"width": 1280, "height": 640}, device_scale_factor=2)
    pg.set_content(f"<html><body style='margin:0;background:#14171A'>{svg}</body></html>")
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(100)
    with tempfile.TemporaryDirectory() as td:
        raw = Path(td) / "raw.png"
        pg.screenshot(path=str(raw), clip={"x": 0, "y": 0, "width": 1280, "height": 640})
        im = Image.open(raw).convert("RGB")
        assert im.size == (2560, 1280), im.size
        im.resize((1280, 640), Image.Resampling.LANCZOS).save(out, format="PNG", optimize=True)
    pg.close()
    assert out.stat().st_size <= SOCIAL_PREVIEW_MAX, f"{out.name}: {out.stat().st_size // 1024} KB > 300 KB"


def main() -> int:
    from playwright.sync_api import sync_playwright

    written = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(device_scale_factor=1)
        m = Measurer(page)
        for lang in ("en", "zh"):
            sp = load_specimen(lang)
            assert sp["counts"]["defects"] == 1 and sp["counts"]["suggestions"] == 1 and sp["exit"] == 1, sp
            suffix = "" if lang == "en" else "zh-"
            for theme_name, theme in (("light", LIGHT), ("dark", DARK)):
                p = ASSETS / f"banner-{suffix}{theme_name}.svg"
                p.write_text(banner_svg(lang, theme, sp, m), encoding="utf-8")
                written.append(p)
            og = ASSETS / ("og-card.svg" if lang == "en" else "og-card-zh.svg")
            og.write_text(og_svg(lang, sp, m), encoding="utf-8")
            png = og.with_suffix(".png")
            svg_to_png(page, og, png, 1200, 630)
            written += [og, png]
        render_social_preview(browser, social_svg(load_specimen("en"), m), SOCIAL_PREVIEW)
        browser.close()
    SITE_ASSETS.mkdir(parents=True, exist_ok=True)
    for p in written:
        shutil.copyfile(p, SITE_ASSETS / p.name)
    for p in written:
        print(f"  [ok] {p.relative_to(ROOT)} ({p.stat().st_size} B) -> site/assets/{p.name}")
    print(f"  [ok] {SOCIAL_PREVIEW.relative_to(ROOT)} ({SOCIAL_PREVIEW.stat().st_size} B, 1280x640 RGB, assets/ only)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
