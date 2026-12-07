# Installing dislop for AI Coding Agents

Use this guide to install and verify `dislop` in Claude Code, OpenAI Codex, Cursor, Google Antigravity, Gemini CLI, WorkBuddy / CodeBuddy, Cline, or Roo Code.

## Privacy & Transport Choice Up Front

- **100% local & air-gapped**: Use the pure-Markdown Skills (`npx --yes skills add dislop-ai/dislop --skill dislop`) with the offline CLI (`npx --yes dislop check --no-llm`), or register the local stdio MCP server (`dislop-mcp` in Section 2). Zero bytes leave your machine.
- **Plugin bundles (Skills + Hosted Cloud MCP)**: The host plugin manifests in Section 1 install the workflow Skills (5 skills in Antigravity, Claude Code, Codex, Cursor, and Gemini CLI; 1 unified router skill in WorkBuddy / CodeBuddy) and register `https://dislop.com/mcp/oauth`. When that remote MCP server is connected, `SKILL.md` calls `dislop_*` MCP tools (sending checked text to `dislop.com`) unless the workspace is private/NDA or `.dislop.json` sets `"routing": "local"` or `"off"`. For strict zero-upload operation across every workspace, use the pure-Markdown Skills or local stdio MCP above instead.

## 1. Host Plugin Install (Local Skills + Optional Hosted OAuth 2.1 MCP)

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
```

## 2. Local Offline stdio MCP (Zero Network Uploads, Node.js 20+)

Run the checker locally over `stdio` when drafts must stay on your machine (`dislop_check`, `dislop_fix_safe`, `dislop_verify`, and `dislop_packs`):

```json
{
  "mcpServers": {
    "dislop": {
      "command": "npx",
      "args": ["--yes", "--package", "dislop", "dislop-mcp"]
    }
  }
}
```

## 3. Remote Streamable HTTP MCP (No Local Node.js Required)

Connect directly to `https://dislop.com/mcp/oauth` for OAuth 2.1 PKCE sign-in on connect, or `https://dislop.com/mcp` for keyless deterministic checks (`dislop_check`, `dislop_verify`, `dislop_rules`):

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

MCP directory listings: [Official MCP Registry](https://registry.modelcontextprotocol.io/?q=dislop) · [Glama Server](https://glama.ai/mcp/servers/dislop-ai/dislop) · [Glama Connector](https://glama.ai/mcp/connectors/io.github.dislop-ai/dislop).

## 4. Pure-Markdown Agent Skills Only

Install the router skill or individual workflow skills directly into your agent skill directory without any MCP server registration:

```bash
npx --yes skills add dislop-ai/dislop --skill dislop
```

Bundled workflow skills in `skills/`:

- `dislop`: Router skill for prose, docs, web UI, and Office deliverables
- `deslop-docs`: Markdown docs, READMEs, RFCs, and release notes
- `deslop-slides-docx`: PowerPoint (`.pptx`), Word (`.docx`), PDF, and image deliverables
- `deslop-web-ui`: HTML, CSS, JSX, TSX, and SVG web interfaces
- `deslop-verify`: Fact, metric, URL, code-span, and polarity verification against original text or `git HEAD`

## 5. End-of-Turn Agent Hooks (Optional; Off by Default)

`dislop` never installs per-edit hooks by default. Most teams run `dislop check` via `SKILL.md` before final delivery or in CI. To enable an opt-in end-of-turn `Stop` hook in Claude Code, Codex, or Cursor:

```bash
# Default: end-of-turn Stop hook only (off until you run this)
npx --yes dislop init --hooks claude

# Opt-in: per-edit PostToolUse / afterFileEdit blocking
npx --yes dislop init --hooks claude --mode post-tool
```

`dislop hook --fail-on error` reads the hook event from `stdin` (or `--tool-event <json>`), checks recently modified `.md`/`.html`/`.docx`/`.pptx`/`.pdf` deliverables with `--no-llm --format agent` (exiting `0` immediately when `stop_hook_active` is `true`), and exits `2` only when `Defect` items meet `--fail-on`.

## 6. Verify Installation

Run the built-in offline showcase or check a local file (add `--genre tech-doc|essay|social-post|wechat-im` when matching a specific genre; Python setups can run `uvx dislop` via PyPI):

```bash
npx --yes dislop demo
npx --yes dislop check README.md --no-llm --format agent
```

Exit codes:

- `0`: Clean pass (zero unresolved `Defect: error` items; prose `Suggestion`s never fail CI)
- `1`: Unresolved `Defect: error` found (or fact drift detected by `dislop verify`)
- `2`: Invalid CLI arguments, configuration error, or unreadable file

After editing a tracked file, verify that numbers, units, URLs, code spans, proper nouns, and metric directions stayed intact:

```bash
npx --yes dislop verify --git HEAD README.md
```
