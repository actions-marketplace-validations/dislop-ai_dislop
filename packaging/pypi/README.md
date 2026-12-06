# dislop

**Cutting AI slop is real productivity.**

`dislop` catches stray AI chat wrappers, unfilled placeholders, dead links, raw `**Markdown**` leaked into `.docx` or `.pptx`, and canned phrasing locally with zero file uploads by default.

This PyPI package provides a zero-dependency Python (`>= 3.9`) thin launcher (`uvx dislop`, `pipx run dislop`, or `pip install dislop`) that verifies Node.js `>= 20` and delegates directly to a local `dislop` binary on `PATH` or `npx --yes dislop@<version>`.

## Try It in 3 Seconds

```bash
# 1. Run a 3-second local showcase (check -> auto-fix -> Fact Gate) in any folder
uvx dislop demo

# 2. Or check a 2-line AI draft from stdin (exits 1 on the chat wrapper)
printf 'Certainly, here is your release note.\nIt is worth noting that v2.4 retries stop after 8 attempts.\n' | uvx dislop check - --no-llm
```

## Common Workflows

```bash
# Read-only check across Markdown, HTML/JSX/SVG, .docx, .pptx, PDF, and PNG
uvx dislop check .

# Compact output with opt-in genre pack (tech-doc | essay | social-post | wechat-im)
uvx dislop check docs/ --genre tech-doc --format agent

# One-pass safe wrapper stripping + Fact Gate verification against git HEAD
uvx dislop fix draft.md --auto
uvx dislop verify --git HEAD draft.md

# Start the local stdio MCP server
uvx --from dislop dislop-mcp
```

## How It Works

- **Dual-Track CI Gates**: Objective delivery bugs (`Defect`: assistant greetings, `[TODO]` placeholders, `[oaicite:1]` tokens, HTML `href="#"` dead links, raw Markdown in `.docx`/`.pptx`) return Exit Code `1` by default (`--fail-on warning` also blocks `Defect: warning` items like `68%` autofit-shrunk slide text or missing `<svg viewBox>`). Editorial style notes (`Suggestion`) always return Exit Code `0` so prose rules never break CI.
- **17 Modular Packs**: Organized across `core` (`artifact-qa`, `prose`), `modality` (`web-ui`, `slide-deck`), and opt-in `genre` packs (`tech-doc`, `essay`, `social-post`, `wechat-im`) in English and Chinese.
- **Fact Gate (`dislop verify`)**: Checks that numbers, units, percentages, URLs, inline code spans, proper nouns, subject-metric bindings, and polarity stay intact after edits.

## Requirements

- Python `>= 3.9` for this launcher package
- Node.js `>= 20` with `npx` on `PATH` (if Node.js `>= 20` is missing, `dislop` prints the direct setup hint to `stderr` and exits with status `2`)

## Links

- Browser Workbench (no login required): https://dislop.com/
- Source Repository & Full Docs: https://github.com/dislop-ai/dislop
- npm Package: https://www.npmjs.com/package/dislop
- MCP Directory Listings: https://glama.ai/mcp/servers/dislop-ai/dislop · https://glama.ai/mcp/connectors/io.github.dislop-ai/dislop
