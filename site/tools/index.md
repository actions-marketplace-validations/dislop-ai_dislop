---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Choose how to use dislop

## Check a draft without an account

[Paste a draft in the browser](https://dislop.com/#workbench) for a local check. For a file on disk, install Node.js 20 or later and run `npx --yes dislop check draft.md --no-llm`. Replace `draft.md` with your file path. `npx` may download the package. `uvx dislop` also needs Node.js.

A `Defect` marked `error` blocks a default CLI run. A wording suggestion alone does not. The [setup tutorial](https://dislop.com/guides/agent-cli-mcp-tutorial/) shows how to try a sample and check a revision.

## Use dislop with an agent

In the workbench, select “Copy instructions for your agent”. The clipboard contains file names, locations and editing guidance. The draft stays out. Paste the instructions into a chat that already has the source. Ask for the edited copy first and unresolved questions separately. [Try the editing prompts](./prompts.md).

| Task | Starting point | What happens to the text |
|---|---|---|
| Review a file on disk | [CLI](./cli-and-hooks.md) with `--no-llm` | The installed CLI runs local rules. |
| Offer tools to a local agent | Start `npx --yes --package dislop dislop-mcp` as a stdio server | The server runs on the host machine. Check the agent host’s own data policy. |
| Give an agent writing examples | Install the [Markdown Skill](./skill.md) with `npx --yes skills add dislop-ai/dislop --skill dislop` | This installs instructions without registering an MCP endpoint. The host still handles your prompts. |
| Use a hosted tool | [Remote MCP](./mcp-sdk-api.md) at `https://dislop.com/mcp` | The server receives submitted text, including free checks. Plugin bundles can configure this connection. |
| Check pull requests | [GitHub Actions](https://dislop.com/guides/agent-cli-mcp-tutorial/#github-actions) | The check runs on the workflow runner. `--since` selects changed files and scans each in full. |

## More options

- [SDK and hosted API](./mcp-sdk-api.md)
- [Where data goes](../privacy.md)
- [Rule examples](../rules/)
