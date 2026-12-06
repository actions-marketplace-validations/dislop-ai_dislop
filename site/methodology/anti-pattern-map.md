---
content-type: reference-data
version: 1.3.5
---

# Cross-Modality Anti-Pattern Map

`dislop` (`v1.3.5`) runs `17` stage-gated modular Packs in a 3-level hierarchy (`packs/<scope-or-lang>/<core|modality|genre>/<name>` — `5 core`, `6 modality`, `6 genre`), separating deterministic `Defect` guards (`scripts/*.mjs`, CI blocking) from high-restraint editorial `Suggestion` probes and prompts (`prompts/*.md`, never fail CI).

| Category | What It Covers | Shipped `v1.3.5` Offline Coverage |
|---|---|---|
| **Core Artifact QA (`common/core/artifact-qa`, `en/core/artifact-qa`, `zh/core/artifact-qa`)** | Objective delivery defects (`Defect: error | warning`) | Unfilled placeholders, stray chatbot wrappers & AI search citation tokens, local user home paths, unrendered Markdown syntax in `.docx`/`.pptx`/`.html`, dead `href="#"` controls, and shrunk OOXML `normAutofit` fonts |
| **Core Prose (`en/core/prose`, `zh/core/prose`)** | Zero-information filler & syntactic AI shells (`Suggestion`) | Throat-clearing preambles, stock cliché lexicons, `"Not X, but Y"` contrast pivots, balanced three-clause semicolon pitches, rhetorical Q&A hooks, macro-trend openers, moralizing endings, and custom `.dislop/rules.json` term guards |
| **Modality: Web UI & Diagrams (`common/modality/web-ui`, `en/modality/web-ui`, `zh/modality/web-ui`)** | Stock AI template chrome (`Suggestion`) | Purple-pink neon gradients, ambient `blur-3xl` glow orbs, pill-badge walls, 3-level nested boxes, prompt-echo badges, zero-browser fake form/placeholder media/eyebrow guards, missing `<svg viewBox>`, and unstripped image workflow metadata |
| **Modality: Slide Decks & PDF (`common/modality/slide-deck`, `en/modality/slide-deck`, `zh/modality/slide-deck`)** | Executive decks, DOCX/PPTX & PDF layouts (`Defect` & `Suggestion`) | Slide word walls (`> 120` EN words / `> 280` ZH chars), `> 6` bullets per slide, speaker notes & rotated/grouped shape checks, monotonous 4+ identical slide skeletons, Chrome/Playwright PDF glyph de-spacing, portrait-vs-landscape PDF routing, and PDF export hygiene (mojibake, Type3 fonts, metadata leaks, orphan trailing pages) |
| **Opt-in Genre Packs (`en/genre/tech-doc`, `en/genre/essay`, `en/genre/social-post`, `zh/genre/tech-doc`, `zh/genre/essay`, `zh/genre/wechat-im`)** | Domain & register precision (`Suggestion`, via `--genre`) | Unanchored multipliers, absolute reliability promises, shallow postmortem root causes, essay em-dash/moralizing-ending shells, and Chinese IM/WorkChat customer-service fluff |

## Coverage Honesty Principle

Uninspectable artifacts (corrupted archives, non-UTF-8 files) are reported explicitly as skipped (`Exit 2` on single-file runs). `dislop` never reports an uninspected artifact as clean.
