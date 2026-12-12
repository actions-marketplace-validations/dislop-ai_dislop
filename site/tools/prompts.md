---
content-type: reference-data
version: 1.3.8
snapshot: 2026-12-12
---

# Ask an agent to revise or review a file

Use a host approved for your material. A remote chat service receives whatever you send it. The [workbench](https://dislop.com/#workbench) can copy instructions with file names and locations without copying the draft. Paste those instructions into a chat with an agent that can already see the original.

## Revision

```text
Keep the original and give me a separate revision. If you need the original, ask for it.
Start with what the reader needs to know or do. Remove replies addressed to the writer.
Replace vague claims with facts from the source. Keep the author’s voice.
Fill placeholders only from verified material. Keep any known conditions on the same line.
Run dislop check draft.md --no-llm locally on the original and repeat on the revision if available.
Compare figures, units, deadlines and exceptions with the original.
Return the revised copy first. List questions that need answering before publication separately.
```

```text
保留原件，另给一版改稿。没有原件请先向我索取。
从读者要知道的事实或要做的事写起，去掉对提问者说的 AI 导语。
用原稿里有依据的事实替换套话，保留作者的语气。
占位符只用核实过的信息补全。同一句里已有的条件要留下。
本机如有 dislop，请用 dislop check draft.md --no-llm 检查原稿，改完再查一遍。
逐项核对数字、单位、期限、适用范围和例外。先给改稿，发布前还要确认的问题另列。
```

## Review only

```text
Read https://dislop.com/llms.txt. Check draft.md locally with dislop check draft.md --no-llm. Keep the file unchanged. Report defects with locations, list suggestions separately and mention any skipped content. If the CLI is unavailable, say so.
```

```text
请读 https://dislop.com/llms.txt，在本机运行 dislop check draft.md --no-llm。保留原稿，列出硬伤和位置，另列措辞建议和跳过的内容。没有命令行时请说明。
```

## Verify the result

Run `dislop verify draft.md revised.md` if you have both files. Confirm that a limit still applies to the same people and that the next step works. Inspect rendered slides, pages and documents at the size readers will see. Identify any checks you could only perform manually.
