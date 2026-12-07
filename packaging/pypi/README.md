# dislop

**Cutting AI slop is real productivity.**

`dislop` is an offline linter for what AI tools leave behind in a file: a chat reply such as `"Certainly, here is your draft"`, an unfilled `[TODO]`, a dead `href="#"` link, raw `**Markdown**` leaked into a `.docx` or `.pptx`, or stock filler phrasing.

This PyPI package is a zero-dependency Python (`>= 3.9`) launcher (`uvx dislop`, `pipx run dislop`, or `pip install dislop`) that checks for Node.js `>= 20` and delegates to a local `dislop` binary on `PATH` or `npx --yes dislop@<version>`. Local CLI and `dislop-mcp` (`stdio`) runs keep all files on your machine unless you opt into a remote model (`--engine byok` / `--engine cloud`) or connect hosted MCP (`dislop.com/mcp`).

## Try It Now

```bash
# 1. Run the built-in offline showcase (check -> auto-fix -> verify facts)
uvx dislop demo

# 2. Or pipe a 2-line AI draft from stdin (exits 1 on the chat wrapper)
printf 'Certainly, here is your release note.\nIt is worth noting that v2.4 retries stop after 8 attempts.\n' | uvx dislop check - --no-llm
```

## Common Workflows

```bash
# Read-only check across Markdown, HTML/JSX/SVG, .docx, .pptx, PDF, and PNG
uvx dislop check .

# Compact output for coding agents with opt-in genre rules (tech-doc | essay | social-post | wechat-im)
uvx dislop check docs/ --genre tech-doc --format agent

# One-pass safe cleanup + verify numbers, units, links, and code against git HEAD
uvx dislop fix draft.md --auto
uvx dislop verify --git HEAD draft.md

# Start the local offline stdio MCP server
uvx --from dislop dislop-mcp
```

## Why Teams Keep It On in CI

- **Delivery bugs fail CI; style notes do not**: Objective bugs (`Defect`: leftover chat greetings, `[TODO]` placeholders, `[oaicite:1]` tokens, HTML `href="#"` links, raw Markdown in `.docx`/`.pptx`) exit `1` by default (`--fail-on warning` also blocks `Defect: warning` items such as `68%` autofit-shrunk slide text or missing `<svg viewBox>`). Editorial style notes (`Suggestion`) always exit `0`.
- **17 Modular Packs**: Organized across `core` (`artifact-qa`, `prose`), `modality` (`web-ui`, `slide-deck`), and opt-in `genre` packs (`tech-doc`, `essay`, `social-post`, `wechat-im`) in English and Chinese.
- **Fact Verification (`dislop verify`)**: Compares revised drafts against the original or `git HEAD` so numbers, units, percentages, URLs, inline code spans, proper nouns, and metric polarity stay intact.

## Requirements

- Python `>= 3.9` for this launcher package
- Node.js `>= 20` with `npx` on `PATH` (if Node.js `>= 20` is missing, `dislop` prints setup instructions to `stderr` and exits with status `2`)

## Links

- Browser Workbench (runs locally in your tab, no login): https://dislop.com/
- Source Repository & Full Docs: https://github.com/dislop-ai/dislop
- npm Package: https://www.npmjs.com/package/dislop
- MCP Directory Listings: https://registry.modelcontextprotocol.io/?q=dislop · https://glama.ai/mcp/servers/dislop-ai/dislop · https://glama.ai/mcp/connectors/io.github.dislop-ai/dislop
