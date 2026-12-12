---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Ask an agent to review one file

Use a host approved for your draft. A remote chat service receives the text you give it. These examples ask for a read-only check.

```text
Read https://dislop.com/llms.txt. Check draft.md locally with dislop check draft.md --no-llm. Keep the file unchanged. Report defects with locations, list suggestions separately and mention any skipped content. If the CLI is unavailable, say so.
```

```text
请读 https://dislop.com/llms.txt，在本机运行 dislop check draft.md --no-llm。保留原稿，列出硬伤和位置，另列措辞建议和跳过的内容。没有命令行时请说明。
```

## When you can only review manually

Review the file that will reach the reader. Label the result as a manual review.

- For text, look for chat greetings and unfinished fields. Compare the revision with the source for deadlines, responsibilities and exceptions.
- For a website, follow each primary action to its result. Check whether the user can recover from a failed action and see what a link will share.
- For slides, inspect the rendered deck at presentation size. Look for text that shrank or wrapped unexpectedly. Compare any figures with their source.

A command result or manual review covers only the content actually inspected.
