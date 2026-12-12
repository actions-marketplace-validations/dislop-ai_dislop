# dislop product brief

## Who uses it

Use dislop to help your agent remove AI slop before you send a proposal or publish a report. It flags leftover chat replies and unfilled placeholders. You decide which wording suggestions fit the draft. A style check cannot identify the author.

**EXAMPLE** · Instructions for an agent editing a release note

> Delete the chat greeting. Cut the filler before the retry limit. Keep the limit of 8 attempts and the exception for manual retries. If the rollout date is missing, ask me to confirm it. Save the revision separately.

Check the revision again. Compare the numbers with the original and read the condition in full. Even changing “only if” to “unless” can pass `dislop verify` and reverse when a retry is allowed.

## What the result means

The CLI reports concrete defects separately from wording suggestions. Deterministic pack checks alone can report a `Defect`. An error fails the default check. A warning only blocks a run with `--fail-on warning`. A `Suggestion` can come from a local rule or an optional model review and never fails CI on its own.

`dislop verify draft.md revised.md` compares an edit with the original for changes such as missing numbers and links. Review PowerPoint slides and web pages as your readers will see them, especially if the check skipped content.

## Where to start

- [Browser workbench](https://dislop.com/#workbench). Check text or a file locally without signing in. Select **Copy instructions for your agent**. Review the filename and issue locations before you paste the instructions into an agent that has the draft. The button omits the draft text and never sends or edits the file.
- [Command line and GitHub Actions](https://dislop.com/guides/agent-cli-mcp-tutorial/). Run `npx --yes dislop demo` with Node.js 20 or later. Then run `dislop check draft.md --no-llm` with the installed CLI. Use the CLI to reproduce a CI result because the browser has its own rule set. The Python launcher also needs Node.js.
- [Agent setup](https://dislop.com/tools/index.md). The Markdown Skill provides examples. The local stdio MCP server runs on the same machine as its host. Using a hosted MCP tool sends its inputs to the server. The agent host has its own data policy.

## How checks are built

The Node.js kernel handles document parsing, locations, configuration and reporting. The 17 bundled packs live under `packs/<scope-or-lang>/<core|modality|genre>/<name>`. They contain the rules and examples. English and Chinese prose packs have separate tests. Keep generic checks narrow so a technical term or a repeated form label alone cannot fail a build.

Use `dislop packs list` to inspect the installed packs. Run `dislop packs lint <path>` on a custom pack. The SDK is available as `dislop/sdk`.

## Slogan

Cutting AI slop is real productivity.

See the [benchmark report](./benchmarks/REPORT.md) for measured coverage and the [migration notes](./docs/MIGRATION-TODO.md) for the current repository boundaries.
