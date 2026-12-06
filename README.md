# dislop

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/banner-dark.svg">
    <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/banner-light.svg" alt="dislop — Cutting AI slop is real productivity." width="100%">
  </picture>
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="https://github.com/dislop-ai/dislop/blob/main/README.zh-CN.md">Chinese (zh-CN)</a> ·
  <a href="https://dislop.com">Workbench</a> ·
  <a href="https://dislop.com/guides/">Guides</a> ·
  <a href="https://dislop.com/rules/">Rule Catalog</a> ·
  <a href="https://dislop.com/awesome/">Awesome Anti-Slop</a> ·
  <a href="https://www.npmjs.com/package/dislop">npm</a> ·
  <a href="https://pypi.org/project/dislop/">PyPI</a>
</p>

**Cutting AI slop is real productivity.**

AI-written docs, HTML pages, slide decks, and PDFs often ship with stray chat wrappers, dead links, raw `**Markdown**` leaked into `.docx` or `.pptx`, and canned phrasing. `dislop` catches those issues locally on Node.js (`>= 20`, zero runtime dependencies; also callable via `uvx dislop` on PyPI) with zero uploads. Try a 3-second local showcase or pipe a 2-line draft straight from `stdin` without cloning anything:

```bash
# 1. Run a 3-second showcase (check -> auto-fix -> Fact Gate) in any folder
npx --yes dislop demo

# 2. Or check a 2-line AI draft from stdin (exits 1 on the chat wrapper)
printf 'Certainly, here is your release note.\nIt is worth noting that v2.4 retries stop after 8 attempts.\n' | npx --yes dislop check - --no-llm
```

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/cli-check-en-v3.gif" alt="dislop CLI offline check: Defect exit code 1 on draft and exit code 0 after cleanup" width="960">
</p>

## How It Works

