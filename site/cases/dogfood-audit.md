---
content-type: reference-data
version: 1.3.8
---

# How we checked this site

We ran `dislop check site/ --no-llm --fail-on warning` and read the flagged passages. The suggestions in `llms-full.txt` point to examples of writing we want readers to recognize. We kept those examples.

The [previous homepage](https://github.com/dislop-ai/dislop/blob/v1.3.6/site/index.html) said dislop “runs offline by default.” The setup instructions covered the CLI, but a reader pasting text into the browser still had to guess where it went. The current page spells out the difference. Local checks run in this tab. Cloud review sends the draft to a server.

## What we check by hand

1. Switch the [homepage example](https://dislop.com/) to After and choose “Open in workbench.” Only the host can pin a recording. Unpinned recordings expire 90 days after the meeting. Switch back to Before and copy the instructions. Check that the agent gets advice on the chatbot reply, the stock opener and the missing support address. The draft itself stays out of the instructions.

2. In the [workbench](https://dislop.com/#workbench), choose “Example” and select “Archive lending rules.” Each clause names the borrower so a reader can quote it on its own. Keep the return deadline and the restriction on lending.
3. Pause a demo on its result. The playback controls should leave the exit code visible, including on a phone.

## 本站自查

首页原来只说校对工具会做什么，没说贴进去的稿子会发到哪里。新版把这件事说清楚了。本地检查在浏览器里完成，使用云端审校才会把稿件发给服务器。

切到首页示例的“改后”，确认 30 秒的时限仍只适用于商品改价和上下架。类目调整要等到夜间。客服电话留给发布人核实。

在[中文工作台](https://dislop.com/zh/#workbench)选“示例”，打开“条款中需要保留的重复”。两条规定都写明了“借阅人”，单独引用时也能看出谁该在当日闭馆前归还原件，谁不能把原件转借给别人。
