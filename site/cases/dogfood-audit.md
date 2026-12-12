---
content-type: reference-data
version: 1.3.7
---

# How we checked this site

We ran `dislop check site/ --no-llm --fail-on warning` and read the flagged passages. The suggestions in `llms-full.txt` point to examples of writing we want readers to recognize. We kept those examples.

The homepage needed a separate read. Our old introduction said a proofreader would check every number and link. It left out what happens to a private draft. The new introduction says that local checks run in the browser. Cloud review sends the text to a server.

## What we check by hand

1. Open the release note in the [workbench](https://dislop.com/#workbench). Compare the retry limit, the time window and the retention period before and after editing.
2. Select the loan terms example. The shorter version replaces a specific deadline with “promptly.” A local style check can miss that change.
3. Pause a demo on its result. The playback controls should leave the exit code visible, including on a phone.

## 本站自查

首页原来只说校对工具会做什么，没说贴进去的稿子会发到哪里。新版把这件事说清楚了。本地检查在浏览器里完成，使用云端审校才会把稿件发给服务器。

在[中文工作台](https://dislop.com/zh/#workbench)里打开借阅条款，看看“当日闭馆前”改成“及时”后少了什么。即使两版都没触发规则，归还期限也已经变了。
