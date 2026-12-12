---
slug: "what-is-ai-slop"
lang: "en"
title: "What is AI slop? Examples of low-quality AI content"
navTitle: "What Is AI Slop?"
description: "AI slop is low-quality content made with AI, often in bulk. See how to flag a missing measurement in a sample report and explain what’s still unknown."
summary: "AI slop is low-quality content generated with AI, often in bulk. A travel guide that praises the local bus service but never gives the promised timetable is one example. The missing times tell you what to fix. They can’t tell you who wrote the guide."
category: "Fundamentals"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 3
keywords: ["what is AI slop", "AI slop meaning", "AI slop examples", "how to spot AI slop", "AI writing"]
relatedRules: ["chatbot-artifact", "en-cliche-lexicon", "negation-pivot-frame", "ui-ai-gradient", "slide-word-wall"]
relatedGuides: ["remove-ai-slop-writing", "fix-ai-slop-web-ui", "deslop-pptx-docx"]
sources: []
faqs:
  - q: "Does using AI automatically make an article slop?"
    a: "No. A useful timetable can start as an AI draft. Check the route, direction and date against the operator’s schedule before you publish it."
  - q: "Can a word like “delve” prove that AI wrote a page?"
    a: "No. People use that word too. If a sentence promises to explore a subject and the next sentence does it, try cutting the introduction."
  - q: "How do I check a claim about most teams?"
    a: "Ask for the original survey. Check which teams were surveyed, how many answered the question and how many gave that answer. If the survey covered one department, say so."
---

[Try a sample report in the workbench](https://dislop.com/#try=unfilled-placeholder) and look for the missing latency figure.

## 1. What counts as AI slop

[Merriam-Webster](https://www.merriam-webster.com/dictionary/slop) emphasizes poor quality and mass production. [Simon Willison](https://simonwillison.net/2024/May/8/slop/) describes the experience of receiving AI output that nobody took the time to review.

The term can apply to pictures and video too. Imagine a series of AI-generated travel clips that use the same invented skyline for every city. Someone planning a trip could mistake those buildings for landmarks.

## 2. How to spot a problem you can fix

Start with what a reader came to do. In the bus example, look for the last departure in your direction. A timetable for the opposite direction can be more misleading than a blank page.

| Example | What to check |
|---|---|
| A release note calls an export “instant” | Compare the claim with a timed run on a large file. |
| A product page promises exports in seconds | Check the timing data along with the file size and row count used in the test. |
| A slide says sales doubled | Look for the two periods and the sales figure for each. |

In the example below, a CSV export can take up to 12 minutes for workspaces above 500,000 rows. Cutting “up to” turns a maximum into a fixed wait. Cutting the row count makes the limit sound universal.

![Compare a CSV export notice before and after editing. Keep the 12-minute limit and the condition that it applies above 500,000 rows.](demo:workbench-live)

## 3. Try a check on a sample report

[Open the sample in the dislop workbench](https://dislop.com/#try=unfilled-placeholder). Look for the two measurements and see which one is missing.

Read **Before**. The Q3 test covered 14 gateways. The workbench flags the placeholder where the p95 latency should be.

Now read **After**. The count stays at 14. The next sentence reads “The p95 latency still needs confirmation.” The placeholder is gone. To find out whether the gateways got faster, check the original measurements.

To [check your own draft](https://dislop.com/#workbench), paste a paragraph into “My work.” The free local check runs in your browser without signing in or uploading the draft. Compare any revision with the original before publishing.

## 4. What the research measured

[Kobak and colleagues](https://arxiv.org/html/2406.07016v5) tracked changes in word use across more than 15 million English-language abstracts in PubMed. They estimated that authors used language models to write or edit at least 13.5% of the 2024 abstracts in their sample. The study didn’t rate the quality of those abstracts. The authors say their method cannot identify which individual abstracts passed through a model.

## References

- [Merriam-Webster’s definition of “slop”](https://www.merriam-webster.com/dictionary/slop)
- [Simon Willison on unwanted AI-generated content](https://simonwillison.net/2024/May/8/slop/)
- [Kobak and colleagues on vocabulary changes in biomedical abstracts](https://arxiv.org/html/2406.07016v5)
