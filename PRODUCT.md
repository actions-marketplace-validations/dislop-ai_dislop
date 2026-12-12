# dislop product brief

## Who uses it

Use dislop to check for AI slop before you send, publish or hand over work. A team sending a proposal can check the email for filler and open the attached slides to see where PowerPoint shrank the type. A developer reviewing a download page can catch a link that still points to `#`.

Try cutting the opening phrase of a release note. Keep any words that tell the reader when the change takes effect or who is exempt. An empty link needs a destination regardless of the wording. The check cannot tell who wrote the draft.

## What the result means

The CLI reports concrete defects separately from wording suggestions. Deterministic pack checks alone can report a `Defect`. An error fails the default check. A warning only blocks a run with `--fail-on warning`. A `Suggestion` can come from a local rule or an optional model review and never fails CI on its own.

A quiet report still needs a reader. If an edit changes who can approve an exception, the new text can pass every rule. `dislop verify` compares a revision with its source for changes such as missing numbers and links. Read the two versions together to check duties and exceptions. Look at rendered slides and pages, especially when the report says it skipped content.

## Where to start

- [Browser workbench](https://dislop.com/#workbench). Paste text or open a file. Local checks need no login. The browser has its own rule set, so use the CLI to reproduce a CI result.
- [Command line and GitHub Actions](https://dislop.com/guides/agent-cli-mcp-tutorial/). Run `npx --yes dislop demo` with Node.js 20 or later. Then run `dislop check draft.md --no-llm` with the installed CLI. The Python launcher also needs Node.js.
- [Agent setup](https://dislop.com/tools/index.md). The Markdown Skill provides examples. The local stdio MCP server runs on the same machine as its host. Using a hosted MCP tool sends its inputs to the server. The agent host has its own data policy.

## How checks are built

The Node.js kernel handles document parsing, locations, configuration and reporting. The 17 bundled packs live under `packs/<scope-or-lang>/<core|modality|genre>/<name>`. They contain the rules and examples. English and Chinese prose packs have separate tests. Keep generic checks narrow so a technical term or a repeated form label alone cannot fail a build.

Use `dislop packs list` to inspect the installed packs. Run `dislop packs lint <path>` on a custom pack. The SDK is available as `dislop/sdk`.

## Slogan

Cutting AI slop is real productivity.

See the [benchmark report](./benchmarks/REPORT.md) for measured coverage and the [migration notes](./docs/MIGRATION-TODO.md) for the current repository boundaries.
