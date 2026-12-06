#!/usr/bin/env python3
"""
Read-only gate for the v3 media suite, README GIFs, banners, and OG cards.

Checks:
  - package.json, captures.json, and the live CLI all report 1.3.3; captures.json matches a fresh capture
  - 36 site/assets/demos/*-v3* files: dimensions, size budgets, final-frame hold >= 1.8 s,
    static bottom strip (no progress bar), exact paper colors (no dither grain)
  - every rule ID, terminal line, command, count label, and exit chip in each scene is grounded in captures.json
  - EN scenes contain zero CJK; ZH scene chrome is localized
  - assets/demos holds exactly the 7 README files, byte-identical to site copies; no v1 files remain;
    any retained v2 file is still referenced from site/
  - banners and OG cards: grounded specimen, no stale labels, ignore markers, site copies identical
  - `dislop check assets/ site/assets/ --no-llm --fail-on warning` reports 0 Defects and 0 Suggestions

Usage: python3 scripts/media/verify_demos_v3.py [--skip-recapture]
Exit 0 only when every check passes; any failure or warning exits 1.
"""

from __future__ import annotations

import html
import json
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image

MEDIA = Path(__file__).resolve().parent
ROOT = MEDIA.parents[1]
sys.path.insert(0, str(MEDIA))
import render_demos_v3 as R  # noqa: E402

DEMOS = ROOT / "site" / "assets" / "demos"
README_DEMOS = ROOT / "assets" / "demos"
README_FILES = {
    "cli-check-en-v3.gif", "cli-check-en-v3-poster.png", "fix-verify-en-v3.gif", "fix-verify-en-v3-poster.png",
    "cli-check-zh-v3.gif", "fix-verify-zh-v3.gif", "workbench-live-zh-v3.gif",
}
WEBP_MAX = 250 * 1024
POSTER_MAX = 80 * 1024
GIF_MAX = 400 * 1024
FINAL_HOLD_MS = 1800
PAPER = R.hex_rgb(R.PAPER)
SHEET = R.hex_rgb(R.SHEET)
RULE = R.hex_rgb(R.RULE)
STALE = ["hard bug", "1 warning", "条提醒", "v1.3.2", "en-cliche-lexicon"]
ZH_DENY = ["Defect", "Suggestion", "Facts kept", "Terminal", "Rendered", "Findings", "Rerun", "Workbench",
           "Strip wrapper", "Still sounds like AI", "changed since", "safe fixes applied"]

failures: list[str] = []
passes = 0


def check(cond: bool, msg: str) -> bool:
    global passes
    if cond:
        passes += 1
    else:
        failures.append(msg)
    return cond


def webp_durations(path: Path) -> list[int]:
    out = subprocess.run(["webpmux", "-info", str(path)], capture_output=True, text=True).stdout
    durs = []
    for line in out.splitlines():
        m = re.match(r"\s*\d+:\s+\d+\s+\d+\s+\S+\s+\d+\s+\d+\s+(\d+)\s", line)
        if m:
            durs.append(int(m.group(1)))
    return durs


def frames_of(path: Path):
    im = Image.open(path)
    n = getattr(im, "n_frames", 1)
    durs = webp_durations(path) if path.suffix == ".webp" else None
    if durs is not None and len(durs) != n:
        raise RuntimeError(f"{path.name}: webpmux lists {len(durs)} frames, Pillow {n}")
    for i in range(n):
        im.seek(i)
        yield (durs[i] if durs is not None else im.info.get("duration", 0)), im.convert("RGB")


# ---------------------------------------------------------------------------
def check_versions(skip_recapture: bool) -> R.Captures:
    pkg = json.loads((ROOT / "package.json").read_text())
    expected_ver = pkg["version"]
    check(bool(re.match(r"^\d+\.\d+\.\d+$", expected_ver)), f"invalid package.json version {expected_ver}")
    live = subprocess.run(["node", str(ROOT / "bin" / "dislop.mjs"), "--version"], capture_output=True, text=True).stdout.strip()
    check(live == expected_ver, f"bin/dislop.mjs --version -> {live!r} != {expected_ver!r}")
    cap = R.Captures()
    check(cap.data.get("dislopVersion") == expected_ver, f"captures.json dislopVersion != {expected_ver}")
    check(cap.data.get("packageVersion") == expected_ver, f"captures.json packageVersion != {expected_ver}")
    if not skip_recapture:
        r = subprocess.run(["node", str(MEDIA / "capture_v3_fixtures.mjs"), "--check"], capture_output=True, text=True)
        check(r.returncode == 0, f"captures.json is stale vs live CLI: {r.stderr.strip() or r.stdout.strip()}")
    return cap


