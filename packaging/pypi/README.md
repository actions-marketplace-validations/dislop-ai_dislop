# dislop

**Cutting AI slop is real productivity.**

Use `dislop` to guide your agent through a final edit before you publish. It flags leftover chat replies and unfilled placeholders. You decide which stock phrases to cut.

This PyPI launcher needs Node.js and no other Python packages. Run it with `uvx dislop` or `pipx run dislop`. To install it, use `pip install dislop`. It looks for a local `dislop` binary on `PATH`, then falls back to `npx --yes dislop@<version>`. The first run may download packages.

Use the CLI with `--no-llm` to run local rules. The `dislop-mcp` server runs locally over `stdio`. Remote model review (`--engine byok` or `--engine cloud`) and hosted MCP tools (`dislop.com/mcp`) can send content off your machine. Check your agent host's data policy before sharing a report.

## Try It Now

**EXAMPLE** · Try the built-in release note or pipe in a draft.

```bash
uvx dislop demo

# The chat greeting causes exit 1
printf 'Certainly, here is your release note.\nIt is worth noting that v2.4 retries stop after 8 attempts.\n' | uvx dislop check - --no-llm
```

Ask your agent to remove the greeting and cut the filler on the second line. Keep `v2.4` and the limit of `8 attempts`. Flag any missing details for confirmation.

## Common Workflows

```bash
# Read-only check across Markdown, HTML/JSX/SVG, .docx, .pptx, PDF, and PNG
uvx dislop check . --no-llm

# The compact agent report can include quotes from the draft
uvx dislop check docs/ --genre tech-doc --no-llm --format agent

# Preview safe fixes, then check the edit against the committed original
uvx dislop fix draft.md --auto --dry-run --no-llm
uvx dislop fix draft.md --auto --backup --no-llm
uvx dislop check draft.md --no-llm
uvx dislop verify --git HEAD draft.md

# Start the local offline stdio MCP server
uvx --from dislop dislop-mcp
```

## Reading the results

A `Defect` at error level, such as an unfilled `[TODO]` in Markdown, makes `check` exit with `1`. Use `--fail-on warning` to block `Defect: warning` items as well. A `Suggestion` alone never fails CI.

The 17 packs include English and Chinese rules. The `core` packs (`artifact-qa` and `prose`) check for leftover tokens such as `[oaicite:1]` and review wording. The `modality` packs include `web-ui` for HTML and `slide-deck` for presentations. The CLI also reads Office files such as `.docx` and `.pptx`. Use `--genre` to opt into `tech-doc`, `essay`, `social-post` or `wechat-im`.

`dislop verify` can flag changes to numbers, units, URLs and inline code. Use `git HEAD` only if it contains your original. Read conditions and exceptions against the original even if it passes. For an uncommitted original, save the edit separately and run `uvx dislop verify draft.md revised.md`.

## Requirements

- Python `>= 3.9` for this launcher package
- Node.js `>= 20` with `npx` on `PATH` (if Node.js `>= 20` is missing, `dislop` prints setup instructions to `stderr` and exits with status `2`)

## Links

- Browser Workbench (runs locally in your tab, no login): https://dislop.com/
- Source Repository & Full Docs: https://github.com/dislop-ai/dislop
- npm Package: https://www.npmjs.com/package/dislop
- MCP Directory Listings: https://registry.modelcontextprotocol.io/?q=dislop · https://glama.ai/mcp/servers/dislop-ai/dislop · https://glama.ai/mcp/connectors/io.github.dislop-ai/dislop
