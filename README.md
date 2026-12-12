<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/banner-dark.svg">
    <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/banner-light.svg" alt="An AI slop check in dislop. Cut the greeting and the opening phrase. Keep the finding that p95 latency fell to 14 ms." width="100%">
  </picture>
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="https://github.com/dislop-ai/dislop/blob/main/README.zh-CN.md">Chinese (zh-CN)</a> ·
  <a href="https://dislop.com">Browser Workbench</a> ·
  <a href="https://dislop.com/rules/">Rule Catalog</a> ·
  <a href="https://dislop.com/guides/">Guides</a> ·
  <a href="https://dislop.com/awesome/">Awesome Anti-Slop</a> ·
  <a href="https://www.npmjs.com/package/dislop">npm</a> ·
  <a href="https://pypi.org/project/dislop/">PyPI</a>
</p>

<p align="center">
  <a href="https://github.com/dislop-ai/dislop/actions/workflows/ci.yml"><img src="https://github.com/dislop-ai/dislop/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://www.npmjs.com/package/dislop"><img src="https://img.shields.io/npm/v/dislop?color=14171A&label=npm" alt="npm version"></a>
  <a href="https://pypi.org/project/dislop/"><img src="https://img.shields.io/pypi/v/dislop?color=14171A&label=pypi" alt="PyPI version"></a>
  <a href="https://registry.modelcontextprotocol.io/?q=dislop"><img src="https://img.shields.io/badge/MCP-io.github.dislop--ai%2Fdislop-14171A" alt="Official MCP Registry"></a>
  <a href="https://github.com/dislop-ai/dislop/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-14171A" alt="Apache-2.0 license"></a>
</p>

Use `dislop` to check for AI slop before you share your work. It flags filler in emails and reports. On a web page or slide, it can point out rows of pill-shaped labels or a long list of bullet points.

