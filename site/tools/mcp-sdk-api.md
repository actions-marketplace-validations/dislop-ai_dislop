---
content-type: reference-data
version: 1.3.6
---

# Official Cloud MCP, HTTP API & `dislop/sdk`

## 1. Official Cloud HTTP MCP (Free 0-Credit Checks Without Login; 30 Free Credits/Month After Sign-In)

Connect directly to `https://dislop.com/mcp` (auto-discovery metadata at [`/.well-known/mcp/server-card.json`](../.well-known/mcp/server-card.json) and OAuth 2.1 protected resource at `https://dislop.com/.well-known/oauth-protected-resource/mcp`).

- **No login required**: `dislop_check`, `dislop_verify`, and `dislop_rules` run at 0 credits without an API key. Calling any tool on `https://dislop.com/mcp` transmits the submitted text over HTTPS for in-memory processing without storing or training on drafts; use local CLI or stdio MCP when text cannot leave your machine.
- **Sign in or OAuth 2.1**: Connect `https://dislop.com/mcp/oauth` (or claim a free `dslp_...` Bearer token at `https://dislop.com/#cloud-token-box`) for **30 free credits/month** on Cloud AI tools (paid-tier Google Gemini API; see [`/privacy.md`](../privacy.md)).

### Claude Code
```bash
# Free 0-credit deterministic tools without login (or OAuth 2.1 via /mcp/oauth):
claude mcp add --transport http dislop https://dislop.com/mcp
# Optional Bearer header if using a personal dslp_... token instead of OAuth:
# claude mcp add --transport http dislop https://dislop.com/mcp --header "Authorization: Bearer dslp_..."
```

### Cursor / Windsurf / Antigravity (`mcp.json`)
```json
{
  "mcpServers": {
    "dislop": {
      "type": "http",
      "url": "https://dislop.com/mcp"
    }
  }
}
```
*(For OAuth 2.1 in supported hosts, set `"url": "https://dislop.com/mcp/oauth"`; for Bearer token auth, add `"headers": { "Authorization": "Bearer dslp_..." }`.)*

### Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.dislop]
url = "https://dislop.com/mcp"
# Optional Bearer header for signed-in 30 free credits/month:
# http_headers = { Authorization = "Bearer dslp_..." }
```

### Official Cloud MCP v2 Tools (10 Tools)

- **0 credits, no login required**:
  - `dislop_check`: Deterministic anti-slop check on passed `text` (note remote check accepts `text`, not local filesystem `path`).
  - `dislop_verify`: Fact ledger, keep-terms, and anti-degradation guardrails on a `before` / `after` revision pair.
  - `dislop_rules`: List available rule packs or explain a specific `ruleId` with examples.
- **Sign-in / OAuth 2.1 required (30 free credits/month)**:
  - `dislop_review` (1 credit): Genre-aware multi-model diagnosis returning anchored `dislop.findings/1` `edit` / `rewrite` / `ask` guidance.
  - `dislop_deslop` (2 credits): Self-healing LLM rewrite with deterministic and fact-ledger verification.
  - `dislop_office` (2 credits review / 3 credits deslop): Review or rewrite `.docx` / `.pptx` text segments without emitting binary base64.
  - `dislop_visual_review` (2 credits): Multimodal visual anti-slop screenshot audit for webpages, slides, posters, and print layouts.
  - `dislop_voice_extract` (2 credits): Extract a reusable `dislop.voice/1` style card from 1–5 human samples (`save: true` stores it to your account).
  - `dislop_voice_manage` (0 credits): List, view, or delete saved personal voice cards.
  - `dislop_account` (0 credits): Inspect active plan, remaining credits, and saved voice count.

## 2. Cloud HTTP API, `dislop/sdk` & Local Stdio MCP

- Same-origin HTTP endpoints: `GET /api/health`, `GET /api/v1/auth/session`, `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify`, `GET /api/v1/account/me`, `GET|POST /api/v1/account/keys`, `POST /api/v1/check`, `POST /api/v1/review`, `POST /api/v1/deslop`, `POST /api/v1/office/review`, `POST /api/v1/office/deslop`, `POST /api/v1/voice/extract`, and `POST /api/v1/waitlist`.
- `dislop/sdk` (`src/sdk/index.mjs`) exports the programmatic Micro-Kernel Linter API (`createLinter`, `definePack`, `definePackScripts`, `parseMarkdownPack`, `verifyDocumentRevision`, `lintPackPath`, and `analyzeDocument`) alongside zero-dependency runtime modules.
- Offline coding and office agents can also run the bundled local stdio MCP server via `npx --yes --package dislop dislop-mcp` (or `dislop mcp`, exposing `dislop_check`, `dislop_fix_safe`, `dislop_verify`, and `dislop_packs`) with zero outbound network uploads.