- Objective delivery bugs (`Defect`: stray assistant greetings, `[TODO]` placeholders, `[oaicite:1]` leaks, HTML `href="#"` dead links, raw Markdown in `.docx`/`.pptx`) fail CI: `Defect: error` returns Exit Code `1` by default, and `--fail-on warning` also blocks `Defect: warning` items such as `68%` autofit-shrunk slide text, missing `<svg viewBox>`, or `[link](#)` in Markdown. Editorial style notes (`Suggestion`: macro filler, throat-clearing, forced `"Not X, but Y"` framing) always return Exit Code `0`, so prose rules never break CI.
- Rules live in 17 built-in packs under `packs/<scope-or-lang>/<core|modality|genre>/<name>` (`common/*`, `en/*`, `zh/*`). Core packs (`artifact-qa`, `prose`), modality packs (`web-ui`, `slide-deck`), and opt-in genre packs (`tech-doc`, `essay`, `social-post` for English social copy, and `wechat-im` for Chinese IM copy) load only the scripts and prompts needed for the file you pass.
- `--engine local` runs offline deterministic checks in milliseconds and can optionally call a local [Ollama](https://ollama.com) model (`dislop model pull`). You can opt into `--engine byok` (OpenAI-compatible, Anthropic, Gemini, local proxies) or `--engine cloud` (`dislop login`); external hosts require first-run consent.
- `dislop fix --auto` strips verified safe wrappers in one pass, and `dislop verify` compares a revised file against the original or `git HEAD` to verify that numbers, units, percentages, URLs, inline code spans, proper nouns, subject-metric bindings, and direction/polarity stayed intact.

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/fix-verify-en-v3.gif" alt="dislop fix --auto and dislop verify Fact Gate catching dropped numbers with exit 1 and passing clean edit" width="960">
</p>

For kernel internals, prompt-injection guards, and config trust boundaries, see [docs/architecture.md](./docs/architecture.md). For custom pack authoring, see [CONTRIBUTING.md](./CONTRIBUTING.md). Pending repo splits are tracked in [docs/MIGRATION-TODO.md](./docs/MIGRATION-TODO.md).

## What `dislop` Refuses to Flag (Clean Control Suite)

Many anti-slop tools flag ordinary words ("leverage", "robust", "crucial") or punish steady sentence length with mechanical burstiness scores. Human engineers and writers used those words long before LLMs, and rigid word blacklists produce false alarms that make people turn linters off.

On our offline clean-control benchmark suite ([benchmarks/REPORT.md](./benchmarks/REPORT.md), 123 multimodal samples scored with `dislop`'s own rules), default packs report **0 false positives** (`0/19` Defect clean controls, `0/34` Suggestion clean controls):

- Default prose packs only flag zero-information filler that can be deleted safely or self-contained AI syntactic shells.
- Grounded domain claims are left alone, even when they contain abstract verbs.
- Genre-specific checks (`--genre tech-doc`, `--genre essay`, `--genre social-post`, and `--genre wechat-im` for Chinese IM) stay opt-in so a technical spec is never graded like a personal essay or social post.

## Quick Start

```bash
# 1. Read-only check on a folder (local by default, zero network upload; also via PyPI: uvx dislop check .)
npx --yes dislop check .

# 2. Compact output for coding and writing agents, with opt-in genre pack
npx --yes dislop check docs/ --genre tech-doc --format agent

# 3. Interactive hunk-by-hunk review in terminal (y/n/e/p/a/A/s/u/q)
npx --yes dislop fix draft.md

# 4. Non-interactive batch cleanup of verified deterministic safe items
npx --yes dislop fix draft.md --auto --backup

# 5. Verify a revised draft preserved all facts against git HEAD
npx --yes dislop verify --git HEAD draft.md

# 6. GitHub Actions PR diff check and unused ignore-directive audit
npx --yes dislop check --since origin/main --no-llm --format github --report-unused-ignores
```

### Agent App & CLI Plugin Install

Install the bundled Skills and OAuth 2.1 Remote MCP (`https://dislop.com/mcp/oauth`, supporting Google, GitHub, and email OTP sign-in) in one command:

```bash
# Google Antigravity
agy plugin install https://github.com/dislop-ai/dislop

# Claude Code (2.1.275+)
/plugin install dislop --marketplace dislop-ai/dislop

# OpenAI Codex
codex plugin marketplace add https://github.com/dislop-ai/dislop
codex plugin add dislop@dislop-ai

# Cursor (native .cursor-plugin/ manifest) & Tencent WorkBuddy / CodeBuddy
/plugin marketplace add dislop-ai/dislop
/plugin install dislop@dislop-ai

# Gemini CLI
gemini extensions install https://github.com/dislop-ai/dislop

# Portable Agent Skills only (75+ coding agents)
npx --yes skills add dislop-ai/dislop --skill dislop
```

See [llms-install.md](./llms-install.md) for offline stdio MCP (`dislop-mcp`), keyless HTTP MCP (`https://dislop.com/mcp`), and MCP directory listings ([Official MCP Registry](https://registry.modelcontextprotocol.io/?q=dislop) · [Glama Server](https://glama.ai/mcp/servers/dislop-ai/dislop) · [Glama Connector](https://glama.ai/mcp/connectors/io.github.dislop-ai/dislop)).

## Sample Outputs on `slop-samples/en.md`

The outputs below run against [slop-samples/en.md](./slop-samples/en.md). For Chinese samples on [slop-samples/zh-CN.md](./slop-samples/zh-CN.md), see [README.zh-CN.md](./README.zh-CN.md).

### Baseline: Deterministic Script Packs (`--no-llm`, 0 tokens, offline)

Runs only Pack `scripts/` hooks (`prompts/` are not loaded). Catches delivery `DEFECT`s (`[oaicite:1]`, `[Company Name]`, `[TODO: ...]`, empty/dead links, assistant wrappers) and syntactic `SUGGESTION`s in milliseconds:

```bash
dislop check slop-samples/en.md --no-llm --format agent
```

<details>
<summary>Show full deterministic output (8 defects, 6 suggestions)</summary>

```text
# dislop file=slop-samples/en.md engine=deterministic defects=8 suggestions=6
[P1-S1|L1] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Certainly! Here is a polished draft of your Q3 database migration postmortem."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P3-S2|L5] DEFECT(error,safe) common/core/artifact-qa/chatbot-citation-leak
  quote: "[oaicite:1]"
  reason: Internal AI search/citation token leaked into output text.
  fix: DELETE
[P3-S2|L5] DEFECT(error,manual) en/core/artifact-qa/unfilled-placeholder
  quote: "[Company Name]"
  reason: Unfilled English template placeholder or dummy Latin copy left in deliverable.
  prompt: Supply the real copy in place of '[Company Name]', or delete the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/unfilled-placeholder
  quote: "[TODO: confirm incident owner]"
  reason: Unfilled developer or template token left in deliverable.
  prompt: Replace '[TODO: confirm incident owner]' with the real value before publishing, or remove the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/empty-link-target
  quote: "[on-call runbook]()"
  reason: Link has an empty destination URL.
  prompt: Provide a valid destination URL or unwrap the link.
[P12-S1|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "I hope this helps!"
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P12-S2|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Let me know if you'd like any further adjustments."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P5-S2|L9] DEFECT(warning,manual) common/core/artifact-qa/placeholder-dead-link
  quote: "[incident timeline](#)"
  reason: Placeholder non-navigating link target '#'.
  prompt: Wire a real destination URL or use a <button type="button"> control.
[P3-S1|L5] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "In today's rapidly evolving digital landscape, infrastructure reliability is a top priority."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P4-S1|L7] SUGGESTION(strong,safe) en/core/prose/throat-clearing
  quote: "It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
  reason: Removes zero-information throat-clearing opener so the sentence opens directly on the claim.
  fix: "PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
[P5-S1|L9] SUGGESTION(strong,review) en/core/prose/unprompted-negation
  quote: "This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline."
  reason: Formulaic 'Not just X — it's Y' contrast shell; state the actual point directly without theatrical negation.
  fix: "It is a new reliability baseline for our checkout pipeline."
[P11-S1|L18] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "Looking ahead, the possibilities are truly endless."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P4-S2|L7] SUGGESTION(moderate,review) en/core/prose/rhetorical-self-qa
  quote: "Why does this matter?"
  reason: Removes mechanical assistant rhetorical bridge question so the answer states the point directly.
  fix: DELETE
[P6-S1|L11] SUGGESTION(hint,manual) en/core/prose/bold-lead-list-wall
  quote: "**Faster Failover**: Automated promotion finished in 9 seconds during chaos drills."
  reason: Four or more consecutive '**Label**: description' list items create a mechanical assistant list wall.
  prompt: Convert uniform bold-lead bullets into direct sentences or plain list items without bold title prefixes.
```

</details>

### Safe Single-Pass Cleanup (`dislop fix --auto --dry-run`)

`dislop fix --auto` deletes verified `safe` wrappers, `[oaicite:1]` leaks, macro filler, and throat-clearing prefixes in a single pass while keeping `142ms`, `18ms`, `64%`, and `{{cluster_region}}` intact and leaving manual placeholders (`[Company Name]`, `[TODO: confirm incident owner]`, empty links) for the author:

```bash
dislop fix slop-samples/en.md --auto --dry-run --no-llm
```

```diff
--- a/slop-samples/en.md
+++ b/slop-samples/en.md
@@ -1,9 +1,7 @@
-Certainly! Here is a polished draft of your Q3 database migration postmortem.
-
 # Q3 Storage Tier Migration Notes
 
-In today's rapidly evolving digital landscape, infrastructure reliability is a top priority. Based on the notes you shared, I have organized the key findings for [Company Name] below [oaicite:1].
+Based on the notes you shared, I have organized the key findings for [Company Name] below.
 
-It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`. Why does this matter? Connection pooling via `--pool-mode=transaction` cut idle memory overhead by 64% without dropping active sessions.
+PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`. Why does this matter? Connection pooling via `--pool-mode=transaction` cut idle memory overhead by 64% without dropping active sessions.
 
 This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline. Review the [incident timeline](#) or open the [on-call runbook]() before Friday, and assign follow-up verification to [TODO: confirm incident owner].
@@ -16,6 +14,3 @@
 Option A: Roll out pooler settings to EU shards on Tuesday. / Option B: Hold EU rollout until after the billing freeze. Mention the Q3 error-budget burn rate here once SRE signs off.
 
-Looking ahead, the possibilities are truly endless.
-
-I hope this helps! Let me know if you'd like any further adjustments.
```

### BYOK / OpenAI-Compatible Endpoint (`--engine byok`)

Adds semantic `SUGGESTION` analysis on top of deterministic `DEFECT` checks. It catches unchosen `Option A / Option B` branches (`[P10-S1|L16]`), disguised prose placeholders (`[P10-S3|L16]`), and implicit assistant handoffs (`[P3-S2|L5]`):

```bash
dislop check slop-samples/en.md --engine byok --provider gemini --format agent
```

<details>
<summary>Show full BYOK output (8 defects, 9 suggestions)</summary>

```text
# dislop file=slop-samples/en.md engine=byok:gemini-3.8-flash defects=8 suggestions=9
[P1-S1|L1] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Certainly! Here is a polished draft of your Q3 database migration postmortem."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P3-S2|L5] DEFECT(error,safe) common/core/artifact-qa/chatbot-citation-leak
  quote: "[oaicite:1]"
  reason: Internal AI search/citation token leaked into output text.
  fix: DELETE
[P3-S2|L5] DEFECT(error,manual) en/core/artifact-qa/unfilled-placeholder
  quote: "[Company Name]"
  reason: Unfilled English template placeholder or dummy Latin copy left in deliverable.
  prompt: Supply the real copy in place of '[Company Name]', or delete the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/unfilled-placeholder
  quote: "[TODO: confirm incident owner]"
  reason: Unfilled developer or template token left in deliverable.
  prompt: Replace '[TODO: confirm incident owner]' with the real value before publishing, or remove the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/empty-link-target
  quote: "[on-call runbook]()"
  reason: Link has an empty destination URL.
  prompt: Provide a valid destination URL or unwrap the link.
[P12-S1|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "I hope this helps!"
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P12-S2|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Let me know if you'd like any further adjustments."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P5-S2|L9] DEFECT(warning,manual) common/core/artifact-qa/placeholder-dead-link
  quote: "[incident timeline](#)"
  reason: Placeholder non-navigating link target '#'.
  prompt: Wire a real destination URL or use a <button type="button"> control.
[P3-S1|L5] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "In today's rapidly evolving digital landscape, infrastructure reliability is a top priority."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P3-S2|L5] SUGGESTION(strong,review) en/core/artifact-qa/implicit-assistant-framing
  quote: "Based on the notes you shared, I have organized the key findings for [Company Name] below [oaicite:1]."
  reason: Assistant handoff sentence explaining chatbot actions to the prompt author.
  fix: DELETE
[P4-S1|L7] SUGGESTION(strong,safe) en/core/prose/throat-clearing
  quote: "It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
  reason: Removes zero-information throat-clearing opener so the sentence opens directly on the claim.
  fix: "PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
[P5-S1|L9] SUGGESTION(strong,review) en/core/prose/unprompted-negation
  quote: "This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline."
  reason: Formulaic 'Not just X — it's Y' contrast shell; state the actual point directly without theatrical negation.
  fix: "It is a new reliability baseline for our checkout pipeline."
[P10-S1|L16] SUGGESTION(strong,manual) common/core/artifact-qa/unchosen-draft-options
  quote: "Option A: Roll out pooler settings to EU shards on Tuesday."
  reason: Inline text retains unchosen draft alternatives left over from drafting.
  prompt: Select either [Option A] or [Option B] and remove the unused alternative.
[P10-S3|L16] SUGGESTION(strong,manual) en/core/artifact-qa/disguised-placeholder-prose
  quote: "Mention the Q3 error-budget burn rate here once SRE signs off."
  reason: Prose note formulated as an author-facing reminder rather than published postmortem content.
  prompt: Insert the confirmed [Q3 error-budget burn rate percentage] from SRE, or remove the note.
[P11-S1|L18] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "Looking ahead, the possibilities are truly endless."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P4-S2|L7] SUGGESTION(moderate,review) en/core/prose/rhetorical-self-qa
  quote: "Why does this matter?"
  reason: Removes mechanical assistant rhetorical bridge question so the answer states the point directly.
  fix: DELETE
[P6-S1|L11] SUGGESTION(hint,manual) en/core/prose/bold-lead-list-wall
  quote: "**Faster Failover**: Automated promotion finished in 9 seconds during chaos drills."
  reason: Four or more consecutive '**Label**: description' list items create a mechanical assistant list wall.
  prompt: Convert uniform bold-lead bullets into direct sentences or plain list items without bold title prefixes.
```

</details>

### Safe Single-Pass Cleanup (`dislop fix --auto --dry-run`)

`dislop fix --auto` deletes verified `safe` wrappers, `[oaicite:1]` leaks, macro filler, and throat-clearing prefixes in a single pass while keeping `142ms`, `18ms`, `64%`, and `{{cluster_region}}` intact and leaving manual placeholders (`[Company Name]`, `[TODO: confirm incident owner]`, empty links) for the author:

```bash
dislop fix slop-samples/en.md --auto --dry-run --no-llm
```

```diff
--- a/slop-samples/en.md
+++ b/slop-samples/en.md
@@ -1,9 +1,7 @@
-Certainly! Here is a polished draft of your Q3 database migration postmortem.
-
 # Q3 Storage Tier Migration Notes
 
-In today's rapidly evolving digital landscape, infrastructure reliability is a top priority. Based on the notes you shared, I have organized the key findings for [Company Name] below [oaicite:1].
+Based on the notes you shared, I have organized the key findings for [Company Name] below.
 
-It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`. Why does this matter? Connection pooling via `--pool-mode=transaction` cut idle memory overhead by 64% without dropping active sessions.
+PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`. Why does this matter? Connection pooling via `--pool-mode=transaction` cut idle memory overhead by 64% without dropping active sessions.
 
 This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline. Review the [incident timeline](#) or open the [on-call runbook]() before Friday, and assign follow-up verification to [TODO: confirm incident owner].
@@ -16,6 +14,3 @@
 Option A: Roll out pooler settings to EU shards on Tuesday. / Option B: Hold EU rollout until after the billing freeze. Mention the Q3 error-budget burn rate here once SRE signs off.
 
-Looking ahead, the possibilities are truly endless.
-
-I hope this helps! Let me know if you'd like any further adjustments.
```

</details>

### Local Model via Ollama (`--engine local`)

> **Prerequisite ([Ollama](https://ollama.com)):** Local LLM mode (`--engine local` with a pulled model and `dislop model pull`) requires Ollama running at `http://127.0.0.1:11434/v1`. If Ollama is missing or stopped, `dislop` falls back to offline deterministic rules and prints setup steps.

Runs completely on-device with zero external network traffic. Even when a tiny 1.5B model (`qwen2.5:1.5b`) produces noisy labels, `dislop` clamps every LLM output to `SUGGESTION` and downgrades unverified rewrites to `manual` so `dislop fix --auto` never corrupts technical metrics (use `qwen2.5-7b-instruct` for tighter local precision):

```bash
# Install and start Ollama (macOS Homebrew example; see https://ollama.com for Linux/Windows)
brew install ollama
ollama serve &

# Pull and register a local Ollama model, then run local checks
dislop model pull qwen2.5-1.5b-instruct
dislop check slop-samples/en.md --engine local --format agent
```

<details>
<summary>Show raw local 1.5B stdout output (8 defects, 20 suggestions)</summary>

```text
# dislop file=slop-samples/en.md engine=local:qwen2.5:1.5b defects=8 suggestions=20
[P1-S1|L1] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Certainly! Here is a polished draft of your Q3 database migration postmortem."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P3-S2|L5] DEFECT(error,safe) common/core/artifact-qa/chatbot-citation-leak
  quote: "[oaicite:1]"
  reason: Internal AI search/citation token leaked into output text.
  fix: DELETE
[P3-S2|L5] DEFECT(error,manual) en/core/artifact-qa/unfilled-placeholder
  quote: "[Company Name]"
  reason: Unfilled English template placeholder or dummy Latin copy left in deliverable.
  prompt: Supply the real copy in place of '[Company Name]', or delete the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/unfilled-placeholder
  quote: "[TODO: confirm incident owner]"
  reason: Unfilled developer or template token left in deliverable.
  prompt: Replace '[TODO: confirm incident owner]' with the real value before publishing, or remove the unfinished sentence.
[P5-S2|L9] DEFECT(error,manual) common/core/artifact-qa/empty-link-target
  quote: "[on-call runbook]()"
  reason: Link has an empty destination URL.
  prompt: Provide a valid destination URL or unwrap the link.
[P12-S1|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "I hope this helps!"
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P12-S2|L20] DEFECT(error,safe) en/core/artifact-qa/chatbot-artifact
  quote: "Let me know if you'd like any further adjustments."
  reason: Conversational English assistant wrapper left in the deliverable; safe to delete.
  fix: DELETE
[P5-S2|L9] DEFECT(warning,manual) common/core/artifact-qa/placeholder-dead-link
  quote: "[incident timeline](#)"
  reason: Placeholder non-navigating link target '#'.
  prompt: Wire a real destination URL or use a <button type="button"> control.
[P1-S1|L1] SUGGESTION(strong,review) common/core/artifact-qa/unchosen-draft-options
  quote: "Certainly!"
  reason: The phrase 'Certainly!' is redundant and does not add any value to the document.
  fix: DELETE
[P2-S1|L3] SUGGESTION(strong,manual) common/core/artifact-qa/meta-editing-note
  quote: "Q3 Storage Tier Migration Notes"
  reason: The note is a placeholder for future editorial work and does not belong in the published document.
  prompt: Remove the stray editorial meta-note.
[P3-S1|L5] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "In today's rapidly evolving digital landscape, infrastructure reliability is a top priority."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P3-S1|L5] SUGGESTION(strong,manual) en/core/artifact-qa/implicit-assistant-framing
  quote: "In today's rapidly evolving digital landscape, infrastructure reliability is a top priority."
  reason: The sentence is a placeholder for future editorial work and does not belong in the published document.
  prompt: Remove the assistant handoff sentence.
[P4-S1|L7] SUGGESTION(strong,safe) en/core/prose/throat-clearing
  quote: "It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
  reason: Removes zero-information throat-clearing opener so the sentence opens directly on the claim.
  fix: "PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
[P4-S1|L7] SUGGESTION(strong,manual) en/core/artifact-qa/disguised-placeholder-prose
  quote: "It is worth noting that PostgreSQL p95 query latency dropped from 142ms to 18ms across 4 read replicas in `{{cluster_region}}`."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the placeholder with the confirmed figure or link.
[P5-S1|L9] SUGGESTION(strong,review) en/core/prose/unprompted-negation
  quote: "This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline."
  reason: Formulaic 'Not just X — it's Y' contrast shell; state the actual point directly without theatrical negation.
  fix: "It is a new reliability baseline for our checkout pipeline."
[P5-S1|L9] SUGGESTION(strong,manual) en/core/artifact-qa/synthetic-example-entity
  quote: "This isn't just a configuration tweak — it's a new reliability baseline for our checkout pipeline."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the placeholder with the real organization or contact details.
[P6-S1|L11] SUGGESTION(strong,manual) en/core/prose/unprompted-negation
  quote: "**Faster Failover**: Automated promotion finished in 9 seconds during chaos drills."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the placeholder with the confirmed figure or link.
[P7-S1|L12] SUGGESTION(strong,manual) en/core/prose/hollow-transition
  quote: "**Lower Memory**: Worker nodes stayed below 4.2GB RSS at peak load."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the filler sentence with the concrete claim.
[P8-S1|L13] SUGGESTION(strong,manual) en/core/prose/throat-clearing
  quote: "**Cleaner Telemetry**: Slow-query logs now sample queries above 50ms."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the filler sentence with the concrete claim.
[P9-S1|L14] SUGGESTION(strong,manual) en/core/prose/moralizing-closer
  quote: "**Simpler Rollbacks**: Snapshot restore scripts run from a single CLI flag."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Replace the filler sentence with the concrete claim.
[P11-S1|L18] SUGGESTION(strong,safe) en/core/prose/hollow-transition
  quote: "Looking ahead, the possibilities are truly endless."
  reason: Zero-information macro filler sentence; deleting it preserves all factual claims and causal links.
  fix: DELETE
[P4-S2|L7] SUGGESTION(moderate,review) en/core/prose/rhetorical-self-qa
  quote: "Why does this matter?"
  reason: Removes mechanical assistant rhetorical bridge question so the answer states the point directly.
  fix: DELETE
[P6-S1|L11] SUGGESTION(hint,manual) en/core/prose/bold-lead-list-wall
  quote: "**Faster Failover**: Automated promotion finished in 9 seconds during chaos drills."
  reason: Four or more consecutive '**Label**: description' list items create a mechanical assistant list wall.
  prompt: Convert uniform bold-lead bullets into direct sentences or plain list items without bold title prefixes.
[P10-S1|L16] SUGGESTION(hint,manual) en/core/prose/rhetorical-self-qa
  quote: "Option A: Roll out pooler settings to EU shards on Tuesday."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Merge the artificial question-and-answer pair into a single direct statement.
[P10-S2|L16] SUGGESTION(hint,manual) en/core/prose/rhetorical-self-qa
  quote: "/ Option B: Hold EU rollout until after the billing freeze."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Merge the artificial question-and-answer pair into a single direct statement.
[P10-S3|L16] SUGGESTION(hint,manual) en/core/prose/rhetorical-self-qa
  quote: "Mention the Q3 error-budget burn rate here once SRE signs off."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Merge the artificial question-and-answer pair into a single direct statement.
[P11-S1|L18] SUGGESTION(hint,manual) en/core/prose/rhetorical-self-qa
  quote: "Looking ahead, the possibilities are truly endless."
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Merge the artificial question-and-answer pair into a single direct statement.
[P12-S1|L20] SUGGESTION(hint,manual) en/core/prose/rhetorical-self-qa
  quote: "I hope this helps!"
  reason: The placeholder is a reminder to the writer and does not belong in the published document.
  prompt: Merge the artificial question-and-answer pair into a single direct statement.
```

</details>

Hosted `--engine cloud` (`dislop login`) returns `dislop.report/1` items alongside `--engine byok` and `--engine local`.

## CLI Reference

```text
dislop demo [--doc-lang en|zh] [--json]     Run a zero-clone showcase (check -> auto-fix -> Fact Gate)
dislop check <files/globs... | -> [options] Read-only linter (`-` reads stdin with `--stdin-filename`; `--changed` / `--since <ref>` scans git diffs)
dislop fix <files/globs...> [options]       Interactive TTY hunk review, or batch safe fixes (`--auto`)
dislop verify <before> <after> [--json]     Verify edits preserved facts, qualifiers, polarity, links, and metrics
dislop verify --git [ref] <file> [--json]   Verify working-tree edits against a Git revision
dislop hook [--fail-on error|warning]       Opt-in agent hook runner (off by default; Stop hook default; stdin or `--tool-event <json>`)
dislop init [--global] [--voice <glob>] [--hooks claude|codex|cursor [--mode stop|post-tool]]  Initialize config or opt-in agent hooks
dislop login [--token <dslp_*>]             Save Official Cloud credentials
dislop logout                               Remove Official Cloud credentials
dislop voice <extract|show|clear> [files]   Manage personal voice profile (voice.json)
dislop model <list|pull|rm> [name]          Manage local Ollama models
dislop packs [list|show <id|path>|lint <path>] [--json]  List, inspect, or lint built-in and custom Packs
dislop doctor [--json]                      Diagnose active routing, Ollama status, auth, config, and Packs
dislop worklog <status|list|show|stats|reflect|clear>  Inspect local dev worklog and reflection summaries
dislop mcp                                  Start local stdio MCP server (also `dislop-mcp`)
```

Key flags:

- `--fail-on <none|error|warning>` sets the Defect CI exit threshold (`Suggestion` items stay non-blocking at Exit `0`).
- `--doc-lang <auto|en,zh,...>`, `--report-lang <auto|en|zh>`, `--modality <auto|prose,document,web-ui,slide-deck>`, and `--genre <auto|tech-doc,essay,social-post,wechat-im>` select packs by axis (comma-separated lists). Legacy `--lang <val>` remains supported as a deprecated alias mapping to `--doc-lang` (and `--report-lang` for `en`/`zh`) with a single-line notice on `stderr`.
- `--format <text|diff|json|agent|sarif|github>` selects the output reporter (`github` prints `::error` / `::warning` workflow annotations).
- `--report-unused-ignores` surfaces inline `<!-- dislop-disable ... -->` directives that suppressed 0 items.
- `--no-ignore` inspects explicitly passed files even if `.dislop.json` `ignore` excludes them (explicitly named ignored files otherwise emit a `stderr` notice instead of failing silently).
- `--stdin-filename <name>` sets the format when reading from `-`, and `--changed` / `--since <ref>` scope checks to git changes.

## Configuration Layering (`~/.config/dislop/config.json` vs `.dislop.json`)

Shared repo `.dislop.json` files run under untrusted linter rules (`routing` limited to `"local"` or `"off"`, per-glob `overrides`, `docLang`, `reportLang`, `modality`, `genre`, `extraPacks`, `rules`, `failOn`, `ignore`, and `voice.referenceFiles` inside the repo root). Put personal LLM backends and credentials only in `~/.config/dislop/config.json` or an untracked `.dislop.local.json`:

```json
{
  "routing": "local",
  "ignore": [".private/**"],
  "failOn": "error",
  "overrides": [
    { "files": ["docs/**/*.md"], "genre": "tech-doc" },
    { "files": ["essays/**/*.md"], "genre": "essay" },
    { "files": ["site/**/*.html"], "modality": "web-ui" }
  ]
}
```

A `packs` list inside `overrides` replaces the scenario packs for matching files, while `common/core/artifact-qa` and the matching `en/core/artifact-qa` or `zh/core/artifact-qa` stay enabled (use `extraPacks` to append packs without replacing). Directory scans, `--changed`, and `--since` skip `.dislop/`. Inspect built-in packs with `dislop packs show <pack-id>` and validate project packs with `dislop packs lint .dislop/<name>.pack.md`.

User config (`~/.config/dislop/config.json`) holds credentials and providers:

```json
{
  "routing": "byok",
  "activeProvider": "openai-default",
  "approvedHosts": ["api.openai.com"],
  "ignore": [".private/**"],
  "concurrency": 4,
  "providers": {
    "openai-default": {
      "protocol": "openai",
      "baseUrl": "https://api.openai.com/v1",
      "apiKeyEnv": "OPENAI_API_KEY",
      "model": "gpt-4o-mini",
      "structuredOutput": "json_schema",
      "maxInputTokens": 16000
    },
    "local-ollama": {
      "protocol": "openai",
      "baseUrl": "http://127.0.0.1:11434/v1",
      "apiKey": "ollama",
      "model": "qwen2.5:7b",
      "structuredOutput": "json_object",
      "maxInputTokens": 8000
    }
  }
}
```

## Optional: End-of-Turn Agent Hooks (Off by Default)

`dislop` never installs per-edit hooks by default, since blocking every intermediate file write disrupts drafting. For most workflows, invoke `dislop check` via `SKILL.md` before final delivery or enforce checks in CI (`--format github` / `.pre-commit-hooks.yaml`).

If you want an opt-in end-of-turn check in Claude Code, Codex, or Cursor, `dislop init --hooks` defaults to `--mode stop` (runs once at turn completion on deliverables modified within the last 60 seconds, with `stop_hook_active` loop protection). Strict per-edit `PostToolUse` blocking stays opt-in via `--mode post-tool`:

```bash
# Default: end-of-turn Stop hook only (off until you run this)
npx --yes dislop init --hooks claude

# Opt-in: per-edit PostToolUse / afterFileEdit blocking
npx --yes dislop init --hooks claude --mode post-tool
```

## Contributing, Candidate Verifier SDK & Custom Packs

To build custom Packs (separated `pack.json` + `scripts/` + `prompts/`, single-file `<name>.pack.md` Markdown Packs, or programmatic `definePack()` plugins), see [CONTRIBUTING.md](./CONTRIBUTING.md). For Best-of-N reranking or ReST/RLVR rejection sampling, import `evaluateCandidate` and `selectBestCandidate` from `dislop/sdk`.

## License

[Apache-2.0](./LICENSE)