def scene_facts(cap: R.Captures, slug: str, lang: str) -> dict:
    rec = cap.scene(slug, lang)
    rule_ids, lines, commands, pairs, exits = set(), set(), set(), set(), set()
    for st in rec["steps"]:
        commands.add(st["command"])
        exits.add(st["exitCode"])
        for ln in st["stdoutLines"]:
            lines.add(ln)
            rule_ids.update(R.RULE_ID_RE.findall(ln))
        for it in st.get("items", []):
            rule_ids.add(it["ruleId"])
        if "counts" in st:
            pairs.add((st["counts"]["defects"], st["counts"]["suggestions"]))
            pairs.add((st["counts"]["defects"], None))
    return {"rule_ids": rule_ids, "lines": lines, "commands": commands, "pairs": pairs, "exits": exits}


def strip_tags(s: str, sep: str = "") -> str:
    return html.unescape(re.sub(r"<[^>]+>", sep, s))


def check_scene_grounding(cap: R.Captures, slug: str, lang: str) -> None:
    name = f"{slug}-{lang}-v3"
    html_text, duration, poster_t = R.build_scene_html(slug, lang, cap)
    facts = scene_facts(cap, slug, lang)
    visible = R.visible_text_of(html_text)

    # rule IDs
    shown_ids = set(R.RULE_ID_RE.findall(visible))
    if slug != "fix-verify":  # fix-verify shows fix/verify output only, no per-rule rows
        check(bool(shown_ids), f"{name}: no rule IDs rendered")
    for rid in shown_ids:
        check(rid in facts["rule_ids"], f"{name}: rule ID {rid} not in captures.json")
    # terminal output lines (non-command .ln rows)
    body = re.sub(r"<script>.*?</script>", "", html_text, flags=re.S)
    for m in re.finditer(r'<div class="ln[^"]*"[^>]*>(.*?)</div>', body, flags=re.S):
        inner = m.group(1)
        if 'class="pr"' in inner:
            continue  # command row, checked via data-full
        text = strip_tags(inner).replace(" ", "")
        if not text.strip():
            continue
        check(text in facts["lines"], f"{name}: terminal line not captured: {text[:90]!r}")
    # commands
    for full in re.findall(r'data-full="([^"]*)"', body):
        check(html.unescape(full) in facts["commands"], f"{name}: command not captured: {html.unescape(full)!r}")
    # exit chips
    for code in re.findall(r"exit (\d+)</span>", body):
        check(int(code) in facts["exits"], f"{name}: exit chip {code} not captured")
    # count labels
    if lang == "en":
        pat = re.compile(r"(?<![\d.])(\d+) Defects?(?: · (\d+) Suggestions?)?")
    else:
        pat = re.compile(r"(?<![\d.])(\d+) 处硬伤(?: · (\d+) 条建议)?")
    for m in pat.finditer(strip_tags(body, " ")):
        pair = (int(m.group(1)), int(m.group(2)) if m.group(2) else None)
        check(pair in facts["pairs"], f"{name}: count label {m.group(0)!r} not in captures")
    # language purity
    if lang == "en":
        cjk = R.CJK_RE.findall(visible)
        check(not cjk, f"{name}: CJK characters in EN scene: {''.join(cjk[:12])}")
    else:
        check(bool(R.CJK_RE.search(visible)), f"{name}: ZH scene has no Chinese text")
        chrome = re.sub(r'<div class="ln[^"]*"[^>]*>.*?</div>', " ", body, flags=re.S)
        chrome = re.sub(r'<(?:li|div) class="(?:fi|note|cmdline|okbox)[^"]*".*?</(?:li|div)>', " ", chrome, flags=re.S)
        chrome = re.sub(r'srcdoc="[^"]*"', " ", chrome)
        chrome_text = strip_tags(chrome)
        for word in ZH_DENY:
            check(word not in chrome_text, f"{name}: English chrome label {word!r} in ZH scene")
    for s in STALE:
        check(s not in visible, f"{name}: stale string {s!r}")
    check(duration - poster_t >= 0 and poster_t > 0, f"{name}: poster time outside the scene")


