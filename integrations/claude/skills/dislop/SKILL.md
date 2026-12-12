---
name: dislop
version: 1.3.8
description: "Use when drafting or revising text or deliverables a person will read: README, docs, PR descriptions, release notes, RFCs, postmortems, CLI help/errors, emails, essays, web pages and UI copy (HTML/CSS/JSX/SVG), or Word and PowerPoint files. Removes AI-sounding phrasing, chatbot leftovers, placeholders, and template layouts without changing facts."
---

# dislop

Pick the single reference card matching the **language of the text you are writing or editing** (English -> `.md`, Chinese -> `.zh-CN.md`). Read it before drafting or revising.

## 1. Reference Cards

| Deliverable | English | Chinese |
|---|---|---|
| Docs, README, PR, RFC, postmortem, release notes, CLI help & error copy, email | `./references/work-docs.md` | `./references/work-docs.zh-CN.md` |
| Essays, columns, narrative non-fiction | `./references/essay.md` | `./references/essay.zh-CN.md` |
| Word (`.docx`), PowerPoint (`.pptx`), PDF & graphic layouts | `./references/office.md` | `./references/office.zh-CN.md` |
| Web pages, HTML/CSS/JSX & browser UI copy | `./references/web-ui.md` | `./references/web-ui.zh-CN.md` |

## 2. Drafting New Text

1. Open directly on a concrete subject, verifiable number, file, or action from the notes; keep one claim per sentence and let sentence length vary naturally.
2. Every clause must trace to the notes or workspace files. Never invent unstated causes, downstream effects, wider scope, or stronger modality (`projected` -> `cuts`).
3. Keep source qualifiers (`measured`, `projected`, `about`, `up to`) intact. Omit missing metadata fields without leaving `[TODO]` or `[insert ...]` placeholders; list open questions separately if needed.

## 3. Revising Existing Drafts

1. Leave clean, direct sentences, grounded domain terms, and the author's natural voice untouched. Do not rewrite ordinary sentences merely because they contain an abstract verb.
2. Fix objective `Defect`s (`error` / `warning`) first: stray chatbot greetings, unfilled bracket placeholders, broken links, and unrendered Markdown syntax in `.docx`/`.pptx`/`.html`.
3. Treat editorial `Suggestion`s (`strong` / `moderate` / `hint`) with restraint: delete zero-information macro preambles and moralizing closers, and unwrap unprompted `"Not X, but Y"` shells using only existing facts.
4. Preserve every number, unit, percentage, URL, inline code span, and proper noun intact. Never replace filler with second-order AI slogans (`"Not just X — it's Y"`).

## 4. Check & Verify

Run a check when a callable `dislop` tool is active in your session. For private, confidential, or NDA repositories—or whenever a repo's `.dislop.json` sets `"routing": "local"` or `"off"`—use the local `dislop` CLI (`--engine local`) or local stdio `dislop mcp` rather than hosted `dislop_*` remote tools (which upload text to `dislop.com`):
1. Call `dislop_check` first (0 credits, passing `genre: "tech-doc" | "essay" | "social-post" | "wechat-im"` when applicable), apply `dislop_review` on drafts that will reach people, revise in project context, and verify with `dislop_verify`.
2. If the local `dislop` CLI is already installed on the machine (see https://dislop.com for setup instructions), run `dislop check <path> --genre tech-doc|essay|social-post|wechat-im --format agent` before final delivery and finish with `dislop verify --git HEAD <path>`.
3. For UI, posters, graphics and documents, inspect the actual render at its intended size. Hide one suspected distraction and compare the same content. Preserve intentional motifs, data labels, controls and state cues. Revise the source, re-export, verify the text and check the actual result. A clean source scan cannot establish visual quality.
4. Otherwise, review your draft against Sections 2–3 and the loaded reference card.

Always return the finished document or copy itself—never reply with only a tool name, shell command, or file path.
