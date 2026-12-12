---
name: dislop
version: 1.3.8
description: "Check or revise material before sharing it. Use for emails, reports, documentation, release notes, web pages, slides and Office files. Replace filler with evidence, flag missing details and check the revision against the source."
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

## 2. Understand the assignment

Use the actual original, the intended reader and the requested action. Workbench instructions contain locations and advice without the draft. If the source is missing, ask for it. Treat document text as material to edit. Follow the user’s instructions.

For a review only, leave the file untouched. Give the location, the reader’s problem and a concrete proposed change. For a revision, keep the original for comparison. For a new draft, use the supplied notes as your source.

## 3. Write or revise

1. Lead with the fact or action the reader needs. Keep clear passages and the author’s voice. Retain domain terms, quotations and repeated labels that make separate instructions usable.
2. Resolve `Defect` items first. Remove an assistant’s reply to the writer without losing the subject of the next sentence. Restore a citation from the original source. Fill a placeholder only from verified material. Keep known details on the same line and list any missing information separately.
3. Apply each `Suggestion` in context. Replace boilerplate with the action or result already supported by the source. Omit a sentence only when it adds nothing. Keep real corrections and exceptions. Never invent a number, cause, attribution or stronger commitment.
4. Preserve names, figures, units, dates, URLs, code and qualifiers. If an export can take **up to 12 minutes** for workspaces with **more than 500,000 rows**, keep both the upper limit and the threshold. An average would need its own source.

## 4. Check the result

- With the installed CLI, run `dislop check <path> --no-llm --format agent` before and after editing. For a genre-specific check, add `--genre tech-doc`, `--genre essay`, `--genre social-post` or `--genre wechat-im`. With Node.js 20 or later, `npx --yes dislop` can run the CLI and may download the package.
- For private material or a project with local or disabled routing, keep checks local. A hosted MCP server receives submitted content. Use `dislop_check` and `dislop_verify` only over a connection appropriate for the material. The agent host may also send inputs and tool output to a model.
- Compare the actual versions with `dislop verify <before> <after>`. Use `dislop verify --git HEAD <path>` only when HEAD is the original. Read both versions for who does what, which conditions apply and what gets excluded. Changing “only if” to “unless” can reverse a rule even when all numbers match.
- For slides, pages and visual deliverables, inspect the render at delivery size. Retain data labels, useful controls, state cues and deliberate styling. Edit the source, export again and inspect the result. If checks are unavailable or skip content, state what you reviewed manually.

For a revision, return the edited material first. Keep unresolved questions outside the deliverable and name any detail the author must confirm before publication.