def check_scene_files(slug: str, lang: str) -> None:
    w, h = R.SCENES[slug]
    name = f"{slug}-{lang}-v3"
    webp, gif, poster = DEMOS / f"{name}.webp", DEMOS / f"{name}.gif", DEMOS / f"{name}-poster.png"
    for p in (webp, gif, poster):
        if not check(p.exists(), f"missing {p.relative_to(ROOT)}"):
            return
    check(webp.stat().st_size <= WEBP_MAX, f"{webp.name}: {webp.stat().st_size // 1024} KB > 250 KB")
    check(gif.stat().st_size <= GIF_MAX, f"{gif.name}: {gif.stat().st_size // 1024} KB > 400 KB")
    check(poster.stat().st_size <= POSTER_MAX, f"{poster.name}: {poster.stat().st_size // 1024} KB > 80 KB")
    pim = Image.open(poster)
    check(pim.size == (w, h), f"{poster.name}: size {pim.size} != {(w, h)}")
    check(getattr(pim, "n_frames", 1) == 1, f"{poster.name}: poster must be static")

    for p in (webp, gif):
        im = Image.open(p)
        check(im.size == (w, h), f"{p.name}: size {im.size} != {(w, h)}")
        n = getattr(im, "n_frames", 1)
        check(n >= 10, f"{p.name}: only {n} frames")
        durations, strips, corner_bad, strip_bad = [], set(), 0, 0
        for dur, fr in frames_of(p):
            durations.append(dur)
            strip = fr.crop((0, h - 8, w, h))
            strips.add(strip.tobytes())
            colors = {c for _, c in strip.getcolors(maxcolors=4096) or []}
            if not colors <= {PAPER, SHEET, RULE}:
                strip_bad += 1
            corner = fr.crop((2, 2, 14, 14)).getcolors(maxcolors=64) or []
            if {c for _, c in corner} != {PAPER}:
                corner_bad += 1
        check(durations[-1] >= FINAL_HOLD_MS, f"{p.name}: final frame holds {durations[-1]} ms < {FINAL_HOLD_MS}")
        check(len(strips) == 1, f"{p.name}: bottom 8 px change across frames (progress bar?)")
        check(strip_bad == 0, f"{p.name}: {strip_bad} frames with off-palette paper in bottom strip (grain)")
        check(corner_bad == 0, f"{p.name}: {corner_bad} frames where the top-left paper is not exactly {R.PAPER}")
        total = sum(durations) / 1000
        check(8 <= total <= 24, f"{p.name}: duration {total:.1f}s out of range")


def check_demo_dirs() -> None:
    v3 = sorted(p.name for p in DEMOS.glob("*-v3*"))
    check(len(v3) == 36, f"site/assets/demos has {len(v3)} v3 files, expected 36")
    check(not list(DEMOS.glob("*-v1*")), "site/assets/demos still has v1 files")
    site_text = ""
    for p in (ROOT / "site").rglob("*"):
        if p.suffix in {".html", ".js", ".md", ".json", ".css", ".xml", ".txt"} and p.is_file() and "assets" not in p.parts:
            site_text += p.read_text(encoding="utf-8", errors="ignore")
    for p in sorted(DEMOS.glob("*-v2*")):
        check(f"demos/{p.name}" in site_text, f"{p.name} is no longer referenced from site/: delete it")
    names = {p.name for p in README_DEMOS.iterdir() if p.is_file() and not p.name.startswith(".")}
    check(names == README_FILES, f"assets/demos contents {sorted(names ^ README_FILES)} differ from the README set")
    for n in README_FILES & names:
        check((README_DEMOS / n).read_bytes() == (DEMOS / n).read_bytes(), f"assets/demos/{n} differs from site copy")


