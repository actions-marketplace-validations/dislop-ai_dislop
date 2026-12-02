import { parseDocumentText } from "./document-model.mjs";
import { verifyDocumentRevision } from "./fact-gate.mjs";
import {
  BUILTIN_PACKS_ROOT,
  resolveActivePacks,
  runDeterministicPackChecks,
} from "./pack-loader.mjs";
import { finalizeReportItems } from "./pipeline.mjs";

export const DEFAULT_CANDIDATE_WEIGHTS = Object.freeze({
  verifyFail: 1000,
  defectError: 500,
  defectWarning: 100,
  suggestionStrong: 20,
  suggestionModerate: 8,
  suggestionHint: 3,
});

function summarizeItems(items) {
  const defects = { error: 0, warning: 0, total: 0 };
  const suggestions = { strong: 0, moderate: 0, hint: 0, total: 0 };

  for (const item of items) {
    if (item.kind === "defect") {
      defects.total += 1;
      if (item.severity === "warning") defects.warning += 1;
      else defects.error += 1;
    } else if (item.kind === "suggestion") {
      suggestions.total += 1;
      if (item.priority === "strong") suggestions.strong += 1;
      else if (item.priority === "hint") suggestions.hint += 1;
      else suggestions.moderate += 1;
    }
  }

  return { defects, suggestions };
}

function normalizeWeights(customWeights) {
  if (!customWeights || typeof customWeights !== "object") {
    return DEFAULT_CANDIDATE_WEIGHTS;
  }
  return {
    ...DEFAULT_CANDIDATE_WEIGHTS,
    ...customWeights,
  };
}

/**
 * Evaluate a single candidate draft through deterministic Pack checks and
 * optional revision Fact/Polarity/Second-Order-Slop verification (`beforeText`).
 *
 * Designed for Best-of-N reranking in writing/coding agents, Cloud workbenches,
 * and ReST / RLVR rejection-sampling pipelines.
 */
export async function evaluateCandidate(
  candidateText,
  {
    beforeText = null,
    filePath = "candidate.md",
    format = null,
    language = "auto",
    languages = null,
    modalities = null,
    genres = null,
    packSpecifiers = null,
    extraPackSpecifiers = null,
    level = "all",
    packsRoot = BUILTIN_PACKS_ROOT,
    cwd = process.cwd(),
    weights = null,
  } = {},
) {
  if (typeof candidateText !== "string") {
    throw new TypeError("evaluateCandidate: 'candidateText' must be a string");
  }

  const explicitLangs = languages
    ? Array.isArray(languages)
      ? languages
      : [languages]
    : language && language !== "auto"
      ? [language]
      : null;

  const doc = parseDocumentText(candidateText, filePath, format || null);

  const activePacks = await resolveActivePacks(doc, {
    packSpecifiers,
    extraPackSpecifiers,
    languages: explicitLangs,
    modalities,
    genres,
    explicitModalities: Boolean(modalities),
    packsRoot,
    cwd,
  });

  const rawItems = await runDeterministicPackChecks(doc, activePacks);
  const items = finalizeReportItems(rawItems, doc, { level });
  const { defects, suggestions } = summarizeItems(items);

  const verification =
    beforeText !== null && beforeText !== undefined
      ? verifyDocumentRevision(String(beforeText), candidateText)
      : {
          ok: true,
          retentionRatio: 1,
          droppedFacts: [],
          regressions: [],
        };

  const w = normalizeWeights(weights);
  const hardPass = defects.error === 0 && verification.ok;
  const penalty =
    (verification.ok ? 0 : w.verifyFail) +
    defects.error * w.defectError +
    defects.warning * w.defectWarning +
    suggestions.strong * w.suggestionStrong +
    suggestions.moderate * w.suggestionModerate +
    suggestions.hint * w.suggestionHint;

  const score = hardPass ? Number((1 / (1 + penalty / 25)).toFixed(4)) : 0;

  return {
    ok: hardPass && penalty === 0,
    hardPass,
    score,
    penalty,
    defects,
    suggestions,
    verification,
    items,
    mountedPacks: activePacks.map((p) => p.name),
  };
}

/**
 * Evaluate and deterministically rank N candidate drafts using Pack checks
 * and the Fact/Polarity/Second-Order-Slop Gate (`selectBestCandidate`).
 */
export async function selectBestCandidate(candidates, options = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new TypeError("selectBestCandidate: 'candidates' must be a non-empty array");
  }

  const { requireHardPass = true, ...evalOptions } = options || {};
  const evaluated = [];

  for (let index = 0; index < candidates.length; index += 1) {
    const entry = candidates[index];
    const isObj = entry && typeof entry === "object" && !Array.isArray(entry);
    const text = isObj ? entry.text : entry;
    const id = isObj && entry.id !== undefined ? String(entry.id) : `candidate-${index + 1}`;
    const meta = isObj && entry.meta !== undefined ? entry.meta : undefined;

    const result = await evaluateCandidate(text, evalOptions);
    evaluated.push({
      id,
      index,
      text,
      ...(meta !== undefined ? { meta } : {}),
      ...result,
    });
  }

  const ranked = [...evaluated].sort((a, b) => {
    if (a.hardPass !== b.hardPass) return a.hardPass ? -1 : 1;
    if (a.penalty !== b.penalty) return a.penalty - b.penalty;
    if (a.defects.error !== b.defects.error) return a.defects.error - b.defects.error;
    if (a.defects.warning !== b.defects.warning) return a.defects.warning - b.defects.warning;
    if (a.items.length !== b.items.length) return a.items.length - b.items.length;
    return a.index - b.index;
  });

  const passedCount = ranked.filter((c) => c.hardPass).length;
  const rejectedCount = ranked.length - passedCount;
  const top = ranked[0] || null;
  const winner = requireHardPass ? (top && top.hardPass ? top : null) : top;

  return {
    winner,
    passedCount,
    rejectedCount,
    ranked,
  };
}
