---
content-type: reference-data
version: 1.3.4
snapshot: 2026-12-06
---

# Privacy & Data Boundaries

`dislop` separates its **open-source offline tools** from its **optional hosted cloud service** so you always know whether text leaves your machine.

## 1. Open-Source Local Tools (Zero Uploads, Zero Telemetry)

- **Pure-Markdown Agent Skill (`skills/dislop/`, zero scripts)**, **Node.js CLI (`dislop check`, `fix`, `verify`, `voice`, `packs`, `doctor`, `model`)**, **Local Stdio MCP (`dislop mcp` / `dislop-mcp`)**, and the **local rule mode** in the browser workbench run on your machine with zero outbound network uploads by default (`routing: "local"`).
- Deterministic `--no-llm` checks, `dislop verify`, `dislop packs lint`, and `dislop voice extract` make zero network calls; local dev `dislop worklog` telemetry is opt-in only, disabled by default, automatically suppressed in CI, and stays on disk (`0700`/`0600`).
- `dislop.com` loads zero third-party fonts, analytics, or external scripts (`Content-Security-Policy: connect-src 'self'`). On page load, the workbench issues one same-origin `GET /api/v1/auth/session` check to detect an existing session cookie and enabled sign-in methods; no draft text or file contents are sent.

## 2. Official Cloud MCP & Web AI (`/api/v1/*` & `/mcp`)

Data is sent to `dislop.com` **only** when you explicitly invoke a hosted endpoint—clicking a Cloud AI button in the workbench, calling a tool on `https://dislop.com/mcp` (including the 0-credit unauthenticated `dislop_check` and `dislop_verify` tools), managing account keys or saved voice profiles, or submitting the waitlist:

- **Upstream Model Providers**: Paid-tier Google Gemini API (prompts and outputs are not used for model training; Google may retain prompts for a limited period for abuse monitoring under its API terms).
- **Zero Draft Storage**: Draft text and uploaded Office files are processed in memory; we do not store drafts, filenames, or log their text.
- **Sign-In Gate & Account Records**:
  - Cloud LLM endpoints require an authenticated browser session (Google OAuth, GitHub OAuth, or Email 6-digit OTP) or a `dslp_*` Bearer token / MCP OAuth 2.1 grant (30 free monthly credits; no unauthenticated anonymous LLM trials).
  - We store your email, optional Google or GitHub subject ID, one-way **SHA-256 hashes** of API keys and sessions (never plaintext keys), any voice cards you explicitly save, and your monthly credit counter.
  - You can revoke individual keys, disconnect OAuth apps, or delete your account self-serve in the Account Hub (`DELETE /api/v1/account`).
- **Confidential Drafts**: Never send confidential, regulated, or unreleased source documents to any hosted cloud endpoint; use the local offline CLI or pure-Markdown Skill instead.

## 3. Contact & Security Disclosures

- **Support, account deletion & privacy inquiries**: `hello@dislop.com`
- **Vulnerability & security reports**: `security@dislop.com`
