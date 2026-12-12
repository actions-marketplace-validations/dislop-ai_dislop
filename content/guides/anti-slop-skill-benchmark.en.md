---
slug: "anti-slop-skill-benchmark"
lang: "en"
title: "How 4 anti-slop skills revised 30 samples"
navTitle: "4-Skill 30-Task Benchmark"
description: "Compare four writing skills on 30 English and Chinese samples. See which details an agent kept in a release note and which claims still need a source."
summary: "On 15 English samples, 12 drafts passed every check with humanizer alone. With a dislop review, 14 passed. The release note below shows why two words, “up to,” matter to customers timing an export."
category: "Selection & Benchmarks"
published: "2026-11-24"
updated: "2026-12-12"
readingMinutes: 4
keywords: ["anti-slop benchmark", "humanizer vs stop-slop vs dislop", "AI writing skills", "agent revision", "fact checking"]
relatedRules: ["chatbot-artifact", "unsourced-attribution"]
relatedGuides: ["linter-vs-detector-vs-skill", "agent-cli-mcp-tutorial", "deslop-pptx-docx"]
sources: []
faqs:
  - q: "Why check a draft that passed?"
    a: "The checks can confirm that a value survived the edit. A claim about what most teams do still needs a survey and a sample size. One Chinese draft passed with that claim but gave no source."
  - q: "Do the 30 samples include controls?"
    a: "Yes. Each language included 3 controls. No group triggered the overediting rule on those samples. Three controls per language offer little evidence about how a skill will handle a new document."
  - q: "How can I check the counts in the tables?"
    a: "Open the v0.8.3 raw data and count records where allClear is true for each language and trial. A true repairTriggered value means the model was asked to revise. The script may still have kept the first draft."
---

## 1. Samples and editing process

On 2026-11-23 we tested four writing skills with `gemini-3.5-flash`. We used humanizer and stop-slop for English, Humanizer-zh and lieflat for Chinese. Each language had 15 samples, including 3 controls that should stay unchanged. They covered release notes, technical writing, HTML pages and XML excerpts from Word and PowerPoint files.

We ran each skill on its own, then ran a separate trial with dislop checking the work. When the check flagged a problem, the model could try once more. The script scored the second draft before deciding whether to keep it. The two trials could use different numbers of model calls.

## 2. How many samples passed

A pass means the final text met all the criteria in the dislop scoring script at the time. The last column counts samples sent back to the model for a second draft. We also scored the originals.

### English Track (`15` Tasks)

| Trial | Passed | Retry requested |
| --- | ---: | ---: |
| Original | 3/15 | — |
| humanizer | 12/15 | — |
| humanizer + dislop | 14/15 | 4/15 |
| stop-slop | 11/15 | — |
| stop-slop + dislop | 13/15 | 3/15 |
| dislop Skill + CLI | 14/15 | 3/15 |

### Chinese Track (`15` Tasks)

| Trial | Passed | Retry requested |
| --- | ---: | ---: |
| Original | 3/15 | — |
| Humanizer-zh | 7/15 | — |
| Humanizer-zh + dislop | 10/15 | 7/15 |
| lieflat | 6/15 | — |
| lieflat + dislop | 9/15 | 7/15 |
| dislop Skill + CLI | 13/15 | 4/15 |

We used one model and our own scoring rules. An extra chance to revise may account for some of the difference between trials.

## 3. What the release note kept

Release note `rev-en-01-release-note`, edited with humanizer alone.

**Before**

```text
Certainly! Here is the launch note. It's worth noting that CSV exports are a game-changer, finishing in up to 12 minutes for workspaces above 500,000 rows.
```

**After**

```text
CSV exports finish in up to 12 minutes for workspaces above 500,000 rows.
```

The agent removed the chatbot introduction and the praise. It kept “up to” and “above 500,000 rows.” A customer with exactly 500,000 rows falls outside that claim.

Give the agent a specific instruction. “Keep the time limit and the row threshold together. Check that 12 minutes still means the maximum and that the claim covers only workspaces above 500,000 rows. Ask for the timing data before promising a faster export.”

## 4. Recalculate the results

Extract the v0.8.3 source into a separate directory. Run these commands from the root of that copy. The first rewrites its result files. The second checks the totals.

```bash
node scripts/run_ecosystem_benchmark.mjs --rescore-saved
python3 benchmarks/verify_ecosystem_numbers.py
```

The scripts use 180 saved records, including 30 originals. They run offline without calling the model again.

## References

- [v0.8.3 source and replay scripts](https://github.com/dislop-ai/dislop/tree/v0.8.3)
- [Originals and revisions for all 30 samples](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-raw.json)
- [Full scores by trial](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-summary.json)
- [Repositories and tested versions for the four skills](https://github.com/dislop-ai/dislop/blob/v0.8.3/benchmarks/results/ecosystem-benchmark-manifest.json)
- [Scoring criteria and calculations](https://github.com/dislop-ai/dislop/blob/v0.8.3/scripts/run_skill_benchmark.mjs)
