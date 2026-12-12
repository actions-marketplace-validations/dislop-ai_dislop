---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Where your draft goes

## 1. Local checks

- The installed CLI with `--no-llm` and the local stdio MCP server run their checks on the host machine. Installation and model downloads can use the network. A Markdown Skill supplies instructions. Check the agent host’s own data policy before sharing a private draft.
- Opening the workbench loads the site and checks your account status at `GET /api/v1/auth/session`. Local checks run in the browser. They need no login and send no draft or file content to the server.
- A draft normally stays in this tab. Copy edits before reloading or leaving. When you switch languages or follow a sign-in redirect, the workbench may temporarily save the draft in browser storage to restore it on return.
- Copied notes include the file name, issue locations and guidance. Office and PDF notes also include the check settings and, when available, the slide or page count. Copying a link with text encodes the entire draft in the URL fragment. Anyone who gets the link can read that text. Keep sensitive drafts out of shared links.
- The CLI worklog is opt-in, disabled in CI and stored on disk. Local model review is optional. A remote model receives the text submitted for review.

## 2. Official Cloud MCP & Web AI (`/api/v1/*` & `/mcp`)

Data is sent to `dislop.com` **only** when you explicitly invoke a hosted endpoint—clicking a Cloud AI button in the workbench, calling a tool on `https://dislop.com/mcp` (including the 0-credit unauthenticated `dislop_check` and `dislop_verify` tools), managing account keys or saved voice profiles, or submitting the waitlist:

- **Upstream Model Providers**: Paid-tier Google Gemini API (prompts and outputs are not used for model training; Google may retain prompts for a limited period for abuse monitoring under its API terms).
- **Zero Draft Storage**: Draft text and uploaded Office files are processed in memory; we do not store drafts, filenames, or log their text.
- **Sign-In Gate & Account Records**:
  - Cloud LLM endpoints require an authenticated browser session (Google OAuth, GitHub OAuth, or Email 6-digit OTP) or a `dslp_*` Bearer token / MCP OAuth 2.1 grant (30 free monthly credits; no unauthenticated anonymous LLM trials).
  - We store your email, optional Google or GitHub subject ID, one-way **SHA-256 hashes** of API keys and sessions (never plaintext keys), any voice cards you explicitly save, and your monthly credit counter.
  - You can revoke individual keys, disconnect OAuth apps, or delete your account self-serve in the Account Hub (`DELETE /api/v1/account`).
- **Confidential Drafts**: Never send confidential, regulated, or unreleased source documents to any hosted cloud endpoint; use the installed CLI with `--no-llm` on an approved device.

## 3. Contact & Security Disclosures

- **Support, account deletion & privacy inquiries**: `hello@dislop.com`
- **Vulnerability & security reports**: `security@dislop.com`
