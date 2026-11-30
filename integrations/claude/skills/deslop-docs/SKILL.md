---
name: deslop-docs
description: Audit Markdown docs, READMEs, RFCs, and release notes for delivery Defects and editorial anti-slop Suggestions using dislop.
---

# deslop-docs

Use when drafting, cleaning, or checking Markdown documentation, technical RFCs, postmortems, READMEs, release notes, or briefs.

## Workflow

1. Run `dislop_check` (and `dislop_review` when deeper genre diagnostics are needed) on the draft before rewriting, or run an installed local `dislop check <path> --format agent`.
2. Fix objective `DEFECT` items first (stray chatbot wrappers, leaked `[oaicite:N]` citations, unfilled `[TODO]` placeholders, broken relative links).
3. Apply `SUGGESTION` items with restraint: delete zero-information throat-clearing or macro filler, and unwrap unprompted `"Not X, but Y"` framing without inventing facts.
4. Call `dislop_verify` (or an installed local `dislop verify --git HEAD <path>`) to confirm your revision kept every number, unit, URL, inline code span, and proper noun intact.
