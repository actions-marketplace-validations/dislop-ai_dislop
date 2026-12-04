import fs from "node:fs";
import path from "node:path";
import { DislopConfigError } from "./config.mjs";
import {
  parseDocumentBuffer,
  parseDocumentFile,
  parseDocumentText,
  scanMarkupTags,
} from "./document-model.mjs";
import { applyDualFactGate } from "./fact-gate.mjs";
import { compileIgnoreMatchers } from "./file-discovery.mjs";
import { resolveActivePacks, runDeterministicPackChecks } from "./pack-loader.mjs";
import {
  assemblePromptPayload,
  collectPackPromptRules,
  normalizeLlmResponseItems,
} from "./prompt-assembler.mjs";
import { DISLOP_VERSION } from "./version.mjs";
import { buildSlidingWindowChunks } from "../runtime/chunker.mjs";

const DEFECT_SEVERITY_RANK = Object.freeze({
  error: 1,
  warning: 2,
});

const SUGGESTION_PRIORITY_RANK = Object.freeze({
  strong: 1,
  moderate: 2,
  hint: 3,
});

const LEVEL_THRESHOLD_MAX_RANK = Object.freeze({
  strong: 1,
  moderate: 2,
  hint: 3,
  all: 3,
});

const BINARY_FORMATS = new Set(["docx", "pptx", "pdf", "png", "jpg", "jpeg", "webp", "gif"]);

export const ZERO_SEGMENTS_NOTICE_EN =
  "0 inspectable text segments extracted (visual-only or scanned file); container-level checks only.";
export const ZERO_SEGMENTS_NOTICE_ZH =
  "\u672a\u63d0\u53d6\u5230\u53ef\u5ba1\u8ba1\u6587\u672c\u6bb5\u843d\uff08\u53ef\u80fd\u662f\u626b\u63cf\u4ef6\u6216\u7eaf\u56fe\u7247\u5bb9\u5668\uff09\uff0c\u4ec5\u8fd0\u884c\u4e86\u5bb9\u5668\u5c42\u68c0\u67e5\u3002";

function getBareRuleId(ruleId) {
  const s = String(ruleId || "");
  return s.includes("/") ? s.split("/").pop() : s;
}

function isGenrePack(packName) {
  return String(packName || "").includes("/genre/");
}

function isCorePack(packName) {
  return String(packName || "").includes("/core/");
}

export function getItemTierKey(item) {
  if (item.kind === "defect") {
    return `defect:${item.severity || "error"}`;
  }
  return `suggestion:${item.priority || "moderate"}`;
}

function buildSegmentOrderMap(doc) {
  const map = new Map();
  doc.segments.forEach((seg, idx) => {
    map.set(seg.id, idx);
  });
  return map;
}

