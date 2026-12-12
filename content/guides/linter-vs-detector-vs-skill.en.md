---
slug: "linter-vs-detector-vs-skill"
lang: "en"
title: "AI slop linters vs. AI detectors and writing skills"
navTitle: "Linter vs. Detector vs. Skill"
description: "Compare what each tool tells you about a draft. Run dislop on a release note to see which line fails CI and which edit is optional."
summary: "To find a line to edit, use a linter. To show an agent how your team writes release notes, give it a writing skill with examples. An AI detector estimates whether a model generated the text. Its score alone can’t tell you which line to cut."
category: "Selection & Benchmarks"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 3
keywords: ["AI slop linter", "AI text detector", "writing skill", "Vale", "dislop"]
relatedRules: ["chatbot-artifact", "ui-dead-control"]
relatedGuides: ["what-is-ai-slop", "remove-ai-slop-writing", "agent-cli-mcp-tutorial"]
sources: ["agentskills-spec", "vale-cli", "fast-detect-gpt", "binoculars-detector"]
faqs:
  - q: "Can a writing skill run a linter?"
    a: "Yes, if the agent can run commands. A skill can include a script or instructions to call the linter. Look for the file name and exit code in the run log to confirm that the check ran."
  - q: "Should we replace Vale with dislop?"
    a: "Keep Vale if its rules cover your needs. Before adding dislop, try both on a past release with a known mistake and check whether dislop catches anything your existing rules missed."
  - q: "Will a gradient or a row of badges fail CI?"
    a: "In separate dislop 1.3.8 tests, a purple-to-pink gradient and four rounded badges each produced a Suggestion. Both checks returned 0 even with --fail-on warning. A placeholder link can fail the same check."
---

## 1. Choose by the task

| What you need | Where to start |
|---|---|
| Draft a release note in your team’s voice | Put an approved note in a [writing skill](https://agentskills.io/specification). Ask the agent to lead with the measured change. |
| Keep product names consistent | Use [Vale](https://github.com/vale-cli/vale) with your team’s vocabulary. |
| Catch a chat greeting left in a release note | Run dislop on the file. It shows the line and the rule that matched. |
| Study whether a passage may be machine-generated | Check how the detector defines its score before interpreting it. |

## 2. What a detector score means

The [Fast-DetectGPT](https://github.com/baoguangsheng/fast-detect-gpt) demo reports an estimated probability. [Binoculars](https://github.com/ahans30/Binoculars) compares a score with a threshold to assign a label. Reading both numbers as percentages would be misleading.

For an editor, a greeting might be a stray line in a release note or part of a quote in a support transcript. The document’s purpose determines whether to keep it.

## 3. Check a release note

Save these two lines as `draft.md`.

```text
Certainly, here is your draft.
It is worth noting that p95 latency fell to 14 ms.
```

With [dislop installed](https://dislop.com/#surfaces), run this command in the same directory. It checks the file locally and leaves it unchanged.

```bash
dislop check draft.md --no-llm --fail-on warning
```

In dislop 1.3.8, line 1 triggers a `chatbot-artifact` error. The command returns `1`, so a CI step running this command fails. Line 2 gets a `throat-clearing` Suggestion for the opening phrase.

Keep the original. Copy line 2 into `revised.md` and run `dislop check revised.md --no-llm --fail-on warning`. It returns `0`. The suggestion remains. The `--fail-on warning` option makes warning-level Defects fail the check. Suggestions stay optional.

A shorter version would read “p95 latency fell to 14 ms.” Now try a typo. Replace the contents of `revised.md` with “p95 latency fell to 41 ms.” The same check returns `0` again. Compare the files to catch the missing value.

```bash
dislop verify draft.md revised.md
```

This returns `1` and reports that `14` disappeared. Check the test report to confirm which value is correct.

For a web page, run `dislop check index.html --no-llm --fail-on warning` on your HTML file. A download link with `href="#"` and no click handler triggers an error. Open the corrected link to check that it downloads the right report.
