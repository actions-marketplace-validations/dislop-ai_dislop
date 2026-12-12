---
name: deslop-verify
description: Compare revised work with the actual original. Check changed numbers, units and links, then read for shifts in meaning.
---

# deslop-verify

Use after editing a document or receiving a rewrite.

## Workflow

1. Check the revision locally with `dislop check <revised-file> --no-llm --format agent`. Check any skipped content in the original format.
2. Run `dislop verify <before> <after>`. Use `dislop verify --git HEAD <revised-file>` only if HEAD contains the actual original.
3. Inspect each difference against the source. Restore accidental changes. If a confirmed correction changes a value, identify its source. Never revert a supported correction just to get a successful exit code.
4. Read the entire condition on each side. The same number can change from a maximum to an average or apply to a different group. Check names, quotations, units, scope and exceptions. Resolve missing fields from evidence or list them separately.
5. Repeat the checks after editing. Report the revision and any remaining questions, including what still needs human confirmation.

When an authorized MCP connection is available, `dislop_check` and `dislop_verify` can perform the corresponding checks. The hosted server receives the submitted material. Use the local CLI for private files.
