---
content-type: reference-data
version: 1.3.8
---

# CLI, Git Diff, Hooks & CI (`v1.3.8`)

## Local checks with Node.js 20 or later

`npx` may download the package. No `init` step is required. The [setup guide](https://dislop.com/guides/agent-cli-mcp-tutorial/) walks through the sample output.

```bash
# Try a sample release note
npx --yes dislop demo

# Check a folder offline (Exits 1 on unresolved Defect: error; Suggestions Exit 0)
npx --yes dislop check . --no-llm

# Deterministic check only, treating Defect: warning as CI blocking (optional --genre tech-doc|essay|social-post|wechat-im)
npx --yes dislop check . --no-llm --genre tech-doc --fail-on warning

# Select changed files and check their full contents, including unchanged lines
npx --yes dislop check --changed --no-llm --format github --report-unused-ignores
npx --yes dislop check --since origin/main --no-llm --format sarif > dislop.sarif

# Interactive git-add-p style hunk review, or auto-apply verified safe fixes
npx --yes dislop fix draft.md
npx --yes dislop fix draft.md --auto

# Compare a revision with the original file or Git version
npx --yes dislop verify before.md after.md
npx --yes dislop verify --git HEAD draft.md

# Inspect all 17 built-in Packs (5 core, 6 modality, 6 genre), lint custom .pack.md, and check routing
npx --yes dislop packs list
npx --yes dislop packs show en/genre/tech-doc
npx --yes dislop packs lint ./my-pack.pack.md
npx --yes dislop doctor --json

# Extract a deterministic personal voice baseline offline (0 network calls)
npx --yes dislop voice extract sample1.md sample2.md
```

## Exit Codes

- `0`: Pass (zero unresolved `Defect` items at or above `--fail-on`; editorial `Suggestion`s never fail CI).
- `1`: Unresolved `Defect` met or exceeded `--fail-on`, Fact Gate failure in `dislop verify`, or manifest violation in `dislop packs lint`.
- `2`: Invalid flags, missing path, auth failure, missing Ollama on `dislop model pull`, or unreadable explicit file.

## Optional: End-of-Turn Agent Hooks (Off by Default)

`dislop` does not install per-edit hooks by default, since blocking every `Write` or `Edit` call interrupts mid-draft editing. Most teams run `dislop check` via `SKILL.md` before final delivery or in CI (`--format github` / `.pre-commit-hooks.yaml`).

If you want an opt-in end-of-turn check in Claude Code, Codex, or Cursor, `dislop init --hooks` defaults to `--mode stop` and merges an `npx --yes dislop hook` entry non-destructively into the host config (no global install required):

```bash
npx --yes dislop init --hooks claude                  # default: --mode stop (end-of-turn Stop hook only)
npx --yes dislop init --hooks claude --mode post-tool # opt-in: strict per-edit PostToolUse blocking
```

On `Stop` events, `dislop hook` exits `0` immediately when `stop_hook_active` is `true` (preventing retry loops), scans only deliverables modified in the last 60 seconds (bounded to `<= 15ms` and `<= 1000` entries while respecting `.dislop.json` `ignore`), and returns compact `--format agent` feedback only when unresolved `Defect`s meet `--fail-on` (exit `2` + `stderr` for Claude Code/Codex; JSON `{"followup_message": "..."}` on `stdout` with exit `0` for Cursor `stop`):

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npx --yes dislop hook --fail-on error"
          }
        ]
      }
    ]
  }
}
```