[Check text or open a file in your browser](https://dislop.com/#workbench) for free. Try cutting a phrase and compare your edit with the original. The local check needs no account and keeps the draft in this tab.

## Try the example in the banner

Run this in a shell with Node.js 20 or later. `npx` may download the package. The `--no-llm` flag runs only local rules.

```bash
printf 'Certainly, here is your draft.\nIt is worth noting that p95 latency fell to 14 ms.\n' | npx --yes dislop check - --no-llm
```

Expect one `Defect` for the greeting and one `Suggestion` for the opening phrase in the second sentence. The command exits with `1`. Remove just the greeting and it exits with `0`. You can decide whether to cut the opening phrase. Keep the `14 ms` measurement.

```bash
# Try a sample release note
npx --yes dislop demo

# Replace draft.md with your file path
npx --yes dislop check draft.md --no-llm
```

The [setup guide](https://dislop.com/guides/agent-cli-mcp-tutorial/) covers checking changed files in GitHub Actions and explains which agent configurations send drafts to a remote service.

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/multimodal-tour-en-v3.gif" alt="dislop checking Markdown documents, HTML cards and PowerPoint slides for AI slop offline" width="960">
</p>

## What It Checks

Rules live in 17 built-in packs under `packs/<scope-or-lang>/<core|modality|genre>/<name>` (`common/*`, `en/*`, `zh/*`), loading only the checks needed for the file you pass:

| File format | Delivery defects (errors fail CI by default) | Examples of advisory `Suggestion`s (exit `0`) |
|---|---|---|
| **Docs & Prose** (`.md`, `.mdx`, `.txt`) | Stray assistant greetings/closers, `[TODO]` / `[Company Name]` placeholders, `[oaicite:1]` citation tokens, empty `[link]()` or `[link](#)` targets, leaked local `/Users/...` or `file://` paths | Zero-information throat-clearing (`It is worth noting that`), macro filler sentences, unprompted `"Not X, but Y"` framing, mechanical rhetorical Q&A, opt-in `--genre tech-doc \| essay \| social-post \| wechat-im` checks |
| **Web UI** (`.html`, `.css`, `.jsx`, `.tsx`, `.svg`) | Placeholder `href="#"` / `javascript:void(0)` links, unexplained `disabled` controls, missing `<svg viewBox>`, unescaped raw template tokens | Purple-pink neon AI gradients, 6-badge pill soup, prompt-echo hero headlines (`Supercharge your workflow with AI`), repetitive 3-card icon grids |
| **Slides & Word** (`.pptx`, `.docx`) | Raw `**Markdown**` or ` ``` ` fences leaked into slide/document XML, broken Word field references (`Error! Reference source not found.`), slide text shrunk below `80%` by PowerPoint autofit (`--fail-on warning`) | Slide word-walls exceeding readable deck density, stock transitional slide titles |
| **PDF & Images** (`.pdf`, `.png`) | Type 3 glyphs that dislop cannot decode in PDFs from Chrome or other exporters, broken `/URI` placeholder or `file://` links, mojibake/tofu character runs, AI generator metadata markers in PNG chunks | Extracted PDF text prose patterns (note: `dislop` inspects embedded PDF text streams, `/URI` annotations, and font dictionaries rather than running OCR on flattened scans) |

<details>
<summary>Watch Web UI check → rewrite → rerun demo (<code>hero-card.html</code>)</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/ui-slop-en-v3.gif" alt="dislop checking hero-card.html for dead href=# link, neon gradient, and pill badge soup, then rerunning clean" width="960">
</p>

</details>

<details>
<summary>Watch PowerPoint check → rebuild slide → rerun demo (<code>quarterly-review.pptx</code>)</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/deck-office-en-v3.gif" alt="dislop catching raw Markdown leak and 68% autofit text shrink on slide 4 of quarterly-review.pptx" width="960">
</p>

</details>

## Which findings fail CI?

- **Objective delivery bugs (`Defect`)**: `Defect: error` returns Exit Code `1` by default. Passing `--fail-on warning` also blocks `Defect: warning` items such as `68%` autofit-shrunk slide text, missing `<svg viewBox>`, or placeholder `#` link targets in Markdown.
- **Editorial style notes (`Suggestion`)**: Always return Exit Code `0` (`strong | moderate | hint`), so prose preferences never break a build.

<details>
<summary>Watch CLI exit-code walkthrough (<code>exit 1</code> on chat wrapper → <code>exit 0</code> after cleanup)</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/cli-check-en-v3.gif" alt="dislop CLI offline check: Defect exit code 1 on draft and exit code 0 after removing wrapper" width="960">
</p>

</details>

### What `dislop` Leaves Alone

Many anti-slop scripts ban ordinary English words (`leverage`, `robust`, `crucial`, `seamless`) or grade steady sentence lengths with burstiness formulas. Engineers and writers used those words long before LLMs, and noisy word blacklists train teams to turn linters off.

- Default prose packs only flag zero-information filler that can be deleted safely or self-contained AI syntactic shells.
- Grounded technical and domain claims stay untouched, even when they use abstract verbs.
- Genre checks (`--genre tech-doc`, `--genre essay`, `--genre social-post`, and `--genre wechat-im` for Chinese IM) stay opt-in so an RFC is never graded like an essay or a social post.

On the repository's offline benchmark suite ([benchmarks/REPORT.md](./benchmarks/REPORT.md), `123` labeled multimodal samples scored with `dislop`'s own rules via [`scripts/run-benchmark.mjs`](./scripts/run-benchmark.mjs)), the checker reports 0 false positives across `19` Defect clean controls and `34` Suggestion clean controls (including `6` clean controls exercising opt-in `--genre` packs). Because we authored both the rules and the test fixtures, treat those numbers as a regression suite rather than an independent third-party benchmark, and [open a false-positive issue](https://github.com/dislop-ai/dislop/issues/new?template=bug_report.yml) whenever clean writing gets flagged.

## Review fixes and compare drafts (`fix` and `verify`)

`dislop fix --auto` strips verified `safe` wrappers, `[oaicite:1]` tokens, macro filler sentences, and throat-clearing prefixes in a single pass while leaving manual placeholders (`[Company Name]`, `[TODO: ...]`, empty links) for the author. `dislop verify` compares an edited file against the original or `git HEAD` to confirm that numbers, units, percentages, URLs, inline code spans, proper nouns, subject-to-metric bindings, and polarity survived the edit. It checks the destinations of web and email links it extracts, even when the link text stays the same.

In the [archive example](https://dislop.com/cases/copy-contrasts.md), changing “before the archive closes on the day of checkout” to “promptly” passes `verify`. The edit loses the same-day deadline. Compare duties and deadlines with the original and keep repeated terms when each clause needs to stand on its own.

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/fix-verify-en-v3.gif" alt="dislop fix --auto and dislop verify catching dropped numbers with exit 1 and passing a fact-preserving edit" width="960">
</p>

Running against [`slop-samples/en.md`](./slop-samples/en.md):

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

<details>
<summary>Show full deterministic report on <code>slop-samples/en.md</code> (<code>8 defects, 6 suggestions</code>)</summary>

```bash
dislop check slop-samples/en.md --no-llm --format agent
```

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
  reason: Four or more items in this list start with a bold label.
  prompt: Keep labels that readers use to find a term, clause or step. Drop a label only if it repeats the text.
```

</details>

## Quick Start & CI

```bash
# 1. Read-only check on a folder (offline by default, zero uploads; or via PyPI: uvx dislop check .)
npx --yes dislop check .

# 2. Compact output for coding and writing agents, with opt-in genre pack
npx --yes dislop check docs/ --genre tech-doc --format agent

# 3. Interactive hunk-by-hunk review in terminal (y/n/e/p/a/A/s/u/q)
npx --yes dislop fix draft.md

# 4. Non-interactive batch cleanup of verified safe items with .bak backup
npx --yes dislop fix draft.md --auto --backup

# 5. Verify a revised draft preserved numbers, units, links, and code against git HEAD
npx --yes dislop verify --git HEAD draft.md

# 6. Check only changed files since origin/main with GitHub workflow annotations
npx --yes dislop check --since origin/main --no-llm --format github --report-unused-ignores
```

The [browser workbench](https://dislop.com) opens Word documents, slide decks, PDFs and web pages. Local checks run in this tab without a login or upload.

<details>
<summary>Watch Browser Workbench proofing walkthrough</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/workbench-live-en-v3.gif" alt="CSV export notice before and after editing. The 12-minute limit still applies to workspaces with more than 500,000 rows." width="960">
</p>

</details>

### Use in GitHub Actions CI

Add `.github/workflows/dislop.yml` to block objective AI delivery defects on pull requests with inline file annotations while keeping prose `Suggestion`s non-blocking:

```yaml
name: Anti-Slop Check
on:
  pull_request:

jobs:
  dislop:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: dislop-ai/dislop@v1.3.8
        with:
          since: origin/${{ github.base_ref }}
          fail-on: error
          format: github
```

## Use Inside Coding Agents & MCP

For confidential work, run `dislop check draft.md --no-llm` in a terminal outside the agent. Install the CLI first. The check is free and requires no account. A local MCP server keeps the check on your machine, but the agent host may still send prompts and tool results to a model.

Host plugins register `https://dislop.com/mcp/oauth`. Calling hosted tools sends the submitted text to dislop.com. Antigravity, Claude Code, Codex, Cursor and Gemini CLI include five Skills. WorkBuddy and CodeBuddy use one routing Skill. To install only the Markdown instructions, run `npx --yes skills add dislop-ai/dislop --skill dislop`. For local stdio MCP, use `npx --yes --package dislop dislop-mcp`. See the [setup options](./llms-install.md), [Official MCP Registry](https://registry.modelcontextprotocol.io/?q=dislop) and [Glama](https://glama.ai/mcp/servers/dislop-ai/dislop).

```bash
# Google Antigravity
agy plugin install https://github.com/dislop-ai/dislop

# Claude Code (2.1.275+)
/plugin install dislop --marketplace dislop-ai/dislop

# OpenAI Codex
codex plugin marketplace add https://github.com/dislop-ai/dislop
codex plugin add dislop@dislop-ai

# Cursor (.cursor-plugin/) & Tencent WorkBuddy / CodeBuddy (.codebuddy-plugin/)
/plugin marketplace add dislop-ai/dislop
/plugin install dislop@dislop-ai

# Gemini CLI
gemini extensions install https://github.com/dislop-ai/dislop

# Pure-Markdown Agent Skills only (no MCP server registration)
npx --yes skills add dislop-ai/dislop --skill dislop
```

<details>
<summary>Watch Coding Agent Stop-hook & <code>--format agent</code> workflow demo</summary>

<p align="center">
  <img src="https://raw.githubusercontent.com/dislop-ai/dislop/main/assets/demos/agent-workflow-en-v3.gif" alt="dislop init --hooks claude and dislop check --format agent catching a leftover wrapper in an agent PR" width="960">
</p>

</details>

## Optional Semantic Model Review (`local`, `byok`, `cloud`)

Deterministic script packs (`--no-llm`) catch objective delivery `Defect`s and syntactic filler in milliseconds. When you want deeper semantic review (such as unchosen `Option A / Option B` branches, disguised author reminders, or unanchored claims), every LLM output is structurally clamped to non-blocking `Suggestion`s and checked by the Fact Gate before any rewrite is marked `review`:

- **Local Ollama (`--engine local`)**: Runs completely on-device via [Ollama](https://ollama.com) (`http://127.0.0.1:11434/v1`, falling back to offline deterministic rules if Ollama is not running). Pull `qwen3-4b` or `qwen2.5-7b-instruct` for local precision (`qwen2.5-1.5b-instruct` is also available for low-memory smoke checks):
  ```bash
  dislop model pull qwen3-4b
  dislop check docs/ --engine local --format agent
  ```
- **Bring Your Own Key (`--engine byok`)**: Connects to OpenAI-compatible, Anthropic, Gemini, or local proxy endpoints. Explicitly passing `--engine byok` or listing a domain in user-level `approvedHosts` authorizes requests to that provider; unapproved ambient environment keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) prompt once in interactive terminals and are skipped automatically in non-TTY / CI runs:
  ```bash
  dislop check slop-samples/en.md --engine byok --provider gemini --format agent
  ```
- **Official Hosted Cloud (`--engine cloud`)**: Uses `dislop login` for hosted multi-model review and layout-preserving Office workflows without managing local keys.

## CLI Reference

```text
dislop demo [--doc-lang en|zh] [--json]     Run a zero-clone showcase (check -> auto-fix -> verify facts)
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

- `--fail-on <none|error|warning>` sets the `Defect` CI exit threshold (`Suggestion` items stay non-blocking at Exit `0`).
- `--doc-lang <auto|en,zh,...>`, `--report-lang <auto|en|zh>`, `--modality <auto|prose,document,web-ui,slide-deck>`, and `--genre <auto|tech-doc,essay,social-post,wechat-im>` select packs by axis (comma-separated lists). Legacy `--lang <val>` remains supported as a deprecated alias mapping to `--doc-lang` (and `--report-lang` for `en`/`zh`) with a single-line notice on `stderr`.
- `--format <text|diff|json|agent|sarif|github>` selects the output reporter (`github` prints `::error` / `::warning` workflow annotations).
- `--report-unused-ignores` surfaces inline `<!-- dislop-disable ... -->` directives that suppressed 0 items.
- `--no-ignore` inspects explicitly passed files even if `.dislop.json` `ignore` excludes them (explicitly named ignored files otherwise emit a `stderr` notice instead of failing silently).
- `--stdin-filename <name>` sets the format when reading from `-`, and `--changed` / `--since <ref>` scope checks to git changes.

## Configuration Layering & Opt-In Hooks

Shared repository `.dislop.json` files run under untrusted rules (`routing` restricted to `"local"` or `"off"`, per-glob `overrides`, `docLang`, `reportLang`, `modality`, `genre`, `extraPacks`, `rules`, `failOn`, `ignore`, and `voice.referenceFiles` inside the repo root). Put personal LLM providers and credentials only in `~/.config/dislop/config.json` or an untracked `.dislop.local.json`:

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

<details>
<summary>Show user-level <code>~/.config/dislop/config.json</code> & opt-in Agent Stop-hook setup</summary>

A `packs` list inside `overrides` replaces scenario packs for matching files while keeping `common/core/artifact-qa` and the matching `en/core/artifact-qa` or `zh/core/artifact-qa` active (use `extraPacks` to append packs without replacing). Directory scans, `--changed`, and `--since` skip `.dislop/`. Inspect built-in packs with `dislop packs show <pack-id>` and validate custom packs with `dislop packs lint .dislop/<name>.pack.md`.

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
      "model": "qwen3:4b",
      "structuredOutput": "json_object",
      "maxInputTokens": 8000
    }
  }
}
```

`dislop` never installs per-edit hooks by default so drafting is not interrupted. To enable an opt-in end-of-turn `Stop` hook in Claude Code, Codex, or Cursor (or `--mode post-tool` for per-edit blocking):

```bash
npx --yes dislop init --hooks claude
npx --yes dislop init --hooks claude --mode post-tool
```

</details>

## Custom Packs, SDK & Security

- **Architecture & Security**: See [docs/architecture.md](./docs/architecture.md) and [SECURITY.md](./SECURITY.md) for prompt-injection isolation, OOXML archive limits, and private vulnerability reporting.
- **Custom Packs & Candidate Scoring SDK**: See [CONTRIBUTING.md](./CONTRIBUTING.md) to author custom Packs (`pack.json` + `scripts/` + `prompts/`, zero-code `<name>.pack.md`, or `definePack()`). To score multiple model drafts in Node.js and pick the cleanest candidate that preserved all source facts, import `evaluateCandidate` and `selectBestCandidate` from `dislop/sdk`.

## License

[Apache-2.0](./LICENSE)