export function finalizeReportItems(rawItems, doc, { level = "all" } = {}) {
  const maxSuggestionRank = LEVEL_THRESHOLD_MAX_RANK[level] ?? 3;
  const segOrder = buildSegmentOrderMap(doc);
  const segById = new Map(doc.segments.map((s) => [s.id, s]));

  // Collect segments that already have a deterministic full-segment safe DELETE,
  // and (targetId, ruleId) pairs already reported deterministically.
  const fullyDeletedTargets = new Set();
  const deterministicTargetRules = new Set();
  for (const item of rawItems) {
    if (item._source !== "llm" && item.targetId && item.ruleId) {
      deterministicTargetRules.add(`${item.targetId}::${item.ruleId}`);
    }
    if (item.fixSafety === "safe" && item.actionType === "delete" && item.targetId) {
      const seg = segById.get(item.targetId);
      if (seg && String(item.originalQuote || "").trim() === seg.text.trim()) {
        fullyDeletedTargets.add(item.targetId);
      }
    }
  }

  const candidates = [];
  for (const item of rawItems) {
    if (item.kind === "suggestion") {
      if (item.fixSafety !== "safe" && item.targetId && fullyDeletedTargets.has(item.targetId)) {
        continue;
      }
      if (item._source === "llm" && item.targetId && deterministicTargetRules.has(`${item.targetId}::${item.ruleId}`)) {
        continue;
      }
      if (item.ruleId !== "dislop/unused-ignore-directive") {
        const pRank = SUGGESTION_PRIORITY_RANK[item.priority] ?? 2;
        if (pRank > maxSuggestionRank) continue;
      }
    }
    candidates.push(item);
  }

  // Prefer more specific `genre` findings over `core` findings ONLY when both share the same `kind`
  // (never let a non-blocking Suggestion suppress a blocking Defect), bare rule ID, target/line, and overlapping quotes.
  const quotesOverlap = (aQuote, bQuote) => {
    const a = String(aQuote || "").trim();
    const b = String(bQuote || "").trim();
    if (!a || !b) return true;
    return a === b || a.includes(b) || b.includes(a);
  };
  const genreByKey = new Map();
  for (const item of candidates) {
    if (isGenrePack(item.pack)) {
      const targetKey = item.targetId || `line:${item.line || 0}`;
      const k = `${item.kind}::${targetKey}::${getBareRuleId(item.ruleId)}`;
      let arr = genreByKey.get(k);
      if (!arr) {
        arr = [];
        genreByKey.set(k, arr);
      }
      arr.push(item);
    }
  }

  const seen = new Set();
  const deduped = [];

  for (const item of candidates) {
    const targetKey = item.targetId || `line:${item.line || 0}`;
    if (isCorePack(item.pack)) {
      const k = `${item.kind}::${targetKey}::${getBareRuleId(item.ruleId)}`;
      const genreMatches = genreByKey.get(k);
      if (
        genreMatches &&
        genreMatches.some((g) => {
          if (!quotesOverlap(item.originalQuote, g.originalQuote)) return false;
          if (item.kind === "defect") {
            const coreRank = DEFECT_SEVERITY_RANK[item.severity] ?? 9;
            const genreRank = DEFECT_SEVERITY_RANK[g.severity] ?? 9;
            if (genreRank > coreRank) return false;
          }
          return true;
        })
      ) {
        continue;
      }
    }

    const dedupeKey = `${targetKey}::${item.ruleId}::${item.originalQuote || ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    deduped.push(item);
  }

  deduped.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "defect" ? -1 : 1;
    }
    if (a.kind === "defect") {
      const sa = DEFECT_SEVERITY_RANK[a.severity] ?? 9;
      const sb = DEFECT_SEVERITY_RANK[b.severity] ?? 9;
      if (sa !== sb) return sa - sb;
    } else {
      const pa = SUGGESTION_PRIORITY_RANK[a.priority] ?? 9;
      const pb = SUGGESTION_PRIORITY_RANK[b.priority] ?? 9;
      if (pa !== pb) return pa - pb;
    }

    const ordA = a.targetId && segOrder.has(a.targetId) ? segOrder.get(a.targetId) : Number.MAX_SAFE_INTEGER;
    const ordB = b.targetId && segOrder.has(b.targetId) ? segOrder.get(b.targetId) : Number.MAX_SAFE_INTEGER;
    if (ordA !== ordB) return ordA - ordB;
    return (a.line || 0) - (b.line || 0);
  });

  return deduped.map((item, idx) => ({
    id: `item-${idx + 1}`,
    ...item,
  }));
}

export function computeSummaryCounts(items) {
  const summary = {
    defects: { error: 0, warning: 0 },
    suggestions: { strong: 0, moderate: 0, hint: 0 },
  };

  for (const item of items) {
    if (item._applied) continue;
    if (item.kind === "defect") {
      if (item.severity === "error") summary.defects.error += 1;
      else summary.defects.warning += 1;
    } else if (item.kind === "suggestion") {
      if (item.priority === "strong") summary.suggestions.strong += 1;
      else if (item.priority === "hint") summary.suggestions.hint += 1;
      else summary.suggestions.moderate += 1;
    }
  }

  return summary;
}

export function serializeCleanReportItem(item) {
  return {
    id: item.id,
    kind: item.kind,
    pack: item.pack,
    ruleId: item.ruleId,
    targetId: item.targetId,
    ...(item.line !== undefined ? { line: item.line } : {}),
    ...(item.kind === "defect" ? { severity: item.severity } : { priority: item.priority }),
    fixSafety: item.fixSafety,
    actionType: item.actionType,
    originalQuote: item.originalQuote,
    suggestedReplacement: item.suggestedReplacement,
    reason: item.reason,
    ...(item.rewritePrompt ? { rewritePrompt: item.rewritePrompt } : {}),
    ...(item.verificationNote ? { verificationNote: item.verificationNote } : {}),
  };
}

function resolveComparablePath(targetPath) {
  const abs = path.resolve(targetPath);
  if (fs.existsSync(abs)) {
    return fs.realpathSync(abs);
  }
  const parent = path.dirname(abs);
  if (fs.existsSync(parent)) {
    return path.join(fs.realpathSync(parent), path.basename(abs));
  }
  return abs;
}

function resolvePerFileSettings(filePath, cwd, config) {
  const realProjectBase = resolveComparablePath(config.projectDir || cwd);
  const realCwd = resolveComparablePath(cwd);
  const realTarget = resolveComparablePath(path.resolve(cwd, filePath));
  const relFromProject = path.relative(realProjectBase, realTarget).replace(/\\/g, "/");
  const relFromCwd = path.relative(realCwd, realTarget).replace(/\\/g, "/");

  let routing = config.routing || "local";
  let packs = config.packs || null;
  let packOrigin = config.packOrigin || "default";
  const extraPackSpecs =
    config.extraPackSpecs && config.extraPackSpecs.length > 0
      ? config.extraPackSpecs.map((x) => ({ ...x }))
      : (config.extraPacks || []).map((spec) => ({ spec, origin: config.packOrigin || "default" }));
  const rules = { ...(config.rules || {}) };
  let failOn = config.failOn || "error";
  let docLang = config.docLang || "auto";
  let reportLang = config.reportLang || "auto";
  let modality = config.modality || "auto";
  let genre = config.genre || "auto";
  let level = config.level || "all";
  let ignored = false;
  let overrideLocal = false;
  let overrideReplacedPacks = false;
  let overridePacksRaw = null;

  for (const ov of config.overrides || []) {
    const matcher = compileIgnoreMatchers(ov.files || []);
    if (!matcher(relFromProject, false) && !matcher(relFromCwd, false)) continue;
    if (!config.noIgnore && ov.ignore && ov.ignore.length > 0) {
      const ovIgnoreMatcher = compileIgnoreMatchers(ov.ignore);
      if (ovIgnoreMatcher(relFromProject, false) || ovIgnoreMatcher(relFromCwd, false)) {
        ignored = true;
      }
    }
    if (ov.routing !== undefined) {
      routing = ov.routing;
      overrideLocal = ov.routing === "local";
    }
    if (ov.packs !== undefined && packOrigin !== "cli") {
      packs = ov.packs;
      packOrigin = ov.origin || "project";
      overrideReplacedPacks = true;
      overridePacksRaw = ov.packs;
    }
    if (ov.extraPacks !== undefined) {
      for (const ep of ov.extraPacks) {
        const epOrigin = ov.origin || "project";
        const existing = extraPackSpecs.find((x) => x.spec === ep);
        if (!existing) {
          extraPackSpecs.push({ spec: ep, origin: epOrigin });
        } else if (epOrigin === "project" || epOrigin === "mcp") {
          existing.origin = epOrigin;
        }
      }
    }
    if (ov.rules) {
      Object.assign(rules, ov.rules);
    }
    if (ov.failOn !== undefined) failOn = ov.failOn;
    if (ov.docLang !== undefined && !config.explicitDocLang) docLang = ov.docLang;
    if (ov.reportLang !== undefined && !config.explicitReportLang) reportLang = ov.reportLang;
    if (ov.modality !== undefined && !config.explicitModality) modality = ov.modality;
    if (ov.genre !== undefined && !config.explicitGenre) genre = ov.genre;
    if (ov.level !== undefined) level = ov.level;
  }

  return {
    routing,
    packs,
    packOrigin,
    extraPackSpecs,
    rules,
    failOn,
    docLang,
    reportLang,
    modality,
    genre,
    level,
    ignored,
    overrideLocal,
    overrideReplacedPacks,
    overridePacksRaw,
    relFromProject,
    relFromCwd,
  };
}

function buildLineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function offsetToLineNum(lineStarts, offset) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.max(1, hi + 1);
}

function parseDirectiveRuleList(rawArgs) {
  if (!rawArgs || !rawArgs.trim()) return [];
  const beforeComment = rawArgs.trim().split(/(?:^|\s+)--(?:\s|$)/)[0];
  return beforeComment
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("--"));
}

/**
 * Scan raw text/markup outside fenced code blocks and `<script>`/`<style>`/`<code>`
 * for inline `<!-- dislop-disable ... -->` and `<!-- dislop-ignore ... -->` suppression directives.
 */
export function extractInlineSuppressionDirectives(rawSource, format = "md") {
  if (typeof rawSource !== "string" || !rawSource.includes("dislop-")) return [];
  const lineStarts = buildLineStarts(rawSource);
  const masked = new Uint8Array(rawSource.length);

  if (format === "md" || format === "mdx") {
    const fenceRe = /(^[ \t]*(`{3,}|~{3,})([^\r\n]*)\r?\n)([\s\S]*?)(^[ \t]*\2[ \t]*(?:\r?\n|$))/gm;
    let fm;
    while ((fm = fenceRe.exec(rawSource)) !== null) {
      masked.fill(1, fm.index, fm.index + fm[0].length);
    }
    const inlineCodeRe = /(?<!`)(`+)(?!`)([^\r\n]+?)(?<!`)\1(?!`)/g;
    while ((fm = inlineCodeRe.exec(rawSource)) !== null) {
      if (!masked[fm.index]) masked.fill(1, fm.index, fm.index + fm[0].length);
    }
  } else if (format === "html" || format === "jsx" || format === "tsx" || format === "svg") {
    for (const re of [
      /<script\b[^>]*>[\s\S]*?<\/script>/gi,
      /<style\b[^>]*>[\s\S]*?<\/style>/gi,
      /<pre\b[^>]*>[\s\S]*?<\/pre>/gi,
      /<code\b[^>]*>[\s\S]*?<\/code>/gi,
    ]) {
      let hm;
      while ((hm = re.exec(rawSource)) !== null) {
        masked.fill(1, hm.index, hm.index + hm[0].length);
      }
    }
    const isJsx = format === "jsx" || format === "tsx";
    for (const t of scanMarkupTags(rawSource, { jsx: isJsx })) {
      if (!t.isClose && t.end > t.start) {
        masked.fill(1, t.start, t.end);
      }
    }
  }

  const directives = [];

  const blockRe =
    /(<!--\s*dislop-(?:ignore|quote|disable)-start(?:\s+([^>\r\n]+?))?\s*-->)([\s\S]*?)(<!--\s*dislop-(?:ignore|quote|disable)-end\s*-->)/gi;
  let m;
  while ((m = blockRe.exec(rawSource)) !== null) {
    if (masked[m.index]) continue;
    masked.fill(1, m.index, m.index + m[0].length);
    const startLine = offsetToLineNum(lineStarts, m.index);
    const endLine = offsetToLineNum(lineStarts, m.index + m[0].length - 1);
    directives.push({
      kind: "block",
      line: startLine,
      endLine,
      targetLine: startLine,
      rawComment: m[1].trim(),
      targetRules: parseDirectiveRuleList(m[2]),
      suppressedText: m[3] || "",
      suppressedCount: 0,
    });
  }

  const singleRe =
    /<!--\s*dislop-(?:ignore|disable)(-next-line)?(?:\s+([^>\r\n]+?))?\s*-->/gi;
  while ((m = singleRe.exec(rawSource)) !== null) {
    if (masked[m.index]) continue;
    if (/dislop-(?:ignore|quote|disable)-(?:start|end)\b/i.test(m[0])) continue;
    const isExplicitNextLine = Boolean(m[1]);
    const line = offsetToLineNum(lineStarts, m.index);
    const lineStart = lineStarts[line - 1] ?? 0;
    const nextNl = rawSource.indexOf("\n", m.index + m[0].length);
    const lineEnd = nextNl === -1 ? rawSource.length : nextNl;
    const sameLineWithoutComment = (
      rawSource.slice(lineStart, m.index) + rawSource.slice(m.index + m[0].length, lineEnd)
    ).trim();

    let targetLine = line;
    let suppressedText = sameLineWithoutComment;
    if (isExplicitNextLine || !sameLineWithoutComment) {
      targetLine = line + 1;
      if (nextNl !== -1 && nextNl + 1 < rawSource.length) {
        const afterNextNl = rawSource.indexOf("\n", nextNl + 1);
        suppressedText = rawSource
          .slice(nextNl + 1, afterNextNl === -1 ? rawSource.length : afterNextNl)
          .replace(/\r$/, "");
      } else {
        suppressedText = "";
      }
    }

    directives.push({
      kind: targetLine === line ? "same-line" : "next-line",
      line,
      endLine: targetLine,
      targetLine,
      rawComment: m[0].trim(),
      targetRules: parseDirectiveRuleList(m[2]),
      suppressedText,
      suppressedCount: 0,
    });
  }

  directives.sort((a, b) => a.line - b.line);
  return directives;
}

function evaluateDeclarativeRules(doc, relPath, declarativeRules = [], activeLanguages = null) {
  if (!declarativeRules || declarativeRules.length === 0) return [];
  const found = [];
  const langs = activeLanguages && activeLanguages.length > 0 ? activeLanguages : [doc.language];

  for (const rule of declarativeRules) {
    if (rule.formats && rule.formats.length > 0 && !rule.formats.includes(doc.format)) {
      continue;
    }
    if (
      rule.languages &&
      rule.languages.length > 0 &&
      !langs.some((l) => rule.languages.includes(l))
    ) {
      continue;
    }
    if (rule.files && rule.files.length > 0) {
      const matcher = compileIgnoreMatchers(rule.files);
      if (!matcher(relPath, false)) continue;
    }

    const matchers = [];
    if (rule.pattern) {
      const cleanFlags = `${rule.flags || "i"}`.replace(/g/g, "") + "g";
      matchers.push(new RegExp(rule.pattern, cleanFlags));
    }
    for (const term of rule.terms || []) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      matchers.push(new RegExp(escaped, `${rule.flags || "i"}`.replace(/g/g, "") + "g"));
    }

    for (const seg of doc.segments || []) {
      for (const rx of matchers) {
        rx.lastIndex = 0;
        const m = rx.exec(seg.text);
        if (!m) continue;
        const quote = m[0];
        const hasReplacement = rule.replacement !== undefined;
        found.push({
          kind: rule.kind,
          pack: "project/rules",
          ruleId: rule.id.includes("/") ? rule.id : `project/${rule.id}`,
          targetId: seg.id,
          ...(seg.line !== undefined ? { line: seg.line } : {}),
          ...(rule.kind === "defect" ? { severity: rule.severity } : { priority: rule.priority }),
          fixSafety: rule.fixSafety,
          actionType: rule.actionType || (hasReplacement ? (rule.replacement === "" ? "delete" : "replace") : "prompt"),
          originalQuote: quote,
          suggestedReplacement: hasReplacement ? rule.replacement : "",
          reason: rule.reason,
          locator: seg.locator || null,
        });
        break;
      }
    }
  }

  return found;
}

function applyRuleConfigOverrides(items, ruleOverrides = {}) {
  if (!ruleOverrides || Object.keys(ruleOverrides).length === 0) return items;
  const out = [];
  for (const item of items) {
    const bareId = item.ruleId.includes("/") ? item.ruleId.split("/").pop() : item.ruleId;
    const setting = ruleOverrides[item.ruleId] ?? ruleOverrides[bareId];
    if (setting === undefined) {
      out.push(item);
      continue;
    }
    const mode =
      typeof setting === "object"
        ? setting.enabled === false
          ? "off"
          : setting.severity || setting.priority || setting.level || "on"
        : String(setting);
    if (mode === "off") continue;
    const next = { ...item };
    if (next.kind === "defect" && (mode === "error" || mode === "warning")) {
      next.severity = mode;
    } else if (
      next.kind === "suggestion" &&
      (mode === "strong" || mode === "moderate" || mode === "hint")
    ) {
      next.priority = mode;
    }
    out.push(next);
  }
  return out;
}

/**
 * Execute Steps 2-6 of the 7-Step Kernel Pipeline for a single target file.
 * Enforces lazy stage-gated loading:
 * - Step 3 imports `scripts/` ONLY for admitted Packs with `hasScripts`.
 * - Step 4 reads/compiles `prompts/` ONLY when `!config.noLlm` AND `route.execute` is active!
 */
export async function runDocumentPipeline({
  filePath,
  textContent = null,
  bufferContent = null,
  config,
  route,
  voiceProfile = null,
  cwd = process.cwd(),
}) {
  const startedAt = Date.now();
  const effective = resolvePerFileSettings(filePath, cwd, config);
  const relDisplayPath = effective.relFromCwd || filePath;

  if (effective.ignored) {
    return {
      doc: null,
      activePacks: [],
      skippedByIgnore: true,
      effectiveFailOn: effective.failOn,
      report: null,
      items: [],
      routeHint: null,
      routeFallback: false,
      durationMs: Date.now() - startedAt,
    };
  }

  // Step 2: Document Parsing & Physical Coordinate Modeling
  let doc;
  try {
    doc =
      bufferContent !== null
        ? parseDocumentBuffer(bufferContent, filePath)
        : textContent !== null
          ? parseDocumentText(textContent, filePath)
          : parseDocumentFile(filePath);
  } catch (err) {
    throw new DislopConfigError(err.message);
  }

  // Preserve rawSource on text/markup docs (essential for stdin `--format diff` and inline ignore auditing)
  if (doc && typeof doc.rawSource !== "string" && !BINARY_FORMATS.has(doc.format)) {
    if (typeof textContent === "string") {
      doc.rawSource = textContent;
    } else if (bufferContent !== null) {
      doc.rawSource = Buffer.isBuffer(bufferContent)
        ? bufferContent.toString("utf8")
        : String(bufferContent);
    } else if (doc.filePath && fs.existsSync(doc.filePath)) {
      try {
        doc.rawSource = fs.readFileSync(doc.filePath, "utf8");
      } catch {
        // Ignore read failures for virtual paths
      }
    }
  }

  const resolvedLanguages =
    Array.isArray(effective.docLang) && effective.docLang.length > 0
      ? effective.docLang
      : Array.isArray(doc.languages) && doc.languages.length > 0
        ? doc.languages
        : [doc.language];
  const explicitModalities = Array.isArray(effective.modality) && effective.modality.length > 0;
  const resolvedModalities = explicitModalities ? effective.modality : [doc.modality];
  const resolvedGenres =
    Array.isArray(effective.genre) && effective.genre.length > 0 ? effective.genre : [];
  const diagnosticLang =
    effective.reportLang && effective.reportLang !== "auto"
      ? effective.reportLang
      : resolvedLanguages[0] || doc.language;

  // Step 3: Zero-Import Metadata Admission + Lazy `scripts/` Execution
  // Always run deterministic Script Packs (even when `routing: "off"`, which disables LLM evaluation only)
  let activePacks;
  try {
    activePacks = await resolveActivePacks(doc, {
      packSpecifiers: effective.packs,
      extraPackSpecifiers: effective.extraPackSpecs,
      languages: resolvedLanguages,
      modalities: resolvedModalities,
      genres: resolvedGenres,
      explicitModalities,
      cwd,
      packOrigin: effective.packOrigin,
      projectDir: config.projectDir || cwd,
    });
  } catch (err) {
    throw new DislopConfigError(err.message);
  }

  const deterministicItems = [
    ...(await runDeterministicPackChecks(doc, activePacks, {
      diagnosticLang,
      cwd,
    })),
    ...evaluateDeclarativeRules(
      doc,
      effective.relFromProject,
      config.declarativeRules,
      resolvedLanguages,
    ),
  ];

  // Step 4: Lazy `prompts/` Loading & 3-Tier LLM Evaluation (ONLY when an LLM route is active for this file!)
  const anyPackHasPrompts = activePacks.some((p) => p.hasPrompts);
  let llmItems = [];
  let documentToneAnchor = "";
  let detectedGenre = "";
  let engineUsed = "deterministic";
  let routeHint = null;

  const isRemoteRoute = Boolean(
    route && (route.tier === "cloud" || (route.tier === "byok" && !route.isLoopback)),
  );
  const suppressLlmForFile =
    Boolean(config.noLlm) ||
    effective.routing === "off" ||
    (effective.overrideLocal && isRemoteRoute);
  const fileRoute = suppressLlmForFile ? null : route;

  if (!suppressLlmForFile && anyPackHasPrompts && doc.segments.length > 0) {
    if (fileRoute && typeof fileRoute.execute === "function") {
      // Lazily read & compile `prompts/*.md` now that we know an LLM call will actually run
      const { rules: promptRules, roleHints } = await collectPackPromptRules(doc, activePacks, {
        diagnosticLang,
        cwd,
      });

      if (promptRules.length > 0) {
        engineUsed = fileRoute.engineLabel;
        const chunks = buildSlidingWindowChunks(doc, {
          maxInputTokens: fileRoute.maxInputTokens || 12000,
          maxInputChars: fileRoute.maxInputChars || 0,
        });

        for (const chunk of chunks) {
          const payload = assemblePromptPayload({
            doc,
            promptRules,
            roleHints,
            voiceProfile,
            chunk,
            globalToneAnchor: documentToneAnchor || null,
            diagnosticLang,
            genres: resolvedGenres,
            modalities: resolvedModalities,
          });

          try {
            const chunkDoc = {
              ...doc,
              filePath: path.basename(doc.filePath || "document"),
              segments: chunk.segments,
            };
            const rawResponse = await fileRoute.execute(payload, chunkDoc, promptRules, {
              docLang: resolvedLanguages,
              reportLang: diagnosticLang,
              modality: resolvedModalities,
              genre: resolvedGenres,
              packs: activePacks.map((p) => p.name),
              voiceProfile,
              globalToneAnchor: documentToneAnchor || null,
              readonlyContext: chunk.readonlyContext || [],
            });
            const normalized = normalizeLlmResponseItems(rawResponse, {
              doc,
              chunkSegments: chunk.segments,
              promptRules,
            });
            if (!documentToneAnchor && normalized.documentToneAnchor) {
              documentToneAnchor = normalized.documentToneAnchor;
            }
            if (!detectedGenre && normalized.detectedGenre) {
              detectedGenre = normalized.detectedGenre;
            }
            llmItems.push(...normalized.items.map((item) => ({ ...item, _source: "llm" })));
          } catch (err) {
            if (err?.authError || config.explicitEngine) {
              throw new DislopConfigError(err.message);
            }
            if (fileRoute.tier === "cloud" || fileRoute.tier === "byok") {
              const completed = chunk.chunkIndex;
              routeHint =
                completed > 0
                  ? `⚠️ ${fileRoute.engineLabel} failed on chunk ${completed + 1}/${chunks.length} (${err?.message || "request failed"}); kept ${completed} completed chunk(s) plus deterministic checks.`
                  : `⚠️ ${fileRoute.engineLabel} unavailable (${err?.message || "request failed"}); showing deterministic checks only.`;
              if (completed === 0) {
                engineUsed = "deterministic";
                llmItems = [];
              }
              break;
            }
            engineUsed = "deterministic";
            routeHint = err?.ollamaMissing
              ? "💡 Ollama is missing on this machine; showing deterministic checks only. Install Ollama (https://ollama.com) for Tier 3 local LLM checks."
              : "💡 Local Ollama runtime unreachable (is 'ollama serve' running?); showing deterministic checks only.";
            llmItems = [];
            break;
          }
        }
      }
    } else if (route?.hint) {
      // Notice: `prompts/*.md` are NOT read at all when falling back to deterministic mode!
      routeHint = route.hint;
    }
  }

  // Step 5: Dual Post-LLM Fact Gate (lazily invokes `scripts/` `verifyFix` if present)
  const combinedRaw = [...deterministicItems, ...llmItems];
  const gatedItems = await applyDualFactGate(combinedRaw, doc, activePacks);
  let adjustedItems = applyRuleConfigOverrides(gatedItems, effective.rules);

  // Track inline `<!-- dislop-disable ... -->` directives (apply rule-scoped waivers + report unused waivers when requested)
  const inlineDirectives =
    !BINARY_FORMATS.has(doc.format) && typeof doc.rawSource === "string"
      ? extractInlineSuppressionDirectives(doc.rawSource, doc.format)
      : [];

  if (inlineDirectives.length > 0) {
    const scopedDirectives = inlineDirectives.filter((d) => d.targetRules.length > 0);
    if (scopedDirectives.length > 0) {
      const kept = [];
      for (const item of adjustedItems) {
        const itemLine = item.line || 0;
        const bareId = getBareRuleId(item.ruleId);
        let suppressed = false;
        for (const dir of scopedDirectives) {
          const lineMatches =
            dir.kind === "block"
              ? itemLine >= dir.line && itemLine <= dir.endLine
              : itemLine === dir.targetLine;
          if (!lineMatches) continue;
          if (dir.targetRules.some((r) => r === item.ruleId || r === bareId)) {
            dir.suppressedCount += 1;
            suppressed = true;
            break;
          }
        }
        if (!suppressed) kept.push(item);
      }
      adjustedItems = kept;
    }

    if (config.reportUnusedIgnores) {
      for (const dir of inlineDirectives) {
        if (dir.targetRules.length > 0) continue;
        if (!dir.suppressedText || !dir.suppressedText.trim()) {
          dir.suppressedCount = 0;
          continue;
        }
        try {
          const miniDoc = parseDocumentText(dir.suppressedText, doc.filePath, doc.format);
          const miniPacks =
            doc.segments.length > 0
              ? activePacks
              : await resolveActivePacks(miniDoc, {
                  packSpecifiers: effective.packs,
                  extraPackSpecifiers: effective.extraPackSpecs,
                  languages:
                    Array.isArray(effective.docLang) && effective.docLang.length > 0
                      ? effective.docLang
                      : [miniDoc.language],
                  modalities: resolvedModalities,
                  genres: resolvedGenres,
                  explicitModalities,
                  cwd,
                  packOrigin: effective.packOrigin,
                  projectDir: config.projectDir || cwd,
                });
          const miniDet = [
            ...(await runDeterministicPackChecks(miniDoc, miniPacks, {
              diagnosticLang,
              cwd,
            })),
            ...evaluateDeclarativeRules(
              miniDoc,
              effective.relFromProject,
              config.declarativeRules,
              resolvedLanguages,
            ),
          ];
          const miniAdjusted = applyRuleConfigOverrides(miniDet, effective.rules);
          dir.suppressedCount = miniAdjusted.length;
        } catch {
          dir.suppressedCount = 0;
        }
      }
    }
  }

  const unusedDirectives = config.reportUnusedIgnores
    ? inlineDirectives.filter((d) => d.suppressedCount === 0)
    : [];
  for (const dir of unusedDirectives) {
    adjustedItems.push({
      kind: "suggestion",
      pack: "common/core/hygiene",
      ruleId: "dislop/unused-ignore-directive",
      targetId: null,
      line: dir.line,
      priority: "hint",
      fixSafety: "manual",
      actionType: "delete",
      originalQuote: dir.rawComment,
      suggestedReplacement: "",
      reason:
        diagnosticLang === "zh"
          ? "\u672a\u751f\u6548\u7684\u5185\u8054\u5ffd\u7565\u6307\u4ee4\uff08\u6291\u5236\u4e86 0 \u6761\u95ee\u9898\uff09\uff0c\u5efa\u8bae\u79fb\u9664\u8fc7\u671f\u8c41\u514d\u6ce8\u91ca\u3002"
          : "Unused inline suppression directive suppressed 0 findings; remove stale waiver.",
    });
  }

  const orderedItems = finalizeReportItems(adjustedItems, doc, { level: effective.level || "all" });
  const summary = computeSummaryCounts(orderedItems);

  const skippedPromptOnlySet = new Set(
    engineUsed === "deterministic"
      ? activePacks.filter((p) => !p.hasScripts && p.hasPrompts).map((p) => p.name)
      : [],
  );
  if (engineUsed === "deterministic" && Array.isArray(effective.extraPackSpecs)) {
    const baseDir = config.projectDir || cwd;
    for (const ep of effective.extraPackSpecs) {
      const spec = typeof ep === "string" ? ep : ep?.spec;
      if (typeof spec === "string" && /\.pack\.md$/i.test(spec.trim())) {
        const trimmedSpec = spec.trim();
        const absSpec = resolveComparablePath(path.resolve(baseDir, trimmedSpec));
        const matchedActive = activePacks.some(
          (p) => p.sourcePath && resolveComparablePath(p.sourcePath) === absSpec,
        );
        if (!matchedActive && !skippedPromptOnlySet.has(trimmedSpec)) {
          skippedPromptOnlySet.add(trimmedSpec);
        }
      }
    }
  }
  const skippedPromptOnlyPacks = Array.from(skippedPromptOnlySet);

  const lowCoverageWarning =
    typeof doc.lowCoverageWarning === "string" && doc.lowCoverageWarning.trim()
      ? doc.lowCoverageWarning.trim()
      : doc.lowCoverageWarning && typeof doc.lowCoverageWarning === "object"
        ? String(doc.lowCoverageWarning.message || doc.lowCoverageWarning.reason || "").trim() || null
        : doc.lowCoverageWarning === true
          ? "Low text coverage extracted from large markup document (likely JS-hydrated); static checks may miss runtime-rendered copy."
          : null;

  const coverageWarnings = [];
  if (effective.overrideReplacedPacks) {
    const hasCoreProse = activePacks.some((p) => p.name.endsWith("/core/prose"));
    const hasCoreArtifactQa = activePacks.some((p) => p.name.endsWith("/core/artifact-qa"));
    const rawOmittedArtifactQa =
      Array.isArray(effective.overridePacksRaw) &&
      !effective.overridePacksRaw.some((spec) => String(spec).includes("artifact-qa"));
    if (doc.segments.length > 0 && !hasCoreProse) {
      coverageWarnings.push(
        "Override 'packs' replaced default packs and omitted core/prose; prose checks did not run.",
      );
    }
    if (!hasCoreArtifactQa || rawOmittedArtifactQa) {
      coverageWarnings.push(
        hasCoreArtifactQa
          ? "Override 'packs' omitted core/artifact-qa (re-injected automatically for safety; consider using 'extraPacks' instead of replacing 'packs')."
          : "Override 'packs' replaced default packs and omitted core/artifact-qa; artifact QA checks did not run.",
      );
    }
  }

  const coverage =
    doc.segments.length > 0
      ? { segmentCount: doc.segments.length, status: "inspected" }
      : {
          segmentCount: 0,
          status: "container-only",
          notice: diagnosticLang === "zh" ? ZERO_SEGMENTS_NOTICE_ZH : ZERO_SEGMENTS_NOTICE_EN,
        };
  if (skippedPromptOnlyPacks.length > 0) {
    coverage.skippedPromptOnlyPacks = skippedPromptOnlyPacks;
  }
  if (lowCoverageWarning) {
    coverage.lowCoverageWarning = lowCoverageWarning;
    if (!coverage.warning) coverage.warning = lowCoverageWarning;
  }
  if (coverageWarnings.length > 0) {
    coverage.warnings = coverageWarnings;
  }
  if (unusedDirectives.length > 0) {
    coverage.unusedIgnores = unusedDirectives.map((d) => ({
      line: d.line,
      directive: d.rawComment,
    }));
  }

  const report = {
    schema: "dislop.report/1",
    tool: { name: "dislop", version: DISLOP_VERSION },
    file: relDisplayPath.replace(/\\/g, "/"),
    language: resolvedLanguages[0] || doc.language,
    languages: resolvedLanguages,
    modalities: resolvedModalities,
    genres: resolvedGenres,
    engine: engineUsed,
    mountedPacks: activePacks.map((p) => p.name),
    coverage,
    documentToneAnchor,
    ...(detectedGenre ? { detectedGenre } : {}),
    summary,
    items: orderedItems.map(serializeCleanReportItem),
  };

  return {
    doc,
    activePacks,
    effectiveFailOn: effective.failOn,
    report,
    items: orderedItems,
    routeHint,
    routeFallback: Boolean(routeHint),
    durationMs: Date.now() - startedAt,
  };
}

export function arbitrateExitCode(entries, { failOn = "error", explicitFailOn = false } = {}) {
  for (const entry of entries) {
    const report = entry?.report || entry;
    const mode = explicitFailOn ? failOn : (entry?.effectiveFailOn || failOn || "error");
    if (mode === "none") continue;
    if ((report?.summary?.defects?.error || 0) > 0) {
      return 1;
    }
    if (mode === "warning" && (report?.summary?.defects?.warning || 0) > 0) {
      return 1;
    }
  }
  return 0;
}
