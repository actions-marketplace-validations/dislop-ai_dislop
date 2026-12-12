---
content-type: reference-data
lang: en
updated: 2026-12-12
version: 1.3.8
---

# Fixing AI Slop in Web UI: Beyond Purple Gradients, Pill Soup, and Dead Buttons

> Click the report link first. If it leads to the top of the page, fix the address. Keep a gradient or a status badge if the text stays legible and the badge helps readers find a status.

The example below promises a report. Its link points to `#`, so a click takes the reader back to the top of the page. Removing the gradient would leave that problem untouched.

The example assumes `report.html` sits beside the page. Open the link after editing. If the report is missing, remove the link until the file is available.

## 1. Seven UI patterns to check

| Rule ID | What appears in code | Why it hurts users | Clean fix |
|---|---|---|---|
| `ui-dead-control` | `<a href="#">Download</a>` or unexplained `<button disabled>` | Hard functional bug; users click controls that go nowhere | Wire real destinations or remove unbuilt actions |
| `ui-ai-gradient` | `from-indigo-500 via-purple-500 to-pink-500` clipped text | Text can lose contrast against part of the background | Use crisp solid ink and reserve a single brand accent |
| `ui-pill-soup` | 7+ `rounded-full` pill tags stacked on one card | Drowns out the one status badge users actually need | Format routine metadata as plain `·`-separated text |
| `ui-box-in-box` | Three nested `border rounded-xl p-4` wrappers | Eats mobile viewport width with repetitive padding | Use alignment, whitespace, or single `1px` dividers |
| `ui-prompt-echo-badge` | Eyebrow stickers saying `"AI-Powered · Zero Hallucination"` | Echoes marketing prompt slogans instead of product function | Name the concrete behavior (`"Runs offline locally"`) |
| `ui-glow-blob-chrome` | `blur-3xl` neon background orbs and `animate-ping` dots | Visual noise with zero information value | Remove decorative orbs; separate layers with surface tone |
| `ui-template-card-grid` | `01`/`02`/`03` eyebrow numbers, fake window dots, `🚀✨🛡️` icons | Makes every feature section look identical | Lead with direct headings and real product screenshots |

## 2. Before and after markup

```text
bad:
<div class="border rounded-xl p-6 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500">
  <span class="rounded-full px-3 py-1">AI-Powered · Zero Hallucination</span>
  <h3>🚀 Blazing Fast Audits · Local check report</h3>
  <a href="#">Open report</a>
</div>

good:
<section class="surface-sheet">
  <h3>Local check report</h3>
  <a href="./report.html">Open report</a>
</section>
```

For inline `<svg>` diagrams, check two additional failure modes: large canvases missing an explicit `viewBox` (which clip on mobile) and overlapping `<text>` coordinates.

![Web UI audit flagging purple-pink gradients, pill soup, prompt-echo badges, and dead href='#' buttons before switching to a 1px paper sheet](/assets/demos/ui-slop-en-v3-poster.png)

## 3. Keep pages grounded without heavy frameworks

1. **Adopt print-inspired constraints**: Study modular grids and type pairings from `Norm (Zurich)`, `Fonts In Use`, and `Stiftung Buchkunst`. Pair one readable UI sans-serif with a monospace font for code, rule IDs, and numbers, and enforce WCAG 2.2 AA contrast (`>= 4.5:1` for text, `>= 3.0:1` for control borders).
2. **Keep runtime dependencies minimal**: Avoid third-party font CDNs or tracking scripts when static HTML/CSS solves the job faster.
3. **Gate HTML, CSS, JSX, and SVG in CI**:

```bash
npx --yes dislop check site/ --no-llm --fail-on warning
```

You can also drop any `.html`, `.css`, `.jsx`, `.svg`, or `.png` file directly into the browser workbench on the homepage to inspect UI slop locally without uploading files.

## FAQ

### Why do coding agents keep generating purple-indigo gradients and glow blobs?

Under generic prompts like 'modern SaaS landing page', models default to the highest-probability Tailwind patterns in their training mix: indigo-to-pink gradients, blur-3xl orbs, and three-column icon cards.

### Can static code analysis actually catch AI UI slop without opening a browser?

Yes for structural and markup defects. Deterministic probes reliably catch dead href='#' anchors, unexplained disabled buttons, purple-pink gradient stops, 7+ rounded-full pills per view, 3-level nested borders, and SVGs missing viewBox or overlapping text coordinates.

### What references help teams move beyond SaaS templates?

Browse independent print, foundry, and editorial archives such as Norm (Zurich), Fonts In Use, and Stiftung Buchkunst. Rely on grid proportions, 1px hairline rules, and real product specimens instead of glowing card chrome.

## References

- [anthropics/skills — frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design): 198,134 repo stars (2026-11-21 snapshot); warns coding agents against generic SaaS palettes, purple gradients, and default AI card grids.
- [pbakaus/impeccable: Design rules & /audit workflow for AI-built UI](https://github.com/pbakaus/impeccable): 114,155 stars (2026-11-21 snapshot); packages frontend anti-slop design rules, 7 domain references, and commands like /audit and /polish.
- [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill): 152,711 stars (2026-11-21 snapshot); supplies pre-built palette, font, and layout constraints for AI coding tools.
- [Norm (Zurich) — Modular Graphic Systems](https://www.norm.to): Independent Swiss studio demonstrating modular grids, restrained micro-typography, and zero-ornament structure.
- [Fonts In Use](https://fontsinuse.com): Indexed archive of real-world type pairings across print, signage, and web interfaces instead of generic SaaS defaults.
- [Stiftung Buchkunst — Best Book Design from all over the World](https://www.stiftung-buchkunst.de): Book proportion, margin choreography, and reading pacing benchmarks directly transferable to PDF reports and presentation decks.
