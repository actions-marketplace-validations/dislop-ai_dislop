---
name: deslop-docs
description: Audit Markdown docs, READMEs, RFCs, and release notes for delivery Defects and editorial anti-slop Suggestions using dislop.
---

# deslop-docs

Use when drafting, cleaning, or checking Markdown documentation, technical RFCs, postmortems, READMEs, release notes, or briefs.

## Workflow

1. When drafting, lead with a concrete subject, verifiable numbers, and one claim per sentence rather than relying on negative word blocklists.
2. Run a compact read-only check before rewriting (add `--genre tech-doc`, `--genre essay`, or `--genre wechat-im` for Chinese IM copy when relevant):
   ```bash
   npx --yes dislop check <path> --genre tech-doc --format agent
   ```
3. Fix objective `DEFECT` items first (stray chatbot wrappers, leaked `[oaicite:N]` citations, unfilled `[TODO]` placeholders, broken relative links).
4. Apply `SUGGESTION` items with restraint: delete zero-information throat-clearing or macro filler, and unwrap unprompted `"Not X, but Y"` framing without inventing facts.
5. Verify your revision kept every number, unit, URL, inline code span, and proper noun intact (or automate post-edit checks with `dislop hook` via `dislop init --hooks claude|codex|cursor`):
   ```bash
   npx --yes dislop verify --git HEAD <path>
   ```
