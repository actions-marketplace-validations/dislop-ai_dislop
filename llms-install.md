# Installing dislop for AI Coding Agents

Use this specification to install and verify `dislop` in Cline, Roo Code, Cursor, Claude Code, Codex, Antigravity, or Gemini CLI.

## 1. One-Line Plugin Install (Skills + OAuth 2.1 Remote MCP)

Install the complete plugin bundle (5 Agent Skills + OAuth 2.1 Remote MCP at `https://dislop.com/mcp/oauth`):

```bash
# Google Antigravity
agy plugin install https://github.com/dislop-ai/dislop

# Claude Code (2.1.275+)
/plugin install dislop --marketplace dislop-ai/dislop

# OpenAI Codex
codex plugin marketplace add https://github.com/dislop-ai/dislop
codex plugin add dislop@dislop-ai

# Tencent WorkBuddy / CodeBuddy
/plugin marketplace add dislop-ai/dislop
/plugin install dislop@dislop-ai

# Gemini CLI
gemini extensions install https://github.com/dislop-ai/dislop
```

## 2. Remote Streamable HTTP MCP (No Local Dependencies)

Connect directly to `https://dislop.com/mcp/oauth` for OAuth 2.1 PKCE sign-in on connect (discovery at `https://dislop.com/.well-known/oauth-protected-resource/mcp/oauth` and `https://dislop.com/.well-known/oauth-authorization-server`), or `https://dislop.com/mcp` for keyless deterministic checks (`dislop_check`, `dislop_verify`, `dislop_rules`):

```json
{
  "mcpServers": {
    "dislop": {
      "type": "streamable-http",
      "url": "https://dislop.com/mcp/oauth"
    }
  }
}
```

## 3. Local Offline stdio MCP (Zero Network Uploads, Node.js 20+)

Run the micro-kernel locally over stdio when drafts cannot leave the machine (`dislop_check`, `dislop_fix_safe`, `dislop_verify`, and `dislop_packs`):

```json
{
  "mcpServers": {
    "dislop": {
      "command": "npx",
      "args": ["--yes", "dislop-mcp"]
    }
  }
}
```

## 4. Pure-Markdown Agent Skills

Install the router skill or individual workflow skills directly into agent skill directories:

```bash
npx --yes skills add dislop-ai/dislop --skill dislop
```

Focused workflow skills in `dislop-ai/dislop`:

- `deslop-docs`: Markdown docs, READMEs, RFCs, and release notes
- `deslop-slides-docx`: PowerPoint (`.pptx`), Word (`.docx`), PDF, and image deliverables
- `deslop-web-ui`: HTML, CSS, JSX, TSX, and SVG web interfaces
- `deslop-verify`: Fact preservation, direction-reversal, polarity, and anti-degradation checks against original text or git `HEAD`

## 5. Verify Installation

Run a local CLI check against any Markdown file:

```bash
npx --yes dislop check README.md --no-llm --format agent
```

Exit codes:

- `0`: Pass (zero unresolved `Defect: error` items; prose `Suggestion`s never fail CI)
- `1`: Unresolved `Defect: error` found (or Fact Gate failure in `dislop verify`)
- `2`: Invalid CLI arguments, configuration error, or unreadable file

For edits to an existing tracked file, verify that all numbers, units, URLs, code spans, proper nouns, and polarities survived:

```bash
npx --yes dislop verify --git HEAD README.md
```