def check_brand(cap: R.Captures) -> None:
    for lang in ("en", "zh"):
        rec = cap.scene("brand-specimen", lang)
        draft = next(s for s in rec["steps"] if s["id"] == "draft")
        check(draft["counts"] == {"defects": 1, "defectErrors": 1, "defectWarnings": 0, "suggestions": 1} and draft["exitCode"] == 1,
              f"brand-specimen/{lang}: specimen no longer yields exactly 1 Defect + 1 Suggestion")
        ids = {i["ruleId"] for i in draft["items"]}
        line1 = rec["inputs"][0]["content"].split("\n")[0]
        status = "1 Defect  ·  1 Suggestion" if lang == "en" else "1 处硬伤  ·  1 条建议"
        files = (["banner-light.svg", "banner-dark.svg", "og-card.svg"] if lang == "en"
                 else ["banner-zh-light.svg", "banner-zh-dark.svg", "og-card-zh.svg"])
        for f in files:
            p = ROOT / "assets" / f
            if not check(p.exists(), f"missing assets/{f}"):
                continue
            s = p.read_text(encoding="utf-8")
            text = html.unescape(re.sub(r"<[^>]+>", " ", s))
            shown = set(R.RULE_ID_RE.findall(text))
            check(shown == ids, f"{f}: rule IDs {sorted(shown)} != captured {sorted(ids)}")
            check(status in text, f"{f}: status line {status!r} missing")
            check(html.escape(line1, quote=False) in s, f"{f}: specimen line not from captures")
            for st in STALE:
                check(st not in text, f"{f}: stale string {st!r}")
            for m in re.finditer(r"<text\b[^>]*>(.*?)</text>", s, flags=re.S):
                if html.escape(line1, quote=False) in m.group(1) or "tspan" in m.group(1):
                    check('data-dislop-ignore="true"' in m.group(0), f"{f}: specimen <text> lacks data-dislop-ignore")
            if lang == "en":
                check(not R.CJK_RE.search(text), f"{f}: CJK in EN asset")
            site = ROOT / "site" / "assets" / f
            check(site.exists() and site.read_bytes() == p.read_bytes(), f"site/assets/{f} missing or differs")
    for f in ("og-card.png", "og-card-zh.png"):
        p = ROOT / "assets" / f
        if check(p.exists(), f"missing assets/{f}"):
            check(Image.open(p).size == (1200, 630), f"{f}: not 1200x630")
            check(p.stat().st_size <= 200 * 1024, f"{f}: over 200 KB")
            site = ROOT / "site" / "assets" / f
            check(site.exists() and site.read_bytes() == p.read_bytes(), f"site/assets/{f} missing or differs")


def check_gate() -> None:
    r = subprocess.run(
        ["node", str(ROOT / "bin" / "dislop.mjs"), "check", "assets/", "site/assets/", "--no-llm", "--fail-on", "warning", "--json"],
        cwd=ROOT, capture_output=True, text=True, env={"PATH": __import__("os").environ["PATH"], "NO_COLOR": "1", "DISLOP_TEST_MODE": "1"},
    )
    check(r.returncode == 0, f"dislop check assets/ site/assets/ exit {r.returncode}")
    try:
        j = json.loads(r.stdout)
    except json.JSONDecodeError:
        check(False, "dislop check --json output not parseable")
        return
    reports = j if isinstance(j, list) else j.get("reports", [j])
    d = sum(x["summary"]["defects"]["error"] + x["summary"]["defects"]["warning"] for x in reports)
    s = sum(sum(x["summary"]["suggestions"].values()) for x in reports)
    check(d == 0 and s == 0, f"dislop check assets/ site/assets/: {d} Defects, {s} Suggestions")
    print(f"  gate: dislop check assets/ site/assets/ --no-llm --fail-on warning -> {len(reports)} files, {d} Defects, {s} Suggestions, exit {r.returncode}")


def main() -> int:
    skip = "--skip-recapture" in sys.argv
    cap = check_versions(skip)
    for slug in R.SCENES:
        for lang in ("en", "zh"):
            check_scene_grounding(cap, slug, lang)
            check_scene_files(slug, lang)
    check_demo_dirs()
    check_brand(cap)
    check_gate()
    if failures:
        print(f"FAIL: {len(failures)} problem(s), {passes} checks passed")
        for f in failures:
            print(f"  - {f}")
        return 1
    print(f"PASS: {passes} checks across 36 demo files, 7 README GIFs, 4 banners, 2 OG cards")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
