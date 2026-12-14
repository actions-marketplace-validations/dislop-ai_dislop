---
content-type: reference-data
version: 1.4.0
snapshot: 2026-12-13
---

# Ask an agent to revise or review a file

Use a host approved for your material. A remote chat service receives whatever you send it. An agent with access to the original can run dislop directly. If it cannot run dislop, the [workbench](https://dislop.com/#workbench) can copy file names, locations and editing notes without the draft.

## Revision

```text
Run dislop check draft.md --no-llm --format agent locally. If you need the original, ask for it.
Edit a copy using the findings. Fix defects first and weigh each suggestion in context.
Start with what the reader needs to know or do. Remove replies addressed to the writer.
Replace vague claims with facts from the source. Keep the author’s voice.
Fill placeholders only from verified material. Keep any known conditions on the same line.
Save the revision as revised.md. Recheck it and run dislop verify draft.md revised.md.
Compare figures, units, deadlines and exceptions with the original.
Return the revised copy first. List questions that need answering before publication separately.
```

```text
请在本机运行 dislop check draft.md --no-llm --format agent。没有原件请先向我索取。
保留原件，根据检查结果另存一版改稿。先修硬伤，再结合上下文逐条判断建议。
从读者要知道的事实或要做的事写起，去掉对提问者说的 AI 导语。
用原稿里有依据的事实替换套话，保留作者的语气。
占位符只用核实过的信息补全。同一句里已有的条件要留下。
改稿另存为 revised.md。复查改稿，再运行 dislop verify draft.md revised.md。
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
