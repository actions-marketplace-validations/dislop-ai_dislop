import test from "node:test";
import assert from "node:assert/strict";
import { auditText, resolveFilePack } from "../site/engine/core.mjs";
import { PACKS_BY_ID } from "../site/engine/packs-data.mjs";
import { buildRevisionBrief, revisionAdvice } from "../site/engine/revision-brief.mjs";

function notesFor(text, lang) {
  const pack = resolveFilePack("business-brief", PACKS_BY_ID, "markdown");
  const { findings } = auditText(text, { pack, filename: "policy.md", modality: "markdown" });
  return findings.map((f) => ({
    ...revisionAdvice(f, lang), defect: f.kind === "defect", ruleId: f.ruleId, location: f.location,
  }));
}

const draft = {
  lang: "en", scope: "policy.md", notes: [], checks: [], cleanHint: "No local matches.",
};

test("a handoff gives the agent locations and editing guidance without copying the original", () => {
  for (const [lang, source, expected, withheld] of [
    ["en", "Certainly, here is your draft.\nIt is worth noting that applications close at 6 PM on Friday.\nContact: [Recipient Name].",
      [/1:1 Chatbot introduction/, /move it into the opening sentence/, /2:1 Stock opening/, /3:10 Unfilled placeholder/, /Never guess/, /exceptions/, /open questions separately/],
      /Certainly|worth noting|applications|6 PM|Friday|Recipient/],
    ["zh", "好的，以下是通知：\n值得注意的是，本周五 18:00 起停止接单，已付款订单仍可查询。\n负责人：【待补充】。",
      [/1:1 正文里的 AI 导语/, /把它带进正文/, /2:1 句首的套话/, /3:5 未填的占位符/, /有出处/, /别猜/, /例外/, /待确认的问题另列/],
      /好的|值得注意|周五|18:00|已付款|负责人|待补充/],
  ]) {
    const notes = notesFor(source, lang);
    assert.equal(notes.length, 3);
    const brief = buildRevisionBrief({ ...draft, lang, notes });
    for (const pattern of expected) assert.match(brief, pattern);
    assert.doesNotMatch(brief, withheld);
    assert.match(brief, /chatbot-artifact/);
    assert.match(brief, /unfilled-placeholder/);
  }
});

test("one rule can need several repairs, but repeated identical advice appears once", () => {
  const notes = notesFor("I hope this helps!\nA finding [oaicite:3] is pending.\nI hope this helps!", "en");
  const brief = buildRevisionBrief({ ...draft, notes });
  assert.match(brief, /1:1, 3:1 Chatbot sign-off/);
  assert.equal(brief.match(/Chatbot sign-off/g).length, 1);
  assert.match(brief, /verified citation/);
  assert.doesNotMatch(brief, /\[oaicite|A finding/);
  assert.match(revisionAdvice({ ruleId: "chatbot-artifact", match: "?utm_source=openai" }, "zh").hint, /其他参数和锚点/);
  assert.equal(revisionAdvice({ ruleId: "unknown" }, "zh"), null);
});

test("a claim needs evidence even after the attribution is removed", () => {
  for (const [lang, source, expected] of [
    ["zh", "数据显示，团队的平均处理时间缩短了 35%。", [/样本/, /整项判断/, /分母和统计周期/, /复算百分比/]],
    ["en", "Studies show that response times fell by 35%.", [/sample/, /whole claim/, /denominator/, /Recalculate/, /Never invent/]],
  ]) {
    const notes = notesFor(source, lang);
    assert.deepEqual(notes.map(n => n.ruleId), ["unsourced-attribution", "unsourced-statistic"]);
    const brief = buildRevisionBrief({ ...draft, lang, notes });
    for (const pattern of expected) assert.match(brief, pattern);
    assert.doesNotMatch(brief, /35%|处理时间|response times/);
  }
});

test("suggestions stay optional and a clean draft gets no invented edits", () => {
  const clean = buildRevisionBrief(draft);
  assert.match(clean, /No local matches/);
  assert.match(clean, /Leave clear wording alone/);
  assert.doesNotMatch(clean, /Return the revision/);
  const notes = notesFor("It is worth noting that the deadline is Friday.", "en");
  const brief = buildRevisionBrief({ ...draft, notes });
  assert.match(brief, /\[Suggestion\]/);
  assert.doesNotMatch(brief, /\[Defect\]|No local matches/);
  assert.match(brief, /If you don’t have it, ask me/);
});

test("partial coverage and image metadata do not generate text edits", () => {
  for (const item of [
    { scope: "report.pdf", checks: ["[Coverage] PDF page 3"] },
    { scope: "chart.png", modality: "image", notes: [{ ruleId: "image-ai-workflow-residue", defect: true,
        title: "Workflow metadata", location: "metadata", hint: "Check the export." }] },
  ]) {
    const brief = buildRevisionBrief({ ...draft, ...item });
    assert.match(brief, /PDF page 3|Check the export/);
    assert.doesNotMatch(brief, /No local matches|affected passages|Return the revision/);
  }
  const brief = buildRevisionBrief({ ...draft, scope: "note\nfile.md", checks: ["[Review] slide 2"] });
  assert.match(brief, /^note file.md\n/);
  assert.match(brief, /still couldn’t verify/);
});


test("Office edits preserve the original and check table values in the export", () => {
  const notes = notesFor("Contact: [insert name].", "en");
  for (const modality of ["docx", "pptx", "pdf"]) {
    const brief = buildRevisionBrief({ ...draft, modality, notes });
    assert.match(brief, /Edit a copy of the source/);
    assert.match(brief, /row, column and unit/);
    assert.doesNotMatch(brief, /insert name/);
  }
  assert.doesNotMatch(buildRevisionBrief({ ...draft, notes, modality: "markdown" }), /exported pages/);
});
