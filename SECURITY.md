# Security Policy

## Reporting a Vulnerability

Do not open a public GitHub Issue for unpatched security vulnerabilities, archive/parser bypasses, or prompt-injection escapes.

- Preferred channel: open a private report through [GitHub Security Advisories](https://github.com/dislop-ai/dislop/security/advisories/new).
- Alternative contact: email any member of the [`dislop-ai` GitHub organization](https://github.com/orgs/dislop-ai/people) with reproduction steps, affected version, and redacted proof-of-concept inputs.

We review reports promptly and coordinate disclosure once a patch release is published.

## Supported Versions

Security fixes apply to the latest `1.3.x` release line on `main` (Node.js `>= 20.0.0`, published via `npm` and `PyPI`).

## Scope & Privacy Model

- **Local CLI, SDK, Skills & Stdio MCP (`dislop`, `dislop-mcp`)**:
  - Default routing (`routing: "local"`) performs **zero external network uploads** and zero telemetry. Passing `--no-llm`, `routing: "off"`, or `DISLOP_TEST_MODE=1` keeps execution strictly offline and deterministic.
  - Project configs (`.dislop.json`) are treated as untrusted inputs: `routing` is restricted to `local` or `off`, credential/provider/host/worklog keys are rejected, `voice.referenceFiles` must stay inside the project root, `.dislop.local.json` is rejected if tracked by git, and `packs` / `extraPacks` / MCP callers cannot load executable `.mjs` scripts or external `npm` packages from project scope (only built-in packs or validated prompt-only `.pack.md` files inside the project root).
  - Ambient environment API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) are gated by `src/runtime/privacy-gate.mjs`: in interactive TTY sessions, `dislop` asks once before sending text via an unapproved ambient key; in Non-TTY / CI / agent sessions, unapproved ambient keys are skipped automatically. Explicitly passing `--engine byok` or listing a host in user-level `approvedHosts` authorizes requests to that configured provider.
  - Loopback endpoints (`localhost`, `127.0.0.1`) configured in user `providers` are treated as local runtimes; if you run a local reverse proxy forwarding to a remote cloud API, set `"routing": "byok"` (or pass `--no-llm` when working offline).
- **Editor Plugin Bundles & Hosted Cloud (`https://dislop.com`)**:
  - Editor plugin manifests (`.mcp.json`, `mcp.json`, `gemini-extension.json`) register `https://dislop.com/mcp/oauth` alongside the workflow Skills. When that remote MCP server is connected, `SKILL.md` calls `dislop_*` MCP tools (sending checked text to `dislop.com`) except in private/NDA workspaces or repositories whose `.dislop.json` sets `"routing": "local"` or `"off"`, which route to the local CLI or local stdio MCP. Teams requiring strict air-gapped operation across all repositories should install pure-Markdown Skills only or register the local stdio server (`npx --yes --package dislop dislop-mcp`) instead.
  - Official Hosted Cloud (`https://dislop.com`) uses paid-tier model APIs that do not train on submitted content.
- **Prompt-Injection, Archive & Rule Safety**:
  - Untrusted target documents and caller-carried tone anchors (`<untrusted_document>`, `<context_readonly>`, `<established_tone_anchor>`) are isolated with boundary-tag escaping, LLM outputs are clamped to non-blocking `Suggestion`s with bounded field lengths (`<= 320` chars) and `fixSafety` capped at `"review" | "manual"`, and `src/kernel/fact-gate.mjs` deterministically blocks injected URLs, inline code spans, fabricated numbers/currency/percentages, polarity flips, dropped bound qualifiers, and swapped labeled metrics.
  - `dislop packs lint <path>` validates external `.pack.md` and Pack manifests/scripts against hidden Unicode, XML breakout tags, instruction-override prompts, and restricted Node imports.
  - OOXML (`.docx`, `.pptx`) parsing enforces a 3,000-entry cap, 120 MB uncompressed XML ceiling, path-traversal checks, and XXE (`<!DOCTYPE` / `<!ENTITY`) rejection; OOXML patching preserves hyperlinks and multi-run styling.
