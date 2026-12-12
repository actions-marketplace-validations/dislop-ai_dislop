---
slug: "remove-ai-slop-writing"
lang: "en"
title: "How to remove AI slop from writing with a deletion test"
navTitle: "Remove AI Slop From Writing"
description: "Compare a draft with a shorter edit. See why “up to 12 minutes” matters and how to check your changes locally with dislop."
summary: "Delete one phrase and read the sentence again. If the reader loses a fact or would act differently, put it back. In this export note, you can cut the opener and keep the retry condition."
category: "Writing & Editing"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 3
keywords: ["remove AI slop from writing", "deletion test", "cut filler words", "before and after editing", "plain technical writing"]
relatedRules: ["en-cliche-lexicon", "en-throat-clearing-opener", "negation-pivot-frame", "staccato-slogan-run", "semicolon-tricolon", "en-essay-moralizing-ending"]
relatedGuides: ["what-is-ai-slop", "deslop-pptx-docx", "linter-vs-detector-vs-skill"]
sources: ["google-tech-writing", "padmakumar-he-iclr-2024", "doshi-hauser-sciadv-2024"]
faqs:
  - q: "Can a list of banned words remove AI slop?"
    a: "Use a list to find phrases worth reading again. It can’t tell you whether deleting “up to” turns a time limit into a promise."
  - q: "Should I remove repeated words?"
    a: "Keep a repeated name or status label when a reader might see either instruction on its own. A synonym can make one status look like two."
  - q: "Does a clean check prove a person wrote the text?"
    a: "No. A clean result means the active rules found no matches. It tells you nothing about who wrote the draft."
---

## 1. Cut the opener

**Draft**

```text
It is worth noting that exports can take up to 12 minutes for workspaces with more than 500,000 rows. Retry only if the status is Failed.
```

**Edit**

```text
Exports can take up to 12 minutes for workspaces with more than 500,000 rows. Retry only if the status is Failed.
```

The first five words tell readers to pay attention. Cutting them leaves the instructions intact. Try both versions in the [local workbench](https://dislop.com/#workbench). Paste one at a time into “My draft”. The browser flags the opener in the first version.

## 2. Test what the reader would do

Imagine an export with 600,000 rows. Eight minutes in, the status still says Running. The reader should wait. If the status changes to Failed, the reader can retry.

Keep “up to”. Without it, 12 minutes sounds like the expected duration. Keep “more than 500,000 rows” too. The note gives no estimate for smaller workspaces.

Replacing the last sentence with “Retry after 12 minutes” would tell the reader to submit another request even if the first one is still running.

![Compare the export note with the edit and check the time limit.](demo:workbench-live)

Try the same test on a field note. “Offline sync stores up to 120 photos locally until the device reconnects.” Cutting “locally” hides where the photos are. Cutting “until the device reconnects” hides how long they stay there.

## 3. Check the edit against the original

In the browser, paste the draft, cut the opener and change 12 to 2. Open “Compare with original” in the notes. On a phone, tap “Results” first. The workbench underlines the two different time limits. Restore 12 and check when the reader can retry.

Save the draft as `draft.md` and the edit as `revised.md`. With dislop v1.3.8 installed, run these commands in the folder containing both files.

```bash
dislop check draft.md --no-llm
```

The CLI suggests cutting the opener and exits with `0`. The browser and CLI use different rules, so their other suggestions can differ. The [setup guide](https://dislop.com/guides/agent-cli-mcp-tutorial/) includes a sample you can run without preparing any files.

```bash
dislop verify draft.md revised.md
```

The edit above passes. Change 12 to 2 in the edit and rerun `verify`. It reports the missing 12 and returns `1`.

Restore 12 and change “Retry only if the status is Failed” to “Retry unless the status is Failed”. In v1.3.8 that edit also passed. Read both instructions with the status set to Running. The new one tells the reader to retry, reversing the original rule.

![A second example catches a retry limit changed from 8 to 3 and a missing 42 ms wait.](demo:fix-verify)
