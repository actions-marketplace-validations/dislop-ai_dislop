# Changelog

All notable changes to `dislop` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.0] - 2026-12-14

### Review a rendered web page
- Run `dislop web http://localhost:3000/ --out before` in a project with Playwright 1.48 or later and Chromium or Chrome. The report shows the first screen at 390 and 1440 pixels and points to the elements behind each suggestion.
- Review competing actions, repeated decorative cards, gradient headings and charts that lack context. Give your agent `before/agent.md` to edit one region. Run the command again with `--out after --compare before` to see both versions. Test the actual controls and check prices and conditions in the running app.
- [Open a standalone HTML file](https://dislop.com/web/) to compare revisions locally in the browser. Static previews skip scripts and external assets. Use a trusted local preview URL in the CLI for a running app.

### Other changes
- The browser workbench keeps drafts side by side during edits. It flags changes between AM and PM and includes slide numbers in copied Office notes.
- Source checks distinguish decorative badges from controls and status cells. The writing checks leave author punctuation and contractual remedies in place.

## [1.3.8] - 2026-12-12

### Website and documentation
- The English workbench shows how removing a return deadline can pass both a style check and `dislop verify`. The two versions differ only in when the borrower must return the documents.
- The checkout incident example keeps the retry bug in the root cause and treats the missed alert as an open question. The settlement example distinguishes peak throughput from latency.
- The slide example keeps the same denominator for the 38% cart abandonment rate on mobile Safari. The homepage comparison quotes the introduction from v1.3.6.
- This release leaves the CLI checks and defaults unchanged.

## [1.3.7] - 2026-12-12

### Fixed
- `dislop fix --auto` keeps deadlines and leading inline code when removing filler. The prose checks leave numbered clauses and repeated definition labels alone. Three short English sentences in a row no longer trigger a suggestion on length alone.
- `dislop verify` compares link destinations even when the visible text stays the same. It also preserves code examples and comparison operators in HTML.
- PDF checks now report the page with unmapped Type 3 glyphs. A mapped Type 3 font no longer triggers the warning.

### Website
- The English and Chinese workbenches include a loan agreement example showing how an edit can lose a deadline without triggering a style rule.
- You can pause the demos on a result, drag the timeline and open a clip in full screen. The playback controls sit below the result.
- The remote MCP setup snippet now copies as valid JSON.

## [1.3.6] - 2026-12-07

### Added
- **Multimodal Storefront Demo & GitHub Social Preview (`assets/demos/multimodal-tour-*-v3.*`, `assets/social-preview.png`, `scripts/media/`, `tests/storefront.test.mjs`)**: Added the deterministic `multimodal-tour` bilingual animation showcasing Markdown prose, Web UI (`hero-card.html`), and PowerPoint (`quarterly-review.pptx`) checks from real `captures.json` output, mirrored all 7 bilingual `v3` GIF and poster pairs into `assets/demos/`, added a `1280x640` 24-bit RGB GitHub Social Preview asset, and added `tests/storefront.test.mjs` enforcing npm tarball size (`<= 300 KB`, zero raster files) and manifest copy hygiene.

### Fixed
- **Technical Token & Inline-Code Preservation After Prefix Removal (`packs/en/core/prose/scripts/index.mjs`)**: Fixed `capitalizeFirst()` and masked-prefix boundary matching so stripping throat-clearing or rhetorical prefixes (`It is worth noting that v2.4 retries...`, `...p95 latency...`, `...npm 11...`, `` ...`--pool-mode` must... ``) preserves version tags, percentile tokens, camelCase/mixed-case identifiers (`iOS`, `eBPF`, `macOS`, `PostgreSQL`), CLI flags, paths, and adjacent inline code spans instead of uppercasing `v2.4` to `V2.4` or swallowing masked code spans.
- **Cross-Platform SVG Banner Spacing & Demo Flag Wrapping (`scripts/media/render_brand_v3.py`, `scripts/media/render_demos_v3.py`)**: Eliminated trailing-space `<tspan>` collapsing (`thatp95`) in `librsvg` and non-Chromium SVG viewers, prevented mid-flag hyphen line breaks (`--no-llm -` / `-format`) in terminal frames, and updated READMEs, issue forms, `SECURITY.md`, `CONTRIBUTING.md`, `action.yml`, and plugin manifests to plain, jargon-free descriptions.

## [1.3.5] - 2026-12-06

### Fixed
- **npm Registry English `README.md` Selection (`.github/workflows/release.yml`, `tests/packs-and-sdk.test.mjs`)**: Removed localized `README.*.md` files inside the CI `npm pack` / `npm publish` steps so `@npmcli/package-json` `glob('{README,README.*}')` deterministically selects `README.md` (`readmeFilename: "README.md"`) for `npmjs.com` instead of picking `README.zh-CN.md` in reverse lexicographic order, while keeping `README.zh-CN.md` at the GitHub repository root.

## [1.3.4] - 2026-12-06

### Fixed
- **npm & PyPI Package README Alignment (`package.json`, `README.md`, `packaging/pypi/README.md`, `tests/packs-and-sdk.test.mjs`)**: Removed `README.zh-CN.md` from `package.json` `files` so `npm publish` sets `readmeFilename` to the English `README.md` on `npmjs.com` instead of overwriting it with the Chinese README, switched `README.md` banner and `v3` demo image URLs to absolute GitHub raw URLs so graphics render cleanly on `npmjs.com`, refreshed `packaging/pypi/README.md` with `uvx dislop demo` and `stdin` quick-start examples, and expanded single-language CI assertions across English documentation.

## [1.3.3] - 2026-12-06

### Added
- **Zero-Clone Interactive Showcase (`dislop demo`, `src/commands/demo.mjs`, `src/cli-main.mjs`)**: Added `dislop demo [--doc-lang en|zh] [--json]` so users running `npx --yes dislop demo` or `uvx dislop demo` from any empty directory can inspect Dual-Track `Defect` vs. `Suggestion` output, safe auto-fix stripping, and `dislop verify` Fact Gate checks offline without cloning the repository.
- **Subject-Metric Swap Guard in Local Fact Gate (`src/kernel/fact-gate.mjs`)**: Added clause-level subject-to-number binding verification (`swapped-subject-metric`) to `verifyDocumentRevision`, catching cross-sentence numeric swaps (such as `"Exports allow 8 retries. Imports allow 2 retries."` rewritten as `"Exports allow 2 retries. Imports allow 8 retries."`) while permitting clean multi-clause merges.

### Fixed
- **Single-Pass Auto-Fix Convergence & Unified Diff Alignment (`src/kernel/patcher.mjs`)**: Fixed a 1-byte horizontal-whitespace boundary overlap when deleting adjacent wrapper sentences on the same line so `dislop fix --auto` removes all safe items in a single pass, and replaced the linear diff stepper in `renderUnifiedDiff` with an LCS hunk builder so `dislop fix --dry-run` preserves unchanged context lines accurately.
- **Comma- and Colon-Punctuated Chatbot Wrapper Recall (`packs/en/core/artifact-qa`)**: Expanded deterministic `chatbot-artifact` sentence and prefix patterns to match comma- and colon-punctuated assistant handoff wrappers (`Certainly, here is...`, `Sure, here's the updated...`, `Absolutely! Here's...`, `Great question! Let me...`) while requiring an explicit delivery phrase on comma-punctuated leads so ordinary domain claims stay untouched.

## [1.3.2] - 2026-12-04

### Fixed
- **Official Cloud CLI Integration & Credential Safety (`src/runtime/providers/cloud.mjs`, `src/commands/login.mjs`, `src/commands/doctor.mjs`, `src/runtime/chunker.mjs`, `src/kernel/pipeline.mjs`)**: Added live `/api/v1/account/me` verification in `dislop login` before overwriting stored credentials (with `--no-verify` for offline setup), enforced HTTPS or loopback-only Cloud endpoints, bound saved tokens to their saved origin (defaulting legacy credentials to `https://dislop.com`), disabled automatic HTTP redirects (`redirect: "error"`) on login and review calls, and updated `dislop doctor` to report unverified offline credentials accurately. Added character-aware chunking (`maxInputChars: 11000`, splitting oversized single paragraphs across sentences), forwarded structured `segments`, `readonlyContext`, `docLang`, `reportLang`, `modality`, `genre`, `packs`, `voiceProfile`, and `globalToneAnchor` in `dislop.review-request/1`, and fixed Cloud/BYOK chunk failure diagnostics so completed chunks are kept without blaming Ollama.
- **Leading Chatbot Wrapper Prefix Handling (`packs/en/core/artifact-qa`, `packs/zh/core/artifact-qa`)**: Added prefix-only safe-delete detection for leading assistant wrappers followed by real copy, while downgrading fact-bearing prefixes (numbers, dates, units, or URLs) to `fixSafety: "manual"` so `dislop fix --auto` never deletes protected facts.
- **Cloud Workbench Visual Review, Race Guards & i18n (`site/`)**: Wired uploaded PNG/JPEG/WebP images (`<= 2 MiB`) to Cloud Visual Review (`/api/v1/visual/review`), forwarded active `pack` and `register` on Office Cloud actions, guarded in-flight Cloud/Voice/Hub requests against account switching and logout, prevented nested `mark-error` spans from being hidden inside wider `mark-warn` spans, updated JSON-LD PAYGO offer copy to 800 credits, fixed `"1 lines"` pluralization, and completed Chinese `aria-label`, `placeholder`, meter, and demo `alt` translations on `/zh/`.

## [1.3.1] - 2026-12-03

### Added
- **Chinese Core Prose Wave-2 Compression & Metaphor Checks (`packs/zh/core/prose`)**: Added two high-restraint deterministic `Suggestion` rules in `packs/zh/core/prose/scripts/index.mjs` (`telegraphic-verb-shorthand` for agentic shorthand phrases and `>= 3` distinct compressed-verb clusters per paragraph; `performative-verb-metaphor` for violent physical verbs applied to abstract engineering or business nouns) plus matching second-order regression checks in `verifyFix()`. Added the corresponding semantic rule `telegraphic-verb-compression` in `packs/zh/core/prose/prompts/rules.md`, explicitly protecting ordinary single-character verbs and warning against bureaucratic over-correction.
- **Benchmark & Research Radar Coverage (`benchmarks/`, `docs/research/anti-slop-radar-index.json`)**: Added 2 Wave-2 Chinese slop samples and 2 hard-negative clean controls (ordinary single-character verbs, physical actions, FSM terminology, and quoted negative specimens) to `active-multimodal-v3.json` (123 samples, `0.0%` Clean FPR, `100%` Track A2 Recall), and indexed `w568w/stop-slop-cn` and `syydaniel/renwei` under `prose-zh` in the anti-slop research radar.

## [1.3.0] - 2026-12-02

### Added
- **English Short-Form Social Post Genre Pack (`packs/en/genre/social-post`, 17th built-in pack)**: Added opt-in `--genre social-post` for X, LinkedIn, and Threads copy. Deterministic rules (`no-just-staccato`, `arrow-bullet-pitch`, `staccato-punch-pair`, `two-sentence-antithesis`, `label-colon-line`, and `brochure-hook-closer`) were stress-tested offline against 690 real human posts across 74 accounts (`0/690` false positives) while raising deterministic recall on short-form AI drafts from `0.84%` to `19.50%`. Semantic prompt rules add `performative-casual-overcorrection`, `engagement-bait-hook`, and `corporate-hype-wrapper`.
- **Deterministic Candidate Verifier & Best-of-N Gate Reranker (`dislop/sdk`, `src/kernel/candidate-verifier.mjs`)**: Exported `evaluateCandidate`, `selectBestCandidate`, and `verifyDocumentRevision` from `dislop/sdk` so coding/writing agents, cloud workbenches, and ReST/RLVR post-training pipelines can score and rank multiple candidate drafts against deterministic Pack checks plus the Fact/Polarity/Second-Order-Slop Gate with zero external dependencies.
- **Voice Stylometric Anchors (`src/kernel/voice-profile.mjs`)**: Added deterministic `lowercaseStartRatio` and `multilineBreakRatio` metrics to `dislop.voice/1` (`sentenceStats`) so `dislop voice` preserves an author's genuine lowercase style while helping semantic rules distinguish authentic lowercase voice from synthetic casual over-correction.
- **Benchmark & Research Radar Expansion (`benchmarks/`, `docs/research/anti-slop-radar-index.json`)**: Added English `social-post` slop and clean human controls (including a lowercase founder post control) to `active-multimodal-v3.json` (119 samples, 0.0% Clean FPR) and indexed `poseljacob/Inkling-2-Mini-tweet-v5` in the anti-slop research radar.

## [1.2.1] - 2026-12-02

### Changed
- **End-of-Turn `Stop` Hook Default & Opt-In Positioning (`src/commands/init.mjs`, `src/commands/hook.mjs`, `src/cli-main.mjs`)**: Changed `dislop init --hooks [claude|codex|cursor]` to default to `--mode stop` (`Stop` for Claude Code and Codex, `stop` for Cursor) instead of per-edit `PostToolUse` hooks, keeping `--mode post-tool` as an explicit opt-in and validating `--mode` strictly against `stop|post-tool`. Generated hook configs now invoke `npx --yes dislop hook` so hosts without a global install never exit `127`. Moved hooks out of Quick Start in `README.md`, `README.zh-CN.md`, `SKILL.md`, and `site/`, keeping standard workflows focused on `dislop check`, `SKILL.md`, and CI.
- **Cursor `stop` Contract & Loop Protection (`src/commands/hook.mjs`)**: Added `Stop` / `stop` event scanning bounded to recently modified deliverables (`mtime < 60s`, `<= 15ms`, `<= 1000` entries, respecting `.dislop.json` `ignore` via `fs.realpathSync`), immediate exit `0` loop guards (`stop_hook_active === true`, `loop_count > 0`, `status: "aborted"`), and Cursor `stop` JSON `{"followup_message": "..."}` output on `stdout` (`exit 0`) while keeping Claude Code and Codex `Stop` feedback on `stderr` (`exit 2`). Preserved backwards compatibility for `PostToolUse` invocations.

### Added
- **PyPI Thin Node.js Launcher & OIDC Release Job (`packaging/pypi/`, `.github/workflows/release.yml`)**: Added a zero-dependency pure-Python (`>= 3.9`) PyPI package (`dislop` and `dislop-mcp`) that verifies Node.js `>= 20`, uses positive Node.js binary detection (skipping Python wrappers and `pyenv`/`asdf`/`mise` shims cleanly), delegates via POSIX `os.execvpe` (preventing orphaned `dislop-mcp` processes on `SIGTERM`) or direct Node/JS invocation on Windows, bundles the Apache-2.0 `LICENSE` in both wheel and sdist, and publishes automatically via PyPI OIDC Trusted Publishing (`skip-existing: true`) in `release.yml`.

## [1.2.0] - 2026-12-02

### Added
- **3-Level Modular Pack Hierarchy & Multi-Axis Selectors (`packs/<scope-or-lang>/<core|modality|genre>/<name>`)**: Reorganized built-in packs into `core`, `modality`, and opt-in `genre` categories (16 built-in packs total), adding `en/genre/tech-doc`, `en/genre/essay`, `zh/genre/tech-doc`, `zh/genre/essay`, and `zh/genre/wechat-im` for Chinese IM and WorkChat copy. Added `--doc-lang`, `--report-lang`, `--modality`, `--genre`, and `dislop packs show <name>` across CLI, `.dislop.json` overrides, GitHub Action inputs, and local stdio MCP tools.
- **PDF, HTML & OOXML Parser Upgrades (`src/kernel/ooxml-binary.mjs`, `src/kernel/document-model.mjs`)**: Added Chrome/Playwright PDF glyph de-spacing (`normalizePdfGlyphSpacing`), portrait-vs-landscape PDF modality routing (`document` vs `slide-deck`), indirect `/Contents` / `/Annots` / `/Length` resolution, incremental trailer and `/XRef` `/Root` selection, stream decode error reporting, and PDF export hygiene rules (`pdf-external-file-action`, `pdf-mojibake-or-tofu`, `pdf-type3-font`, `pdf-generic-metadata-leak`, `pdf-trailing-orphan-page`). Added leaf `<section>` / mixed `<div>` / `<main>` / `<article>` prose extraction, `<script type="application/json">` and bilingual `data-en` / `data-zh` extraction with bilingual auto-language detection, `lowCoverageWarning` on JS-hydrated shells, exact 1-based line numbers on web UI signals, and 4 zero-browser web UI rules (`fake-form-submit`, `placeholder-media-src`, `gradient-text-headline`, `eyebrow-kicker-spam`). Added PPTX speaker notes (`[S{n}-N{i}]`), stock placeholder and rotated/grouped EMU shape-bounds checks, and DOCX headers, footers, footnotes, `Code` style tagging, broken field checks, and raw Markdown table/fence detection.
- **Agent Hooks, CI Reporters & Fact Gate Protections (`src/commands/hook.mjs`, `src/commands/init.mjs`, `src/runners/reporters.mjs`, `src/kernel/fact-gate.mjs`)**: Added `dislop hook` (`Write`/`Edit`/`MultiEdit`/`Bash` post-tool verification with read-only command filtering and bounded recent-file scans) and `dislop init --hooks [claude|codex|cursor]` (non-destructive JSON merge). Added `--format github` workflow annotations, `--report-unused-ignores`, `--no-ignore` with explicit ignored-file stderr notices, backwards-compatible `--lang` alias, empty SARIF 2.1.0 envelopes with percent-encoded URIs, stdin `--format diff`, and in-memory MCP `dislop_check`. Extended Fact Gate with boundary-checked semver, file path, code identifier, CLI flag, HTML `href`/`src` and `mailto:`, signed `(number, unit)` pair, and Chinese trend/negation/bound-qualifier protections.
- **Standalone Claude & Tencent WorkBuddy / CodeBuddy Plugin Bundles (`integrations/claude/`, `integrations/workbuddy/`, `.codebuddy-plugin/`)**: Added self-contained plugin manifests and Chinese reference cards alongside root multi-client manifests.

### Fixed
- **Zero-FP & Safe-Delete Hardening**: Anchored `en/core/artifact-qa/chatbot-artifact` and `zh/core/prose/hollow-transition` safe-delete rules strictly to context-free zero-information wrappers so operational sentences and substantive claims are never auto-deleted. Preserved original `<a:p>` ordinals on PPTX speaker notes with `<p:ph type="sldNum"/>`, verified `originalQuote` before mutating OOXML XML, and protected `<w:bookmarkStart>` / `<w:bookmarkEnd>` and comment range nodes during DOCX patching. Fixed `local-path-leak` URL and inline-code false positives, exempted interactive `href="#"` controls and `hidden` disabled buttons, calibrated `slide-word-wall` CJK thresholds, stripped UTF-8 BOM before YAML frontmatter parsing, enforced strict ZIP CRC32/length/bounds checks, and added quote/brace-aware HTML/JSX tag and attribute parsing.

### Changed
- **Plain-Voice README & Docs Rewrite (`README.md`, `README.zh-CN.md`, `PRODUCT.md`, `skills/`)**: Rewrote both English and Chinese READMEs in plain engineering prose with verified `--no-llm` sample outputs, updated pack counts to 16, and expanded the offline multimodal benchmark dataset from 86 to 115 samples (`benchmarks/REPORT.md`).

## [1.1.4] - 2026-11-30

### Added
- **Native Antigravity Plugin Bundle & Multi-Client OAuth 2.1 Alignment (`.antigravity-plugin/plugin.json`, `mcp_config.json`)**: Added native Google Antigravity plugin metadata (`displayName`, `logo`, 3 starter `suggestedPrompts`, and `mcp_config.json`) alongside Claude Code, OpenAI Codex, Cursor, and Gemini CLI manifests. Pointed plugin remote MCP configs (`mcp_config.json`, `mcp.json`, `.mcp.json`, `gemini-extension.json`) to `https://dislop.com/mcp/oauth` for immediate OAuth 2.1 PKCE sign-in discovery while preserving `https://dislop.com/mcp` for keyless deterministic checks.

### Fixed
- **Agent Plugins 1.0 MCP Transport & Icon Parity (`mcp.json`, `plugin.json`, `.claude-plugin/plugin.json`)**: Updated `mcp.json` transport from `"http"` to `"streamable-http"` so strict Agent Plugins 1.0 and Antigravity validators load the remote MCP server without error, added `icon` to `.claude-plugin/plugin.json`, and aligned `extensions.com.openai.interface` in root `plugin.json` with `.codex-plugin/plugin.json`.

### Changed
- **One-Line Plugin Installation Docs (`README.md`, `README.zh-CN.md`, `llms-install.md`)**: Documented direct CLI and marketplace plugin install commands for Antigravity, Claude Code (`/plugin install dislop --marketplace dislop-ai/dislop`), Codex, and Gemini CLI.

## [1.1.3] - 2026-11-30

### Fixed
- **Strict Local MCP Tool Validation (`src/mcp/stdio-server.mjs`)**: Added `additionalProperties: false` to all 4 local stdio MCP tool schemas (`dislop_check`, `dislop_verify`, `dislop_fix_safe`, `dislop_packs`). Enforced pre-execution checks for required fields, argument types, enums, and unknown keys (preventing cloud-style `before`/`after` silent passes in `dislop_verify`, accidental writes on misspelled `dry_run` or string `"false"` in `dislop_fix_safe`, and combined `filePath`/`text` or invalid `format` in `dislop_check`), and guarded malformed `params` or non-string tool names with JSON-RPC `-32602` (`-32601` for unknown tools).
- **Web UI Precision Guards & `{ priority }` Rule Overrides (`src/kernel/document-model.mjs`, `src/kernel/pipeline.mjs`)**: Stripped CSS comments in `.css` files and `<style>` blocks before UI signal extraction; narrowed `neon-ai-gradient` to genuine purple/indigo/violet-to-pink/fuchsia/cyan contrast stops; required orb layout co-occurrence (`position: absolute|fixed`, `pointer-events: none`, pill/circle radius, or low opacity) for CSS `filter: blur(>=40px)` in `glow-blob-backdrop`; exempted table cells (`<td>`/`<th>`) and `role="status"` / `data-status` badges from `pill-badge-soup`; exempted sticky/fixed bars and overlay surfaces (`<dialog>`, `role="dialog|menu|tooltip"`, `.modal`/`.drawer`/`.popover`/`.dropdown`/`.sticky`) from `glassmorphism-overuse`; and honored object `{ priority }` alongside `severity` and `level` in `rules` overrides.

### Changed
- **Design-System-Aligned Web UI Guidance (`packs/common/web-ui/scripts/index.mjs`, `skills/deslop-web-ui/SKILL.md`, `skills/dislop/references/web-ui*.md`)**: Updated visual heuristic rewrite prompts and bilingual skill reference cards to respect existing design tokens, warn against passing `--pack web-ui` alone (which drops default `common/artifact-qa` dead-link checks), document per-directory `.dislop.json` `overrides`, and distinguish standalone posters and architecture diagrams from slide decks and web UI chrome.

## [1.1.2] - 2026-11-28

### Fixed
- **Override `artifact-qa` Parity (`src/kernel/pack-loader.mjs`, `src/kernel/pipeline.mjs`)**: Per-glob `overrides` that set `packs` now keep the matching `en/artifact-qa` or `zh/artifact-qa` pack alongside `common/artifact-qa`, while explicit `--pack` on the CLI takes precedence over override `packs` (any configured `extraPacks` still append). Repos using `packs` in `overrides` can opt out per rule under `rules` (for example, `"en/artifact-qa/chatbot-artifact": "off"`).
- **`.dislop/` Discovery Exclusion (`src/kernel/file-discovery.mjs`)**: Parent-directory scans (`dislop check .`), parent globs, `--changed`, and `--since` now skip `.dislop/` directories so project `*.pack.md` files are not linted as prose; pass `.dislop/<file>.pack.md` directly or run `dislop packs lint <file.pack.md>` to check them.
- **Attribute-Aware Disabled-Button Check (`src/kernel/document-model.mjs`)**: `common/web-ui/unexplained-disabled-button` now matches genuine `disabled` attributes only—ignoring Tailwind `disabled:` variants, `aria-disabled`, Angular `[disabled]`, Alpine `:disabled`, `disabled` class tokens, JSX `disabled={expr}` bindings, HTML inline click handlers, and `data-*` attributes wired in `<script>`. Static `<button disabled>` and `disabled={true}` without `title`, `aria-label`, `aria-describedby`, or loading labels remain flagged.
- **Status-Glyph & Table-Cell Immunity in `emoji-feature-grid`**: `en/web-ui` and `zh/web-ui` now skip `table-cell` segments and standard UI checklist/warning glyphs (`\u2713`–`\u2718`, `\u26A0`, `\u2610`–`\u2612`) while continuing to catch decorative emoji clusters.
- **Clean `local-path-leak` Quote Boundaries**: `common/artifact-qa/local-path-leak` now stops before trailing backticks, sentence punctuation, and full-width CJK punctuation.
- **Inline-Code Bold Labels in `en/prose/bold-lead-list-wall`**: Exempted list items whose bold prefix label contains inline code or a `--flag`.

### Added
- **Project Config Visibility in `dislop doctor`**: Added `overridesCount`, `declarativeRulesCount`, and `extraPacks` to both text and `--json` diagnostic output.
- **Browser Demo Trailer Generator (`scripts/demo-trailer/`)**: Added a zero-dependency Canvas 2D + WebCodecs 1080p MP4 trailer renderer for repository showcase assets (excluded from the npm package).

## [1.1.1] - 2026-11-26

### Added
- **GitHub Action `fail-on` & `since` Inputs (`action.yml`)**: Exposed `fail-on` (`none`, `error`, `warning`) and `since` (Git revision diff gating) directly in the composite action alongside `paths`, `pack`, `level`, `format`, `lang`, and `sarif-file`.

### Changed
- **Website, Guides, Discovery Endpoints & Open Graph Cards Aligned with `v1.1.x`**: Updated `site/` (`dislop.com` and `dislop.com/zh/`), bilingual guides (`content/guides/`), Agent discovery documents (`llms.txt`, `llms-full.txt`, `.well-known/*`, `catalog.json`), Skill mirrors (`site/tools/*`), and rendered `assets/og-card*.png` previews to reflect the `v1.1.1` Node.js Micro-Kernel Linter (`11` modular Packs, Dual-Track `Defect` vs. `Suggestion` CI gates, `.dislop.json` `overrides`, `.dislop/rules.json`, `dislop packs lint`, `dislop verify`, and 3-Tier local-first routing), removing retired PyPI/`uvx` and `v0.9.1` instructions.

## [1.1.0] - 2026-11-26

### Added
- **Linter Configuration, Overrides, Declarative Rules & Git Workflows**: Added walk-up `.dislop.json` resolution bounded by `.git`, per-glob `overrides`, `extraPacks`, rule toggles (`rules`), declarative project regex/term rules (`.dislop/rules.json`), `--fail-on <none|error|warning>`, stdin auditing (`dislop check - --stdin-filename <name>`), and git-changed file discovery (`dislop check --changed` / `--since <ref>`).
- **Shared Pack Linter CLI (`dislop packs lint <path>`)**: Extracted reusable static security and manifest validation into `src/kernel/pack-validator.mjs` so contributors and agents can lint `.pack.md` files and pack directories before PR submission (`Exit 0` clean, `1` violations, `2` missing path).
- **Extended Artifact QA & Fact Gate Guards**: Added PDF `/URI` annotation link extraction, `common/artifact-qa/local-path-leak` (catching concrete user home/file paths while ignoring `/Users/<name>/` placeholders and `~/`), verb/guarantee/bound polarity reversal detection, fabricated currency/percentage blocking, and swapped `Label: <num>` metric guards in `verifyDocumentRevision`.
- **Opt-In Local Dev Worklog & Reflection (`dislop worklog`)**: Added an off-by-default, CI-suppressed local telemetry and reflection subsystem (`status`, `list`, `show`, `stats`, `reflect`, `clear`) with `metadata` (hash-only), `redacted`, and `local-full` privacy tiers (`0700`/`0600` permissions, secret/path scrubbing, and rolling retention) to surface high-skip rules, manual edit hotspots, and Fact Gate downgrades without network uploads.

### Changed
- **Skill References, Voice Schema & Pack Refinements**: Aligned `skills/dislop/references/*.md`, `docs/brand-and-voice-guide*.md`, `docs/brand/voice.json`, and `assets/*.svg` (`data-dislop-ignore` on specimen text) with `v1.1.0` Dual-Track rule IDs, tightened `en/artifact-qa` wrapper matching (`Here it is`) and `en/prose` bold-list wall resets, and honored `config.ignore` in `dislop voice extract`.

### Security
- **Untrusted Repo Config & Pack Origin Hardening**: Restricted shared `.dislop.json` to an audited key allowlist (`off|local` routing only), blocked `providers`/`activeProvider`/`approvedHosts`/`worklog`/`voice.cachePath` from project configs, confined `voice.referenceFiles` and project `.pack.md` paths inside the project root, rejected git-tracked `.dislop.local.json`, enforced `packOrigin` sandboxing (`project` and `mcp` cannot execute JS/MJS packs or resolve npm packages), honored `ignore` on explicit targets, and closed BYOK consent bypasses.
- **LLM/OOXML Safety & Release CI Parity**: Hardened `<established_tone_anchor>` isolation and LLM output field clamping (`<= 320` chars), avoided collapsing OOXML hyperlinks or mixed-style paragraphs during patching, added accurate per-item auto-fix accounting, skipped voice extraction under `--no-llm`, added `DISLOP_TEST_MODE=1` network fuse, and fixed `.github/workflows/release.yml` ESM manifest checks.

## [1.0.1] - 2026-11-26

### Changed
- **PDF & Multi-Modal Real-Deliverable Hardening**: Extended the zero-dependency PDF parser with `ASCII85Decode` / `ASCIIHexDecode` filter chains and recursive `/Subtype /Form` XObject (`/Do`) expansion; exempted `#` table-header tokens in `raw-markdown-leak` and script-wired or loading-state `<button disabled>` controls in UI checks; raised Chinese `bold-lead-list-wall` restraint to skip concrete numeric/quoted domain lists.
- **Provider Routing & Release Automation**: Added `--model <name>` CLI override, built-in `--provider <openai|anthropic|gemini>` ambient key resolution without `config.json`, updated default Gemini model to `gemini-3.8-flash` with `MAX_TOKENS` guard, added Official Cloud `dislop.findings/1` adaptation, expanded `dislop-bench v3` to 86 multimodal samples, and trimmed `server.json` description (`<= 100` chars) with `workflow_dispatch` MCP Registry publish support.

## [1.0.0] - 2026-11-26

### Added
- **Single-Stack Node.js Micro-Kernel & `dislop/sdk`**: Consolidated `dislop` onto a zero-dependency Node.js (`>= 20.0.0`, ESM) 7-step micro-kernel (`src/kernel/`) with stage-gated lazy loading (`pack.json` admission -> `scripts/` deterministic checks -> `prompts/` LLM rules on demand) and programmatic `definePack()` / `definePackScripts()` / `.pack.md` support.
- **11 Separated Multi-Level Packs (`packs/{common,en,zh}/{artifact-qa,prose,web-ui,slide-deck}/`)**: Strictly single-language separated deterministic scripts and Markdown prompt rules covering objective delivery `Defect`s and high-restraint editorial `Suggestion`s.
- **3-Tier Local-First LLM Routing, Interactive Hunk Loop & Fact Gate**: Added paragraph-aligned `[P{i}-S{j}|L{n}]` addressing, sliding-window `[CTX-P{k}]` overlap, Pass 1/Pass 2 destructive ablation prompting, prompt-injection boundary isolation, Dual Post-LLM Fact & Anti-Injection Gate (preserving numbers, units, URLs, code spans, proper nouns, Chinese quantities, direction pairs, and negation polarities), interactive `git add -p` TTY review (`y/n/e/p/a/A/s/u/q`), lossless `.docx`/`.pptx` coordinate patching, and local stdio MCP (`dislop-mcp`).
- **Pack Supply-Chain Security Scanner & `dislop-bench v3`**: Added `scripts/verify-packs-security.mjs` (`npm run check:security`) and `scripts/run-benchmark.mjs` (`benchmarks/datasets/*-v3.json`) validating multi-modal HTML/PDF/OOXML parsing, zero-FP CI gating, mock-LLM security clamping, and Fact Gate retention.

### Changed
- **Hardened Parsers & Manifest Parity**: Upgraded zero-dependency PDF decoding (`FlateDecode`, `/ObjStm`, `/ToUnicode` CMaps, `TJ`, `/ActualText`, monospace exemption), nested HTML/JSX/SVG prose extraction with `data-dislop-ignore` / `dislop-quote` exemptions, Markdown pipe-table & angle-bracket link support, PPTX hidden-slide skipping, and `v1.0.0` MCP/plugin/GitHub Action & npm OIDC release workflows.

## [0.9.1] - 2026-11-24

### Added
- **Agent discovery & install manifests**: Added `context7.json` (indexing config + 5 agent rules), `llms-install.md` (install guide for Cline, Roo Code, Cursor, Claude Code, Codex, Antigravity, and Gemini CLI), `glama.json` + `.well-known/glama.json`, and `assets/logo-400.png`.
- **Web agent auto-discovery & guides**: Added `/.well-known/api-catalog`, `/.well-known/ai-catalog.json`, `/.well-known/agent-skills/index.json`, `/auth.md`, progressive WebMCP `dislop_check_draft`, and the bilingual `anti-slop-skill-benchmark` guide.

### Changed
- **Local stdio MCP annotations & schema parity**: Added `annotations` (`readOnlyHint`, `idempotentHint`, `destructiveHint`, `openWorldHint`) and missing parameter descriptions across all 6 offline tools in `bin/dislop.mjs` and `src/dislop/mcp_server.py`.
- **Registry & package discoverability**: Expanded npm and PyPI search keywords (`deslop`, `ai-writing`, `slides`, `web-ui`, `cline`, `windsurf`, `claude`, `mcp-server`), added the SVG icon to `server.json`, removed external fetch instructions from `skills/dislop/SKILL.md`, and aligned `PRODUCT.md`, `ROADMAP*.md`, `AGENTS.md`, `CONTRIBUTING.md`, and docs around the interface contract.

## [0.9.0] - 2026-11-24

### Changed
- **Global English-first documentation & storefront alignment**: Aligned `PRODUCT.md`, `AGENTS.md`, `ROADMAP*.md`, `docs/architecture*.md`, the GitHub organization profile, Issues/Discussions, and `@dislop_ai` around the single-domain `dislop.com/` (native English `x-default`) and `dislop.com/zh/` (native Chinese) layout (`183` static HTML routes, `/feed.xml` + `/zh/feed.xml`, and `301` redirects on legacy `/en/*`).
- **Account Hub, dual-market sign-in & Stripe Payment Links integration**: Connected the web workbench and Official Cloud MCP (`https://dislop.com/mcp`) to the 5-tab Account Hub, locale-matched sign-in order (`Google`/`GitHub` OAuth first on `/`; 6-digit email OTP and magic link first on `/zh/`), 2-trial Office capability gate, and `Pro` / `PAYGO` / `Team` checkout links.
- **Milestone consolidation across 5 Agent Skills, interactive apply & 30-task ecosystem benchmark**: Consolidated the `skills/` bundle (`dislop`, `deslop-docs`, `deslop-slides-docx`, `deslop-web-ui`, and `deslop-verify`), CLI selective review apply (`review --interactive-apply`, `apply`), zero-chrome `20fps` v2 demos, and the 30-task 4-skill benchmark (`benchmarks/ECOSYSTEM-BENCHMARK*.md`) into the `v0.9.0` baseline.

## [0.8.4] - 2026-11-24

### Changed
- **Native English root (`dislop.com/`) and full interactive `/zh/`**: Switched `site/index.html` at `/` (`x-default`) to native English with `assets/og-card.png`, compiled the full interactive Chinese workbench and guide/rule directories under `/zh/` (`assets/og-card-zh.png`), emitted script-free redirect stubs for legacy `/en/*` and `/rules/zh-*/` routes, and preserved URL query parameters and hash fragments across language switches.
- **English-default CLI output & narrowed SaaS prose rules**: Defaulted `bin/dislop.mjs` and `src/dislop/cli.py` diagnostic output to English (`--lang en`, with `--lang zh` available explicitly) and refined `en-throat-clearing-opener`, `en-cliche-lexicon`, and `staccato-slogan-run` across `packs/business-brief/pack.json`, `src/core.mjs`, and `src/dislop/engine.py` to catch SaaS README hype while avoiding false positives on conditional instructions, literal physical directions, and Markdown badge rows.
- **Zero-chrome demo suite & crisp Open Graph / banner SVGs**: Re-rendered all 12 bilingual `20fps` GIF/WebP product demos (`assets/demos/*-v2.*`) without bottom progress bars, player buttons, duration pills, or modal lightboxes (keeping WCAG 2.2.2 click-to-pause and `prefers-reduced-motion` static posters), and simplified `assets/og-card*.{svg,png}`, `assets/banner-*.svg`, and `docs/{brand-and-voice-guide,design-system,gif-production-guide}*.md`.

## [0.8.3] - 2026-11-24

### Added
- **Interactive review apply (`review --interactive-apply`, `apply`)**: Added `review --interactive-apply` and `apply --review-file … --source-file …` to the Node and Python CLIs so the Vim picker and saved JSON reviews can apply selective edits to UTF-8 source files while verifying numeric retention.
- **Adopted voice profile (`docs/brand/voice.json` `v1.0.0`) & offline benchmark rescorer**: Promoted `dislop.voice/1` to `v1.0.0` (`adopted`) with `persona`, `terminology`, and `automationDocket` guards ("Specimen Slip + Zero-Glue 3-Slot Docket"), and added `--rescore-saved` to `scripts/run_ecosystem_benchmark.mjs`.

### Fixed
- **`verifyRevision` qualifier, hyphenated-unit, and duplicate-fact parity**: Added `inside` (`inside 5 seconds`) to `max_inc`, normalized hyphenated English compound units (`3600-second`), and treated deduplicated identical `(canonical, qualifier)` facts (`40-million-row`) as preserved across `src/core.mjs` and `src/dislop/engine.py`, eliminating all three English false alarms in the 30-task ecosystem benchmark (`benchmarks/ECOSYSTEM-BENCHMARK*.md`).
- **Expanded `chatbot-artifact` wrapper detection**: Added `"Certainly! Here it is:"`, `"Here's a polished version of..."`, and equivalent localized Chinese assistant closing wrappers to `packs/core/pack.json` with Node/Python parity tests.
- **Ink-stage Open Graph cards & repository banners**: Refreshed `assets/og-card*.{svg,png}` and `assets/banner-*.svg` around the Charcoal Ink Stage (`#14171A`), canonical `logo.svg` *dele* geometry, and verified palette tokens (`--mark-ok`, `--mark-error-wash`, `--mark-warn-wash`).

## [0.8.2] - 2026-11-23

### Added
- **Focused `skills.sh` sub-skills under `skills/`**: Added four task-scoped, pure-Markdown skills alongside `skills/dislop/SKILL.md` (`deslop-docs`, `deslop-slides-docx`, `deslop-web-ui`, and `deslop-verify`) so `npx skills add dislop-ai/dislop` exposes both the full reference skill and standalone document, slide/OOXML, web UI, and rewrite-verification skills without bundled scripts or network calls.

## [0.8.1] - 2026-11-23

### Fixed
- **Strict YAML `SKILL.md` frontmatter**: Quoted the `description` value in `skills/dislop/SKILL.md` so `npx skills add` parses the skill cleanly under strict YAML rules, and stripped optional surrounding quotes when generating `.well-known/agent-skills/index.json` and running skill benchmarks.

## [0.8.0] - 2026-11-23

### Added
- **Scenario-aware anti-slop strategies (`--register`, `getScenarioStrategy`)**: Tailored cleanup, protection rules, and over-editing guardrails per writing scenario (`technical`, `official`, `argumentative`, `narrative`, `casual`, `marketing`, `deck-ui`) across `src/core.mjs`, `src/dislop/engine.py`, `dislop check/verify/review/deslop`, local stdio & hosted Cloud MCP, `skills/dislop/SKILL.md`, and the `dislop.com` workbench (`#register-select` + live strategy banner).
- **Opt-in BYOK `dislop review` & zero-network `dislop doctor`**: Added zero-dependency BYOK review clients (`src/review-client.mjs`, `src/dislop/review_client.py`) supporting OpenAI, Gemini, OpenRouter, custom endpoints, and loopback local servers with explicit `--yes` / `DISLOP_ALLOW_REMOTE=1` consent, `.dislop.local.json` `forbid` enforcement, quote grounding, and fact-invention filtering, plus `dislop doctor` to inspect CLI/Skill/MCP readiness offline.
- **Structured revisions, `--format agent`, & strict CLI ergonomics**: Added per-finding `confidence` and `revision` (`kind`, `scope`, `instruction`, `keep`, `avoid`), `--rule`, `--deep`, `-q/--quiet`, `--changed` disambiguation, unknown-flag spelling suggestions, `.gitignore` automation in `dislop init`, and compact deterministic `--format agent` output in Node and Python.
- **Bilingual static site, rule encyclopedia & GIF v2 visual suite**: Added static rule encyclopedia pages (`/rules/<id>/` and `/en/rules/<id>/`), 6 bilingual guides (`/guides/`, `/en/guides/`), offline workbench shareable links (`#share=v1.*`), direct `#try=<ruleId>` deep-links, GitHub slop-sample issue template, zero-dependency GIF87a/GIF89a LZW inspection, and 12 audited demo GIFs/WebPs/posters (`assets/demos/*-v2.*`).

### Changed
- **Scenario calibration & anti-degradation guardrails**: Skipped `template-skeleton-echo` and `cadence-flattened` on structured `technical`/`official` specs, downgraded `template-skeleton-echo` to `info` for `casual` notes and `low-burstiness-vapor` to `info` for `official` notices, added deterministic `register-drift` detection in `verifyRevisionBundle`, and tightened `chatbot-artifact`, `zh-bureaucratic-padding`, `unsourced-attribution`, `semicolon-tricolon`, and `literary-negation-pivot`.
- **Direct rule documentation links & Python speedup**: Pointed SARIF `helpUri`, `catalog` `anchorUrl`, and `--format github` annotations directly to `/rules/<id>/` or `/en/rules/<id>/`, and cached compiled rule regexes in `src/dislop/engine.py`.

## [0.7.1] - 2026-11-22

### Fixed

- **MCP Registry CI & status check**: Updated `.github/workflows/release.yml` to fetch the latest `mcp-publisher` release for Official MCP Registry OIDC audience compatibility, and updated `scripts/release.mjs --status` to query the Registry `v0.1` `versions/latest` endpoint.
- **npm OIDC Trusted Publishing & DCO**: Configured `publish-npm` in `.github/workflows/release.yml` for GitHub Actions OIDC Trusted Publishing with provenance and added DCO sign-off (`-s`) to automated release commits in `scripts/release.mjs`.

## [0.7.0] - 2026-11-22

### Changed

- **Three-layer product form alignment (`PRODUCT.md`)**: Clarified `dislop` into three non-overlapping layers: (1) an open-source pure-Markdown `Skill` (`skills/dislop/`, zero bundled scripts), (2) an open-source zero-dependency local `CLI` & editor plugins for fast deterministic checks in terminals, hooks, and CI, and (3) Official Cloud MCP (`https://dislop.com/mcp`) & Web Workbench for sign-in-gated multi-model genre review (`dislop_review` returning structured diagnostics for local agents to revise in project context).
- **Official Cloud MCP manifest consolidation**: Pointed `.mcp.json`, `mcp.json`, `gemini-extension.json`, `integrations/antigravity/mcp_config.json`, `server.json`, and the VS Code / Open VSX extension (`McpHttpServerDefinition`) cleanly to Official Cloud MCP (`https://dislop.com/mcp`), while keeping existing offline code intact until held-out evaluation completes.
- **Honest CLI zero-finding output**: Updated Node and Python CLI zero-hit text output from `dislop: ok` to `dislop: no known patterns found` (and its localized Chinese message under `--lang zh`).
- **Contributor licensing & service notice (`CONTRIBUTING.md`)**: Added DCO sign-off (`git commit -s`) and explicit Apache-2.0 / official-service naming notice.

## [0.6.2] - 2026-11-22

### Added

- **Canonical Bilingual Product Brief (`PRODUCT.md`)**:
  - Defined positioning ("Linter for AI Slop."), three-stage audience rollout (coding agents, office agents, and everyone shipping AI-assisted work), three core selling points, and the bilingual one-sentence pitch as the single source of truth across docs and manifests.
  - Published the brief as a static agent endpoint (`/methodology/product-brief.md`) linked from `/llms.txt` and the `/methodology/index.md` catalog.
- **Bilingual Demo GIF & Poster Suite (`assets/demos/`)**:
  - Added 8 rendered demo GIFs and poster PNGs (`cli-check`, `workbench-live`, `ui-slop`, `proof-cycle` in Chinese and English) with reproducible capture scripts under `scripts/media/`.

### Changed

- **Cross-Surface Positioning & Manifest Alignment (`site/`, `scripts/sync_manifests.mjs`)**:
  - Aligned `README.md`, `README.zh-CN.md`, CLI help, VS Code / Herdr / Claude / Codex / Cursor / Gemini / Antigravity manifests, SVG banners, and `og-card` graphics with `PRODUCT.md` copy and current `npx --yes dislop` / `uvx dislop` commands.
  - Updated the `dislop.com` workbench and copy to present offline CLI/plugin privacy alongside optional Local vs. Cloud MCP switching in the browser.

### Fixed

- **Python 3.10 / 3.11 Compatibility & CI Matrix**:
  - Replaced nested same-quote f-strings in `src/dislop/engine.py` that failed with `SyntaxError` below Python 3.12 (`requires-python >=3.10`), and added a `python-compat` matrix job (Python 3.10 and 3.x) in `.github/workflows/ci.yml`.
- **Deterministic Probe & Exemplar Fixes**:
  - Exempted Markdown links from `unfilled-placeholder` across JS and Python cores, added Chinese and unprefixed greeting coverage to `chatbot-artifact`, and removed ungrounded numbers from the `eng-pr-diff-parrot` exemplar.
- **CI Release & Status Verification**:
  - Cleared `NODE_AUTH_TOKEN` and `NPM_CONFIG_USERCONFIG` before npm OIDC publishing in `.github/workflows/release.yml`, and updated `release:status` repository description checks to match `Linter for AI Slop`.

## [0.6.1] - 2026-11-22

### Added

- **Public Registry Onboarding & Official MCP Registry Listing**:
  - Published `dislop` live on **npm** (`https://www.npmjs.com/package/dislop`), **PyPI** (`https://pypi.org/project/dislop/`), and the **Official MCP Registry** (`io.github.dislop-ai/dislop` on `registry.modelcontextprotocol.io`, exposing both local `npx`/`uvx` `stdio` packages and hosted `https://dislop.com/mcp` `streamable-http`).
  - Switched default install snippets, VS Code / Cursor 1-click MCP deeplinks, `SKILL.md`, and `.mcp.json` / `mcp.json` manifests to fast public registry coordinates (`npx --yes dislop`, `uvx dislop`, `npm install -g dislop`, `pip install dislop`).
- **Editor & Multi-Agent Fleet Integrations (`integrations/` & `.cursor-plugin/`)**:
  - Added the Web-compatible **VS Code & Open VSX** extension (`integrations/vscode/`, bundling all 7 offline packs for squiggle diagnostics, hover before/trap/after cards, `Cmd+.` quick-ignore comments, and automatic `dislop.mcp` + `dislop_check_document` registration, attaching `dislop-<ver>.vsix` to GitHub Releases).
  - Added the validated **Antigravity** plugin bundle (`integrations/antigravity/`, passing `agy plugin validate --strict` with zero warnings), **Cursor** plugin manifest (`.cursor-plugin/plugin.json`), **Orca** / **Herdr** worktree templates (`integrations/orca/orca.yaml`, `integrations/herdr/herdr-plugin.toml`), and 2-strike Agent Hook gate (`integrations/hooks/dislop-gate.sh`).
- **Site Crawlability & GitHub Workflow Upgrades**:
  - Added `/robots.txt` and `/sitemap.xml` generation and tests in `scripts/build_site.mjs` and `tests/test_site.mjs`, upgraded GitHub Actions to Node 24 (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/setup-python@v7`, `astral-sh/setup-uv@v7`), and added GitHub Issue/PR templates, `CODEOWNERS`, and weekly Awesome link health checks (`scripts/check_awesome_links.mjs`).

## [0.6.0] - 2026-11-22

### Added

- **Multi-Angle Text Probes & 5-Axis Telemetry (`--profile`)**:
  - Added multi-angle deterministic probes in both `src/core.mjs` and `src/dislop/engine.py` covering keyword co-occurrence clusters, semicolon tricolons, rhetorical Q&A cadence, 5-comma run-ons, macro narrative sandwiches, syntactic skeleton echoes, and low-burstiness vapor.
  - Added offline 5-axis statistical text telemetry (`analyzeTextProfile` via `--profile`) measuring burstiness CV, concreteness density, MATTR/entropy, punctuation cadence, and structural risk with 100% Node/Python parity.
- **53-Pattern Anti-Slop Catalog & Extended Pattern Engine (`patterns/`)**:
  - Added the structured 53-pattern catalog (`patterns/dimensions/*.json`, 6 dimensions, 7 detection angles) linking all 42 built-in pack rules plus 11 extended pattern-bank probes (`patterns/banks/*.json`) executed identically by `src/pattern-engine.mjs` and `src/dislop/pattern_engine.py` (`dislop patterns` and `dislop check --patterns`).
  - Added `dislop catalog` / `dislop search` CLI and `dislop_catalog` MCP search plus `scripts/pattern_lab.mjs` (`verify`, `ablation`, `dogfood`, `assert`) achieving `100.0%` P/R/F1 and `0.0%` Clean FPR across 154 benchmark samples (`benchmarks/PATTERN-BENCHMARK.md`).
- **7 Built-In Scenario & Vertical Packs (42 Rules, 160 Fixtures, Zero Network Downloads)**:
  - Expanded built-in `packs/` to 7 bundled offline packs (`core`, `business-brief`, `engineering-spec`, `regulated-comms`, `literary-essay`, `deck-and-ui`, `executive-deck`) totaling 42 active rules and 160 hit/clean fixture assertions (`83` hit + `77` clean).
  - Upgraded `skills/dislop/` with 4 local progressive-disclosure reference cards (`./references/{business-and-rfc,editorial-and-essay,web-ui-and-deck,regulated-and-precision}.md`, `0` network calls) and compact `< 2.5 KB` `SKILL.md` body.
  - Added offline deterministic voice profile extraction (`dislop voice` / MCP `dislop_voice_extract_offline`, `dislop.voice/1`) and expanded `dislop-bench v2` to 112 core detection samples and 18 end-to-end revision tasks (`raw_ai` `60.8` -> `naive_humanizer` `70.8` -> `dislop_clean` `100.0`).
- **Bundled `14.6 KB` Pocket ML & Hardware-Aware Optional Local Models**:
  - Bundled `models/pocket-slop-v1.json` (`14.6 KB` gzip / `49.0 KB` raw, zero dependencies, `< 0.5 ms`, `100.0%` F1 / `0.0%` Clean FPR on `stealth-vapor-v1`), powering `dislop check --ml`, `dislop model score`, and `--pack auto` domain routing across Node and Python.
  - Added `src/local-model.mjs` and `src/dislop/local_model.py` (`dislop model`, `dislop setup`, `dislop deslop --local`) inspecting system RAM, disk budgets, and `127.0.0.1` loopback runners for optional `0.6B` / `1.7B` / `4B` local models with SHA-256 offline import and an internal numeric and qualifier retention guard during automated local rewrites.
- **10 Locked Marketplace Manifests, Release Automation & Compact 7-Tool MCP**:
  - Added single-source manifest synchronization (`scripts/sync_manifests.mjs`) locking 10 distribution files (`plugin.json` + `mcp.json`, `.claude-plugin/{plugin,marketplace}.json`, `.codex-plugin/plugin.json` + `.agents/plugins/marketplace.json`, `skills/dislop/agents/openai.yaml`, `gemini-extension.json`, `.mcp.json`, and `server.json` declaring both local `stdio` and remote `https://dislop.com/mcp`).
  - Added `scripts/release.mjs`, reusable root GitHub Action (`action.yml`), `.pre-commit-hooks.yaml`, and OIDC release workflow (`.github/workflows/release.yml`), keeping npm tarball size at `187.5 KB` (`<= 300 KB` gate) and verifying 27 Python `unittest` suites across 4 modules.
  - Focused local stdio MCP (`bin/dislop.mjs` & `src/dislop/mcp_server.py`) to 7 offline tools (`dislop_check` supporting `pack` incl. `"auto"`, `profile`, `ml`, and `patterns`; `dislop_voice_extract_offline`; `dislop_model_score`; `dislop_model_status`; `dislop_explain`; `dislop_packs`; `dislop_catalog`) with default `verbosity: "compact"` and stripped negative fixtures.
- **Galley Workbench Polish (`dislop.com`)**:
  - Standardized the workbench around the 2-mark visual system (red solid `error` + blue dashed `warning`/`info`), added the 5-cell plain-language rhythm gauge, one-click wrapper stripping, dual offline/cloud voice extraction, pure EN/ZH `RULE_UI_META` across all 42 rules, and responsive `/awesome/` filtering with `?lang=en|zh`.

## [0.5.0] - 2026-11-21

### Changed

- **Workbench-First Site & Plain-Voice Copy Overhaul (`dislop.com`)**:
  - Restructured `https://dislop.com` as a human-first, agent-friendly anti-slop hub defaulting to Simplified Chinese (`zh-CN`) with native English (`en`) switching, zero language mixing, one-click "Copy for Agent" hero prompt, live 3-state Hero Proof Card, 3 before/after cases, instant browser workbench, 5-way usage guide, folded Agent technical endpoints (`/llms.txt`, `/catalog.json`, `/tasks/*.md`, `/rules/*.md`), and 87-entry `/awesome/` directory.
  - Rewrote visitor-facing copy across `dislop.com`, `README*.md`, `awesome/README*.md`, `docs/brand-and-voice-guide*.md`, `AGENTS.md`, CLI help strings, and SVG banners to drop 3-part semicolon pitches, pull-quote closers, and copy-editor roleplay.
  - Consolidated project milestones and open design questions into root `ROADMAP.md` & `ROADMAP.zh-CN.md`.

## [0.4.1] - 2026-11-21

### Added

- Added a 16-sample real-world adversarial holdout suite (`benchmarks/datasets/holdout-v1.json`) expanding detection coverage to 64 samples with `100%` P/R/F1 and `100%` Node/Python parity, fixing 5 recall/FP blind spots in `chatbot-artifact`, `unfilled-placeholder`, and `negation-pivot-frame`.
- Added `/privacy.md` disclosing offline zero-upload boundaries vs. optional zero-training Google Gemini cloud endpoints, auto-detected `?lang=` / `navigator.language`, aligned the Pro (`$12/mo`, 1,500 credits) vs. PAYGO (`$10`, 800 credits) ladder, and enforced automated `JSON.parse()` checks on all Agent doc configs in `tests/test_site.mjs`.

## [0.4.0] - 2026-11-21

### Changed

- **Clean Open-Source vs. Closed-Source Cloud Split**:
  - Kept `dislop-ai/dislop` (Apache-2.0) strictly open-source, zero-LLM, and zero-network during checks (`SKILL.md`, Node/Python CLI, local stdio MCP, deterministic rules, `Awesome Anti-Slop`, and `dislop-bench`).
  - Moved the hosted LLM backend and Remote Streamable HTTP MCP (`/mcp`, `/api/v1/*`) into the private `dislop-cloud` repository (live at `https://dislop.com/mcp` with paid-tier zero-training Gemini routing, hashed `dslp_*` tokens, 5 anonymous web trial credits/day, 30 free monthly credits on signup, and global daily budget cap).
  - Upgraded `https://dislop.com` to `CSP: connect-src 'self'` (zero third-party fonts, analytics, or external hosts; offline checks stay zero-upload by default) with opt-in `AI Review` (`1 credit`) and self-healing `AI Rewrite` (`2 credits`) buttons in `#workbench`.

## [0.3.0] - 2026-11-21

### Changed

- **Focused Scope on Direct Anti-Slop Only**:
  - Removed features not directly tied to detecting AI slop: standalone `dislop verify` / MCP `dislop_verify` revision diffing, PDF structural/font/MediaBox preflight, Word tracked-changes/comments hygiene, local filesystem path scanning (`local-path-leak`), WCAG contrast/dark-mode linting (`ui-contrast-and-dark-inversion`), and SVG `<title>`/fallback-clipping linting (`svg-text-overflow-or-a11y`).
  - Narrowed the active catalog to 25 pure anti-slop rules across 4 packs (`core`, `business-brief`, `literary-essay`, `deck-and-ui`) and unified the official homepage on `https://dislop.com`.

### Added

- Added the initial offline benchmark suite (`dislop-bench v1`: 48 detection samples + 12 end-to-end revision tasks) in [benchmarks/README.md](./benchmarks/README.md) and `scripts/run_benchmark.mjs`, plus the 5-model live comparison (`benchmarks/MODEL-COMPARISON.md`) showing `+15.8` to `+22.3` composite lift over bare prompting.
- Added Claude Code plugin manifests (`.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.mcp.json`), brand guides ([docs/brand-and-voice-guide.md](./docs/brand-and-voice-guide.md)), and the 87-entry **Awesome Anti-Slop** directory ([awesome/README.md](./awesome/README.md)).

## [0.2.0] - 2026-11-21

### Added

- **Two-Tier Rule Architecture (`dislop.pack/2`)**:
  - Introduced `packs/core/pack.json` (`tier: "invariant"`, `severity: "error"`) alongside 3 initial genre packs (`business-brief`, `literary-essay`, `deck-and-ui`) totaling 29 rules with bilingual check questions, `bad -> trap -> good` exemplars, and 101 automated fixture assertions.
- **Cross-Modality Binary & Dual-Runtime Parity**:
  - Added zero-dependency Node.js (`src/core.mjs`, `src/binary-node.mjs`) and Python (`src/dislop/`) parsers for `.docx`, `.pptx` (true `p:sldIdLst` slide order, joined `<a:t>` runs, word walls, bullet caps, `normAutofit`), and early `.pdf` metadata checks (later removed in `v0.3.0`), plus `tests/test_conformance.py`, Git diff gating (`--changed`, `--staged`), SARIF 2.1.0 & GitHub PR annotation formatters, inline suppressions (`--report-unused`), and `dislop init`.
  - Added an early standalone revision verifier (later removed from the public CLI/MCP in `v0.3.0` to stay strictly scoped to anti-slop detection).
- **Galley Proof Design System & Browser Workbench (`site/`)**:
  - Authored `docs/design-system.md` & `docs/design-system.zh-CN.md`, adaptive light/dark SVG banners, the zero-upload browser workbench, and the 2026 anti-slop landscape study with 87 verified ecosystem entries.

## [0.1.0] - 2026-11-21

### Added

- Initial zero-dependency Node.js (`bin/dislop.mjs`, `bin/dislop-mcp.mjs`) and Python (`src/dislop/`) CLI and stdio MCP server implementations.
- First three modular rule packs (`business-brief`, `literary-essay`, `deck-and-ui`), brand mark (`assets/logo.svg`), bilingual `README` / `docs/architecture`, `CONTRIBUTING.md`, `server.json`, Apache-2.0 `LICENSE`, and GitHub Actions CI with self-dogfooding.

## [0.0.1] - 2026-11-21

### Added

- Repository bootstrap (`aec5d35`): initial `AGENTS.md`, `README.md`, `docs/architecture.md`, and `.gitignore`.
