import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { auditText, resolveEffectivePack } from "../site/engine/core.mjs";
import { PACKS_BY_ID } from "../site/engine/packs-data.mjs";

function controls(text, modality = "markdown") {
  const pack = resolveEffectivePack(modality === "html" ? "deck-and-ui" : "business-brief", PACKS_BY_ID);
  return auditText(text, { modality, pack }).findings.filter((f) => f.ruleId === "ui-dead-control");
}

test("workbench catches pasted placeholder links and highlights the original text", () => {
  const draft = '📎 [Report]()\n[Notes]( # ) and <a href="#">Open</a>';
  const hits = controls(draft);
  assert.deepEqual(hits.map((h) => [h.line, h.kind, h.severity, h.match]), [
    [1, "defect", "error", "[Report]()"],
    [2, "defect", "warning", "[Notes]( # )"],
    [2, "defect", "error", '<a href="#">'],
  ]);
  for (const h of hits) assert.equal([...draft].slice(h.span.start, h.span.end).join(""), h.match);
  assert.equal(controls("[Notes](#)", "text").length, 1);
  assert.equal(controls('A &amp; B <a href="">Open</a>', "html")[0].match, '<a href="">');
});

test("workbench leaves working links, handlers and examples alone", () => {
  const draft = [
    "[Report](#report) [Help](./help.html) [Status](https://example.org)",
    "[Report](`target`) [Help](<!--title-->)",
    "\\[Escaped]() > `[Example]()`",
    "> [Quoted](#)",
    "```html", '<a href="#">Example</a> [Demo]()', "```",
    '<!-- [Draft]() --> <code><a href="#">Example</a></code>',
    '<a href="#" onclick="show()">Open</a> <a data-href="#">Label</a>',
    '<a href="#" aria-controls="details">Expand</a>',
    '<a href="#" @click="show">Open</a>',
  ].join("\n");
  assert.deepEqual(controls(draft), []);
  assert.deepEqual(controls('<a href="#" onClick={open}>Open</a>', "jsx"), []);
});

test("placeholder examples from both READMEs work in the browser without flagging labels or code", () => {
  const pack = resolveEffectivePack("business-brief", PACKS_BY_ID);
  const audit = (text) => auditText(text, { modality: "markdown", pack }).findings.map((f) => f.match);
  for (const marker of ["[Company Name]", "[公司名称]", "[TODO: confirm incident owner]", "[TODO: 确认姓名]"]) {
    assert.deepEqual(audit(marker), [marker]);
    assert.deepEqual(audit(`${marker}(https://example.org) and \`${marker}\``), []);
  }
  assert.deepEqual(audit("【公司名称】 [Date]: https://example.org"), []);
});

test("workbench selects a complete chat introduction without touching adjacent facts", () => {
  const pack = resolveEffectivePack("business-brief", PACKS_BY_ID);
  const greetings = (text) => auditText(text, { modality: "markdown", pack }).findings
    .filter((f) => f.ruleId === "chatbot-artifact").map((f) => f.match);
  for (const [intro, fact] of [
    ["Certainly, here is your draft.", "The deadline is Friday at 6 PM."],
    ["Sure! Here are the revised notes:", "Active contracts are exempt."],
    ["好的，以下是为您整理的通知。", "本周五 18:00 停止接单。"],
    ["以下是为您修改后的上线说明：", "已付款订单仍可查询。"],
  ]) {
    assert.deepEqual(greetings(intro + fact), [intro]);
    assert.deepEqual(greetings("> " + intro + fact), []);
  }
  for (const fact of ["Certainly, here is how the invoice is calculated.", "以下是本周五的调整。", "Here is the report from July."]) {
    assert.deepEqual(greetings(fact), []);
  }
});

test("published discovery files refer to the same resources and exact bytes", () => {
  const read = (path) => readFileSync(new URL("../site" + path, import.meta.url));
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const catalog = JSON.parse(read("/catalog.json"));
  const ai = JSON.parse(read("/.well-known/ai-catalog.json"));
  const urls = new Map(ai.resources.map((r) => [r.id, r.url]));
  assert.equal(urls.size, catalog.resources.length);
  for (const entry of catalog.resources) {
    const bytes = read(entry.path);
    assert.equal(urls.get(entry.id), catalog.baseUrl + entry.path, entry.id);
    assert.equal(entry.bytes, bytes.length, entry.path);
    assert.equal(entry.sha256, sha(bytes), entry.path);
  }
  for (const entry of Object.values(catalog.entryPoints)) {
    if (entry.bytes !== undefined) assert.equal(entry.bytes, read(entry.path).length, entry.path);
  }
  const { skills } = JSON.parse(read("/.well-known/agent-skills/index.json"));
  for (const entry of skills.flatMap((skill) => [skill, ...(skill.references ?? [])])) {
    assert.equal(entry.digest, "sha256:" + sha(read(new URL(entry.url).pathname)), entry.url);
  }
});
