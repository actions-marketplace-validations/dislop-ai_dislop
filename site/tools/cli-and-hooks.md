---
content-type: reference-data
version: 1.2.0
---

# CLI, Git Diff, Hooks & CI (`v1.2.0`)

## Node.js 20+ Micro-Kernel (Shipped, Zero Dependencies)

```bash
# Check a folder offline (Exits 1 on unresolved Defect: error; Suggestions Exit 0)
npx --yes dislop check .

# Deterministic check only, treating Defect: warning as CI blocking (optional --genre tech-doc|essay|wechat-im)
npx --yes dislop check . --no-llm --genre tech-doc --fail-on warning

# Check only modified git lines or changed files since origin/main
npx --yes dislop check --changed
npx --yes dislop check --since origin/main --no-llm --format sarif > dislop.sarif

# Install native post-edit dislop hook into Claude Code, Codex, or Cursor settings
npx --yes dislop init --hooks claude

# Interactive git-add-p style hunk review, or auto-apply verified safe fixes
npx --yes dislop fix draft.md
npx --yes dislop fix draft.md --auto

# Deterministic Fact Gate comparing original vs. edited revision (or git HEAD)
npx --yes dislop verify before.md after.md
npx --yes dislop verify --git HEAD draft.md

# Inspect all 16 built-in Packs (5 core, 6 modality, 5 genre), lint custom .pack.md, and check routing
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

## Native Agent Hooks (`dislop hook` & `dislop init --hooks`)

Install once globally (or invoke via `npx --yes dislop hook`) and merge the hook entry non-destructively into Claude Code, Codex, or Cursor settings:

```bash
npm install -g dislop
dislop init --hooks claude
```

`dislop hook` parses `PostToolUse` JSON on stdin (`Write`, `Edit`, `MultiEdit`, or non-read-only `Bash` commands with bounded recent-file scans), runs deterministic offline checks, and returns structured post-write feedback on exit `2` when unresolved `Defect`s appear:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit|Bash",
        "hooks": [
          {
            "type": "command",
            "command": "dislop hook --fail-on error"
          }
        ]
      }
    ]
  }
}
```
