---
content-type: reference-data
pack: literary-essay
tier: taste
version: 0.2.0
---

# Workbench preset: `literary-essay` — Literary Essay & Longform Narrative

This file describes a **browser-workbench preset**, a scenario grouping of rules used by the dislop.com workbench. It is not a v1.4.0 CLI pack: `dislop check --pack` accepts only the 17 built-in packs listed at https://dislop.com/rules/. Each rule below states what the v1.4.0 CLI does with its example.

本文件描述的是**浏览器工作台场景预设**，即 dislop.com 工作台按场景归组的规则，不是 v1.4.0 命令行规则包：`dislop check --pack` 只接受 https://dislop.com/zh/rules/ 列出的 17 个内置规则包。下面每条规则都写明了 v1.4.0 命令行对其示例的实际处理。

> Check for generic morals tacked onto a scene. Keep the writer’s observations and voice.

留意强行升华的结尾和空泛的对比，保留作者亲历的细节。

## `zh-essay-moralizing-ending`
- Tier: `taste` · Severity: `warning` · Family: `frame/ending`
- Modalities: `markdown, text, html, docx`
- EN: Moralizing summary formula flattens concrete scene observation at the end of a passage.
- ZH: 段尾出现说教升华套句，冲淡了前文的具体细节。
- Deletion Test (EN): If the ending only tells readers what to feel, stop at the last action or quote. Keep any new information or personal observation.
- Deletion Test (ZH): 如果末句只是在讲大道理，试着停在最后一个动作或一句对话上。保留作者自己的感受和新信息。
- CLI (v1.4.0): ZH deterministic · `zh/core/prose/moralizing-closer` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack zh/core/prose --no-llm`

```text
bad:  傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。这或许就是慢工出细活在喧嚣时代真正的意义所在。
good: 傍晚六点半，修表匠把拆下的三枚铜齿轮泡进煤油皿里，关掉台灯。
```

Atomic card: [zh-essay-moralizing-ending.md](../rules/zh-essay-moralizing-ending.md)

## `en-essay-moralizing-ending`
- Tier: `taste` · Severity: `warning` · Family: `frame/ending`
- Modalities: `markdown, text, html, docx`
- EN: Formulaic wistful conclusion tells the reader what to feel instead of ending on the scene.
- ZH: 英文感伤升华结语直接替读者总结情绪，削弱了叙事余味。
- Deletion Test (EN): If the ending only tells readers what to feel, stop at the last action or quote. Keep any new information or personal observation.
- Deletion Test (ZH): 如果末句只是在讲大道理，试着停在最后一个动作或一句对话上。保留作者自己的感受和新信息。
- CLI (v1.4.0): EN and ZH examples deterministic · `en/core/prose/moralizing-closer` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack en/core/prose --no-llm`

```text
bad:  At 6:15 a.m., the ferry deck smelled of wet rope and diesel. Ultimately, this reminds us that departures are always quieter than arrivals.
good: At 6:15 a.m., the ferry deck smelled of wet rope and diesel.
```

Atomic card: [en-essay-moralizing-ending.md](../rules/en-essay-moralizing-ending.md)

## `literary-negation-pivot`
- Tier: `taste` · Severity: `warning` · Family: `frame/negation-pivot`
- Modalities: `markdown, text, html, docx`
- EN: Formulaic `Not X, but Y` / `不是 A，而是 B` aphorism interrupts narrative texture.
- ZH: 套路化`不是 A，而是 B`金句打断叙事质感。
- Deletion Test (EN): Replace the abstract contrast with what the person actually did, said, or noticed.
- Deletion Test (ZH): 删掉抽象对比金句，改写人物实际做出的动作或看到的细节。
- CLI (v1.4.0): EN semantic, needs a model · prompt rule `en/core/prose/unprompted-negation` · `npx --yes dislop check draft.md --pack en/core/prose --engine byok`; ZH semantic, needs a model · prompt rule `zh/core/prose/unprompted-negation` · `npx --yes dislop check draft.md --pack zh/core/prose --engine byok`

```text
bad:  老周退休那天把用了二十年的旧刨子收进樟木箱底。那把刨子不是工具，而是手艺人的尊严。
good: 老周退休那天把用了二十年的旧刨子收进了樟木箱底。
```

