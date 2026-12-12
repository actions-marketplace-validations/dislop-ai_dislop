---
name: deslop-docs
description: Check and revise documentation, release notes and reports. Give readers the facts, keep conditions and ask for missing details.
---

# deslop-docs

Use the intended audience and original document. If asked only for a review, return findings and proposed edits by location without changing the file.

## Workflow

1. Run `dislop check <path> --genre tech-doc --no-llm --format agent` locally. Select the genre that fits the document.
2. Start with the change, decision or action. Remove replies addressed to the writer. Keep the subject, including a product name that only appeared in the introduction.
3. Resolve `Defect` items first. Confirm missing values and citations from the supplied material. If a field is unresolved, keep any known deadline or exception beside it and list the question outside the revised copy.
4. Consider each `Suggestion` in context. Replace filler with evidence from the source. Keep accurate language and useful repetition.
5. Run the same check again. Use `dislop verify <before> <after>` or `dislop verify --git HEAD <path>` when HEAD is the original. Compare who can act and when. Return the edited text and separate questions for the author.

When an authorized MCP connection is available, `dislop_check` and `dislop_verify` can perform the corresponding checks. The hosted server receives the submitted material. Use the local CLI for private files.
