---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# dislop — Cutting AI slop is real productivity.

Paste a draft into the [workbench](https://dislop.com/#workbench) to find leftover chat replies and unfilled fields. The local check runs in the browser. For files on disk, run `npx --yes dislop check <path> --no-llm` with Node.js (`>= 20`).

The CLI includes `17` rule packs (`5 core`, `6 modality` and `6 genre`). Choose `tech-doc` or `essay` for documents, `en/genre/social-post` for English posts or `zh/genre/wechat-im` for Chinese chat messages. Use `dislop verify` to compare numbers and links after an edit. Check duties, deadlines and exceptions against the original wording.

- Product brief (EN/ZH): https://dislop.com/methodology/product-brief.md
- Runtime dependencies: 0 (pure-Markdown Skill and offline deterministic CLI run with zero uploads)
- Live browser workbench: https://dislop.com/#workbench (offline local checks + sign-in Cloud MCP mode, `CSP: connect-src 'self'`)
- Official Cloud MCP: https://dislop.com/mcp (0-credit `dislop_check`/`dislop_verify`/`dislop_rules` without login; sign in via https://dislop.com/#pricing for 30 free monthly credits)
- MCP Server Card: https://dislop.com/.well-known/mcp/server-card.json
- Agent Skills Index: https://dislop.com/.well-known/agent-skills/index.json
- Agent routing index: https://dislop.com/llms.txt
- Machine-readable catalog: https://dislop.com/catalog.json
- Awesome Anti-Slop (90 curated entries): https://dislop.com/awesome/

## File support

| Target | Formats / Scope | Status |
|---|---|---|
| Writing, Specs, RFCs & Copy | `.md`, `.mdx`, `.txt` (`common/core/artifact-qa`, `en/core/prose`, `zh/core/prose`, opt-in `genre`: `tech-doc`, `essay`, `en/genre/social-post`, `zh/genre/wechat-im`, custom `.dislop/rules.json`) | LIVE `v1.3.8` |
| Word, PowerPoint & Slides | `.docx`, `.pptx`, portrait & landscape `.pdf` (OOXML headers/footers/notes & lossless patching, Chrome/Playwright PDF glyph de-spacing, XObject PDF expansion, layout monotony & type scale) | LIVE `v1.3.8` |
| Web UI, SVG & Images | `.html`, `.css`, `.jsx`, `.tsx`, `.svg`, `.png`, `.jpg`, `.webp` (`data-dislop-ignore`, dead controls, zero-browser UI guards, workflow residue) | LIVE `v1.3.8` |
| Config & Fact Gate | Walk-up `.dislop.json` `overrides`, `dislop fix`, `dislop verify`, `dislop packs lint`, opt-in `Stop` hooks (off by default) | LIVE `v1.3.8` |
| Local & Semantic Routing | 3-Tier `local` (Ollama `dislop model pull`), `byok`, `cloud` (`dislop login`), plus `dislop voice` | LIVE `v1.3.8` |
| Git Diffs & PRs | `--changed`, `--since <ref>`, `action.yml`, & SARIF 2.1.0 | LIVE (diff check) · Roadmap (code AST) |

## How findings affect CI

- A `Defect` reports a concrete problem such as an unfilled field or a link to `href="#"`. The default exit code is `1` for an `error`. To include `warning` findings, use `--fail-on warning`.
- A `Suggestion` calls for editorial judgment. A run with only suggestions exits with code `0`. Repeated labels in a form can make it easier to use.

## Further reading

- [Methodology](./methodology/index.md): Deletion Test, anti-pattern map, positive divergence, and visual design system.
- [Cases](./cases/index.md): Drafts, overedited versions and revisions, plus a review of this homepage and 31 design references.
- [Tools](./tools/index.md): Browser workbench, canonical `SKILL.md`, Plugin manifests, CLI, `dislop/sdk`, local stdio MCP, Hooks, and Cloud MCP.
- [Awesome Anti-Slop](./awesome/index.md): 90 verified anti-slop tools, standards, benchmarks, and policies (`dislop.radar/2`).
