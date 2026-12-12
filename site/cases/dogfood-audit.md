---
content-type: reference-data
version: 1.3.8
---

# How we checked this site

We ran `dislop check site/ --no-llm --fail-on warning` and read the flagged passages. The suggestions in `llms-full.txt` point to examples of writing we want readers to recognize. We kept those examples.

The [previous homepage](https://github.com/dislop-ai/dislop/blob/v1.3.6/site/index.html) said dislop “runs offline by default.” The setup instructions covered the CLI, but a reader pasting text into the browser still had to guess where it went. The current page spells out the difference. Local checks run in this tab. Cloud review sends the draft to a server.

## What we check by hand

1. Switch the [homepage example](https://dislop.com/) to After. The first sentence gives the 90-day deadline. The second tells readers who can pin a recording. Choose “Compare edits” and try “Flawed edit.” Both edits get zero style matches. Only the flawed edit loses the deadline. The CLI catches that loss with `dislop verify`. Read the original to see who can pin a recording.
2. In the [workbench](https://dislop.com/#workbench), choose “Example” and select “Archive lending rules.” The flawed edit replaces the return deadline with “promptly.” The workbench flags neither version. `dislop verify` also passes this edit, even though a borrower could now return the documents a day later.
3. Pause a demo on its result. The playback controls should leave the exit code visible, including on a phone.

## 本站自查

首页原来只说校对工具会做什么，没说贴进去的稿子会发到哪里。新版把这件事说清楚了。本地检查在浏览器里完成，使用云端审校才会把稿件发给服务器。

在[中文工作台](https://dislop.com/zh/#workbench)里选“示例”，打开“条款中需要保留的重复”，看看“当日闭馆前”改成“及时”后少了什么。即使两版都没触发规则，归还期限也已经变了。
