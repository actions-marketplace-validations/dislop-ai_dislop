---
name: deslop-verify
description: Verify revised drafts against original text or git HEAD to catch dropped numbers, units, URLs, code spans, proper nouns, and second-order AI slogans.
---

# deslop-verify

Use right after revising prose or running an external rewrite prompt on any important document.

## Workflow

1. Call `dislop_check` on the revised draft to catch leftover delivery `DEFECT`s or unprompted negation slogans.
2. Call `dislop_verify` with `before` and `after` text (or run an installed local `dislop verify --git HEAD <revised-file>`).
3. If verification reports dropped numbers, units, URLs, inline code spans, proper nouns, or newly introduced `"not just X — it's Y"` slogans, restore the exact facts and re-verify until clean.
