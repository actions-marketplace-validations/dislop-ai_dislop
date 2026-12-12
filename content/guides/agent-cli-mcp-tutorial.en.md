---
slug: "agent-cli-mcp-tutorial"
lang: "en"
title: "Check AI drafts locally or in GitHub Actions"
navTitle: "Agent, CLI & CI Setup"
description: "Run dislop on a sample release note, check your own file locally, and see when Claude Code, Codex or Cursor sends text to a remote MCP server."
summary: "With Node.js 20 or later, run this command in a terminal. It checks a sample release note without changing your files. You can skip `dislop init` and sign-in."
category: "Setup & CI"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 4
keywords: ["dislop CLI", "Claude Code", "Codex", "Cursor MCP", "GitHub Actions", "AI slop linter"]
relatedRules: ["chatbot-artifact", "unfilled-placeholder", "eng-pr-diff-parrot", "eng-shallow-root-cause", "eng-vague-action-item"]
relatedGuides: ["fix-ai-slop-web-ui", "deslop-pptx-docx", "linter-vs-detector-vs-skill"]
sources: ["agentskills-spec", "llmstxt-specification"]
faqs:
  - q: "Can I run dislop without an agent?"
    a: "Yes. Run the CLI directly, or paste text into the browser workbench. Its local rules run in your tab and can differ from the CLI rules."
  - q: "Can an old issue fail a pull request?"
    a: "Yes. If you change the last line of a file, an unresolved error on the first line can still fail the check. The comparison selects whole files."
  - q: "Does a free MCP check upload my draft?"
    a: "A check on the hosted server sends the submitted text to dislop.com even when it costs zero credits. For private drafts, run the installed CLI with --no-llm in a local terminal."
---

```bash
npx --yes dislop demo
```

The demo prints `exit 1` because the sample contains a chat greeting and an unfinished link. A later edit changes 8 attempts to 3 and drops 42 ms. Look for `ok=false` on that edit and `ok=true` on the version that keeps both values. The demo itself exits with `0`.

## 1. Check your own file

Replace `draft.md` with your file path. The check is read-only. `npx` may download the package. If the CLI is already on your path, `dislop check draft.md --no-llm` runs the same rules without sending your draft to a model.

```bash
npx --yes dislop check draft.md --no-llm
```

By default, an unresolved `Defect` marked `error` returns `1`. A wording `Suggestion` alone returns `0`. A missing file returns `2`. If a file was skipped, inspect it separately.

![Removing a chat greeting changes the exit code from 1 to 0 even with a wording suggestion left.](demo:cli-check)

Keep a copy of the original. After editing, compare the two files for changes to numbers and links.

```bash
npx --yes dislop verify draft.md revised.md
```

If the original is in Git, use `npx --yes dislop verify --git HEAD draft.md` instead. Check deadlines and exceptions against the original even if the command passes.

## 2. Use dislop with an agent

### Give Claude Code, Codex or Cursor writing examples

The dislop Skill is a set of Markdown instructions and examples. This command installs the Skill without registering an MCP server.

```bash
npx --yes skills add dislop-ai/dislop --skill dislop
```

For a web chat without a shell, share the [agent index](https://dislop.com/llms.txt) and ask for a review of a public excerpt. A chat response alone cannot confirm that the CLI ran.

### Run a local MCP server

For a client that accepts `mcpServers` JSON, use this configuration to start dislop over standard input and output (stdio). The local `dislop_check` tool runs rules without a model by default.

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

Your agent may send tool output to its own model. If the draft must stay on your machine, use a local terminal outside the agent.

### Connect to hosted MCP

The full [plugin bundles](https://github.com/dislop-ai/dislop/blob/v1.3.8/llms-install.md) register `https://dislop.com/mcp/oauth`. Calling a remote checker sends text to dislop.com. The CLI flag `--no-llm` applies only to that CLI run.

For public drafts, the [hosted server](https://dislop.com/.well-known/mcp/server-card.json) offers `dislop_check`, `dislop_verify` and `dislop_rules` without a login or credits. To use it without a plugin, choose the remote configuration below in place of the local one.

```json
{
  "mcpServers": {
    "dislop": {
      "type": "http",
      "url": "https://dislop.com/mcp"
    }
  }
}
```

For cloud review and rewriting, sign in with OAuth 2.1 at `https://dislop.com/mcp/oauth` in a supported client. A free account includes 30 credits a month. See [client settings for Claude Code, Codex and Cursor](https://dislop.com/tools/mcp-sdk-api.md).

## 3. Check pull requests in GitHub Actions

From a branch with `origin/main` available, preview which issues CI could report. Substitute your base branch if it differs.

```bash
npx --yes dislop check --since origin/main --no-llm --fail-on error
```

`--since` checks the full contents of changed files. In a local checkout it also includes untracked files that pass the file filters.

Save this workflow as `.github/workflows/dislop.yml`. Fetching the full history makes the base branch available. The [dislop action](https://github.com/dislop-ai/dislop/blob/v1.3.8/action.yml) runs on the runner with `--no-llm` and prints GitHub annotations.

```yaml
name: dislop
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: dislop-ai/dislop@v1.3.8
        with:
          since: origin/${{ github.base_ref }}
          fail-on: error
          format: github
```

To block warning-level Defects too, set `fail-on: warning`. Suggestions still leave the build green. For technical docs, add `--genre tech-doc` to a CLI check or set `genre: tech-doc` in the action. Rules that evaluate an incident report’s reasoning need a model and stay off with `--no-llm`.

The optional Claude Code hook in this video runs at the end of a turn. The workflow above works without hooks.

![Check a rollout note in a pull request, remove the greeting and compare the schedule with the draft.](demo:agent-workflow)