Atomic card: [literary-negation-pivot.md](../rules/literary-negation-pivot.md)

## `literary-semicolon-tricolon`
- Tier: `taste` · Severity: `warning` · Family: `punctuation/tricolon`
- Modalities: `markdown, text, html, docx`
- EN: Balanced three-part semicolon sentence turns scene description into synthetic lyrical cadence.
- ZH: 单句连续用两个及以上分号排比景物或情绪，带有明显的生成式散文腔。
- Deletion Test (EN): Break the three-part balance into natural prose sentences and keep the one sensory detail that carries the scene.
- Deletion Test (ZH): 打破工整的三段分号排比，改成长短自然的叙述句，留住最具体的一两处感官细节。
- CLI (v1.4.0): EN deterministic · `en/genre/essay/semicolon-tricolon` (Suggestion, hint) · `npx --yes dislop check draft.md --pack en/genre/essay --no-llm`; ZH deterministic · `zh/genre/essay/semicolon-tricolon` (Suggestion, hint) · `npx --yes dislop check draft.md --pack zh/genre/essay --no-llm`

```text
bad:  街道两旁的树叶逐渐染上金黄；午后的阳光变得柔和而绵长；行人的衣领也悄然立了起来。
good: 午后阳光柔和，街道两旁的树叶已经发黄，路过的行人把衣领立了起来。
```

Atomic card: [literary-semicolon-tricolon.md](../rules/literary-semicolon-tricolon.md)

## `literary-rhetorical-qa`
- Tier: `taste` · Severity: `warning` · Family: `punctuation/rhetorical-qa`
- Modalities: `markdown, text, html, docx`
- EN: Staged self-answered rhetorical question ('Why does ...? Because ...') lectures the reader instead of showing the scene.
- ZH: 散文里出现自问自答式设问（`为什么……？因为……`），像主持词而非真实叙述。
- Deletion Test (EN): Cut the rhetorical question and describe what actually happened in the scene.
- Deletion Test (ZH): 删掉自问自答的铺陈，直接写现场发生了什么。
- CLI (v1.4.0): EN deterministic · `en/core/prose/rhetorical-self-qa` (Suggestion, moderate) · `npx --yes dislop check draft.md --pack en/core/prose --no-llm`; ZH semantic, needs a model · prompt rule `zh/core/prose/rhetorical-self-qa` · `npx --yes dislop check draft.md --pack zh/core/prose --engine byok`

```text
bad:  At 6:30 a.m. he brewed a cup of pour-over coffee. Why does brewing pour-over coffee feel so grounding? Because the deliberate pace invites us to pause.
good: At 6:30 a.m. he brewed a cup of pour-over coffee.
```

Atomic card: [literary-rhetorical-qa.md](../rules/literary-rhetorical-qa.md)

## `literary-narrative-frame`
- Tier: `taste` · Severity: `warning` · Family: `structure/narrative-frame`
- Modalities: `markdown, text, html, docx`
- EN: Sweeping era opener ('In an era defined by...') or uplifting takeaway closer wraps a personal essay in an LLM template.
- ZH: 以宏大时代背景起笔（`在快节奏的都市生活中……`）或未来式鸡汤收尾，给随笔套上了模板外壳。
- Deletion Test (EN): Delete the opening era backdrop and the closing takeaway; start directly inside the concrete time, place, or object.
- Deletion Test (ZH): 删掉开头`在当今/快节奏的时代`与结尾升华句，直接从具体时间、地点或器物写起。
- CLI (v1.4.0): EN semantic, needs a model · prompt rule `en/genre/essay/narrative-sandwich-frame` · `npx --yes dislop check draft.md --pack en/genre/essay --engine byok`; ZH semantic, needs a model · prompt rule `zh/genre/essay/narrative-sandwich-frame` · `npx --yes dislop check draft.md --pack zh/genre/essay --engine byok`

```text
bad:  In an era defined by relentless notifications, the street stays quiet before seven except for the milk truck. Moving forward, protecting small pockets of stillness remains essential for living with intention.
good: Before seven the street stays quiet except for the milk truck.
```

Atomic card: [literary-narrative-frame.md](../rules/literary-narrative-frame.md)
