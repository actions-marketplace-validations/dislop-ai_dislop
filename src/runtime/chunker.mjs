/**
 * Estimate token count conservatively across Latin and CJK scripts.
 */
export function estimateTokens(text) {
  const s = String(text || "");
  if (!s) return 0;
  const cjk = (s.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  const other = s.length - cjk;
  return Math.ceil(cjk / 1.5 + other / 3.6);
}

/**
 * Partition `doc.segments` along paragraph boundaries with a 1-paragraph read-only
 * lookbehind (`[CTX-P{k}]`) whenever input exceeds `maxInputTokens` or `maxInputChars`.
 */
export function buildSlidingWindowChunks(
  doc,
  { maxInputTokens = 12000, reservedOverheadTokens = 1800, maxInputChars = 0 } = {},
) {
  const segments = doc.segments || [];
  if (segments.length === 0) return [];

  const budget = Math.max(600, maxInputTokens - reservedOverheadTokens);
  const charBudget = Number(maxInputChars) > 0 ? Math.max(1000, Number(maxInputChars)) : 0;

  // Group segments by paragraphId preserving document order
  const paraGroups = [];
  let currentGroup = null;
  for (const seg of segments) {
    const pid = seg.paragraphId || seg.id;
    if (!currentGroup || currentGroup.paragraphId !== pid) {
      currentGroup = {
        paragraphId: pid,
        segments: [],
        tokens: 0,
        chars: 0,
      };
      paraGroups.push(currentGroup);
    }
    currentGroup.segments.push(seg);
    currentGroup.tokens += estimateTokens(`[${seg.id}] ${seg.text}\n`);
    currentGroup.chars += String(seg.text || "").length + 2;
  }

  const totalTokens = paraGroups.reduce((acc, g) => acc + g.tokens, 0);
  const totalChars = paraGroups.reduce((acc, g) => acc + g.chars, 0);
  if (totalTokens <= budget && (!charBudget || totalChars <= charBudget)) {
    return [
      {
        chunkIndex: 0,
        readonlyContext: [],
        segments: [...segments],
      },
    ];
  }

  const chunks = [];
  let currentParas = [];
  let currentTokens = 0;
  let currentChars = 0;
  let prevLastParagraph = null;

  const flushChunk = () => {
    if (currentParas.length === 0) return;
    const readonlyContext = prevLastParagraph
      ? [
          {
            ctxId: `CTX-${prevLastParagraph.paragraphId}`,
            paragraphId: prevLastParagraph.paragraphId,
            text: prevLastParagraph.segments.map((s) => s.text).join(" "),
          },
        ]
      : [];

    chunks.push({
      chunkIndex: chunks.length,
      readonlyContext,
      segments: currentParas.flatMap((g) => g.segments),
    });

    prevLastParagraph = currentParas[currentParas.length - 1];
    currentParas = [];
    currentTokens = 0;
    currentChars = 0;
  };

  for (const grp of paraGroups) {
    // If a single paragraph exceeds the token or character budget on its own, split it across its sentences
    const singleParaExceeds =
      grp.segments.length > 1 &&
      (grp.tokens > budget || (charBudget > 0 && grp.chars > charBudget));
    if (singleParaExceeds) {
      if (currentParas.length > 0) flushChunk();
      let subSegs = [];
      let subTokens = 0;
      let subChars = 0;
      for (const seg of grp.segments) {
        const sTok = estimateTokens(`[${seg.id}] ${seg.text}\n`);
        const sChr = String(seg.text || "").length + 2;
        if (subSegs.length > 0 && (subTokens + sTok > budget || (charBudget > 0 && subChars + sChr > charBudget))) {
          currentParas.push({ paragraphId: grp.paragraphId, segments: subSegs, tokens: subTokens, chars: subChars });
          flushChunk();
          subSegs = [];
          subTokens = 0;
          subChars = 0;
        }
        subSegs.push(seg);
        subTokens += sTok;
        subChars += sChr;
      }
      if (subSegs.length > 0) {
        currentParas.push({ paragraphId: grp.paragraphId, segments: subSegs, tokens: subTokens, chars: subChars });
        currentTokens = subTokens;
        currentChars = subChars;
      }
      continue;
    }

    const exceedsToken = currentTokens + grp.tokens > budget;
    const exceedsChar = charBudget > 0 && currentChars + grp.chars > charBudget;
    if (currentParas.length > 0 && (exceedsToken || exceedsChar)) {
      flushChunk();
    }
    currentParas.push(grp);
    currentTokens += grp.tokens;
    currentChars += grp.chars;
  }
  flushChunk();

  return chunks;
}
