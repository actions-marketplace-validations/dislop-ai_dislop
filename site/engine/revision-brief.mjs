// Keep the advice on a workbench note and the instructions copied for an editor in sync.
// Branch on the match locally. Never interpolate matched document text into the instructions.
export function revisionAdvice(finding, lang) {
  const zh = lang === "zh";
  const match = finding.match || "";
  const id = finding.ruleId;
  if (id === "chatbot-artifact") {
    if (/utm_source=/i.test(match)) {
      return zh
        ? { title: "链接里的 AI 来源参数", hint: "只移除多余的来源参数，保留网址、其他参数和锚点。打开链接确认目标不变。" }
        : { title: "AI tracking parameter", hint: "Remove only the tracking parameter. Keep the other parameters and fragment, then check that the link opens the same page." };
    }
    if (/oaicite|^【\d+†/i.test(match)) {
      return zh
        ? { title: "未还原的 AI 引用", hint: "回到原始资料核对这条说法。有出处就补上可查的引用，找不到就把它列为待核实项。" }
        : { title: "Unresolved AI citation", hint: "Check the claim against the source. Replace the marker with a verified citation or flag the claim for confirmation." };
    }
    if (/希望|如需|如果|I hope|feel free/i.test(match)) {
      return zh
        ? { title: "留在结尾的 AI 回话", hint: "去掉助手的客套收尾。保留读者真正需要的联系方式和下一步。" }
        : { title: "Chatbot sign-off", hint: "Remove the assistant’s closing offer. Keep any real contact details and next steps for the reader." };
    }
    return zh
      ? { title: "正文里的 AI 导语", hint: "从事实或读者要做的事写起。主题如果只在 AI 导语里出现，就把它带进正文，再去掉寒暄。" }
      : { title: "Chatbot introduction", hint: "Lead with a fact or an action for the reader. If only the greeting names the subject, move it into the opening sentence before cutting the greeting." };
  }
  if (id === "unfilled-placeholder") {
    return zh
      ? { title: "未填的占位符", hint: "只用有出处的信息补全。找不到依据时，把缺项单列为待确认的问题，别猜答案。保留同句里的已知条件。" }
      : { title: "Unfilled placeholder", hint: "Fill the gap only from a verified source. Otherwise, ask for the missing detail separately. Never guess or discard known conditions in the same sentence." };
  }
  if (id === "unsourced-attribution") {
    return zh
      ? { title: "需要核实的出处", hint: "查原始报告，根据样本和调查条件写清结论适用于谁。缺少依据时，把整项判断移到待核实问题里，别只删掉引述。" }
      : { title: "Source to verify", hint: "Check the original report. Limit the claim to the sample and conditions studied. If the evidence is missing, move the whole claim to open questions. Never invent a source." };
  }
  if (id === "unsourced-statistic") {
    return zh
      ? { title: "需要核实的百分比", hint: "查原始记录，核对分母和统计周期，复算百分比。资料不全就单列待核实的数字和缺少的数据，别猜数值。" }
      : { title: "Percentage to verify", hint: "Recalculate the percentage from the original counts. Check the denominator and time period. List any missing inputs separately. Never invent a figure." };
  }
  if (id === "en-throat-clearing-opener" || (id === "zh-bureaucratic-padding" && /值得(?:注意|一提)的是/.test(match))) {
    return zh
      ? { title: "句首的套话", hint: "从后面的事实写起，保留原有的适用条件和时限。读一遍，确认句子完整。" }
      : { title: "Stock opening", hint: "Lead with the fact that follows. Capitalize the new first word and keep any limits or conditions attached to the claim." };
  }
  if (id === "zh-bureaucratic-padding" || id === "negation-pivot-frame" || id === "staccato-slogan-run" || id === "zh-four-char-triad") {
    return zh
      ? { title: "笼统的说法", hint: "用原文已有的事实说明谁做了什么、结果怎样。只去掉空泛的评价，保留同句的数字、条件和有意义的对比。" }
      : { title: "Vague claim", hint: "Use facts from the source to say what changed and for whom. Cut empty praise. Keep figures, conditions and meaningful comparisons in the same passage." };
  }
  return null;
}

// The caller supplies localized rule names, positions and coverage messages, never excerpts.
export function buildRevisionBrief({ lang, scope, notes, checks, cleanHint, modality }) {
  const zh = lang === "zh";
  const image = modality === "image";
  const lines = [scope.replace(/[\r\n\u2028\u2029]+/g, " ")];
  const edit = notes.length > 0;
  if (!edit && !checks.length) {
    lines.push(cleanHint);
    if (!image) lines.push(zh
      ? "核对读者要做的事和适用条件。没有发现问题就保留原文。缺少原稿请先向我索取。"
      : "Check the reader’s next step and when it applies. Leave clear wording alone. If you need the original, ask me for it.");
    return lines.join("\n");
  }
  lines.push(zh
    ? "请以原稿为准。没有原稿就向我索取。"
    : "Use the matching original. If you don’t have it, ask me for it before making changes.");
  if (edit && !image) lines.push(zh
    ? "保留原稿，只改有问题的地方。先处理硬伤，再按语境取舍建议。保留作者的语气。"
    : "Keep the original and edit only the affected passages. Fix defects first. Use judgment on suggestions and keep the author’s voice.");
  for (const check of checks) lines.push(`- ${check}`);
  const groups = new Map();
  for (const { ruleId, location, title, hint, defect } of notes) {
    const label = defect ? (zh ? "硬伤" : "Defect") : (zh ? "建议" : "Suggestion");
    const key = JSON.stringify([label, ruleId, title, hint]);
    if (!groups.has(key)) groups.set(key, { label, ruleId, title, hint, locations: new Set() });
    groups.get(key).locations.add(location);
  }
  for (const { label, ruleId, title, hint, locations } of groups.values()) {
    const loc = [...locations].join(zh ? "、" : ", ");
    lines.push(`- [${label}] ${loc} ${title} (${ruleId})`);
    if (hint) lines.push(`  ${hint}`);
  }
  if (edit && !image) {
    if (["docx", "pptx", "pdf"].includes(modality)) lines.push(zh
      ? "在源文件的副本中修改。重新导出后逐页核对改动，确认表格里的数值仍对应原来的行列和单位。"
      : "Edit a copy of the source. Inspect the exported pages and confirm that each table value still has the right row, column and unit.");
    lines.push(zh
      ? "改完对照原稿核对数字、单位、期限、适用范围和例外。能复查就用相同规则再查一遍。"
      : "Compare figures, units, deadlines, scope and exceptions with the original. Rerun the same checks if available.");
    lines.push(zh
      ? "先给改稿。待确认的问题另列，说明发布前还缺什么。"
      : "Return the revision first. List open questions separately and flag anything that must be confirmed before release.");
  }
  if (checks.length) lines.push(zh
    ? "说明哪些内容仍未查清。"
    : "Identify anything you still couldn’t verify.");
  return lines.join("\n");
}
