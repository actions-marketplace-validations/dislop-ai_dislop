import fs from "node:fs";
import { formatDisplayCoordinate } from "../kernel/document-model.mjs";
import { applyPatchesToText, renderUnifiedDiff } from "../kernel/patcher.mjs";
import { ZERO_SEGMENTS_NOTICE_EN, ZERO_SEGMENTS_NOTICE_ZH } from "../kernel/pipeline.mjs";
import { DISLOP_VERSION } from "../kernel/version.mjs";

/**
 * Render `--format json` (`dislop.report/1` verbatim for single file; array of `dislop.report/1` for multi-file).
 */
export function formatJsonReports(results) {
  if (results.length === 1) {
    return `${JSON.stringify(results[0].report, null, 2)}\n`;
  }
  return `${JSON.stringify(results.map((r) => r.report), null, 2)}\n`;
}

/**
 * Render `--format agent`: token-compact structured feed for Coding & Writing Agents.
 */
export function formatAgentReports(results) {
  const blocks = [];

  for (const { report } of results) {
    const defectTotal = (report.summary.defects.error || 0) + (report.summary.defects.warning || 0);
    const suggestionTotal =
      (report.summary.suggestions.strong || 0) +
      (report.summary.suggestions.moderate || 0) +
      (report.summary.suggestions.hint || 0);

    const coverageNote =
      report.coverage && report.coverage.segmentCount === 0 ? " coverage=0-segments" : "";
    const lines = [
      `# dislop file=${report.file} engine=${report.engine} defects=${defectTotal} suggestions=${suggestionTotal}${coverageNote}`,
    ];
    if (report.coverage && report.coverage.segmentCount === 0) {
      lines.push(
        `# notice: ${report.coverage.notice || "0 inspectable text segments extracted; only container checks ran."}`,
      );
    }
    if (report.coverage?.skippedPromptOnlyPacks?.length > 0) {
      lines.push(
        `# notice: skippedPromptOnlyPacks=${report.coverage.skippedPromptOnlyPacks.join(",")}`,
      );
    }
    if (report.coverage?.lowCoverageWarning) {
      lines.push(`# warning: ${report.coverage.lowCoverageWarning}`);
    }
    if (Array.isArray(report.coverage?.warnings)) {
      for (const w of report.coverage.warnings) {
        lines.push(`# warning: ${w}`);
      }
    }

    for (const item of report.items) {
      const coord = formatDisplayCoordinate(item.targetId, item.line);
      const headerKind =
        item.kind === "defect"
          ? `DEFECT(${item.severity},${item.fixSafety})`
          : `SUGGESTION(${item.priority},${item.fixSafety})`;
      lines.push(`${coord} ${headerKind} ${item.ruleId}`);
      lines.push(`  quote: ${JSON.stringify(item.originalQuote)}`);
      lines.push(`  reason: ${item.reason}`);

      if (item.actionType === "delete" && item.fixSafety !== "manual") {
        lines.push("  fix: DELETE");
      } else if (item.suggestedReplacement) {
        lines.push(`  fix: ${JSON.stringify(item.suggestedReplacement)}`);
      } else if (item.rewritePrompt) {
        lines.push(`  prompt: ${item.rewritePrompt}`);
      }
      if (item.verificationNote) {
        lines.push(`  note: ${item.verificationNote}`);
      }
    }

    blocks.push(lines.join("\n"));
  }

  return `${blocks.join("\n\n")}\n`;
}

function toSarifArtifactUri(filePath) {
  const raw = String(filePath || "stdin");
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) return raw;
  const normalized = raw.replace(/\\/g, "/");
  if (normalized.startsWith("//")) {
    const rest = normalized.slice(2).split("/").map((seg) => encodeURIComponent(seg));
    return `file://${rest.join("/")}`;
  }
  if (/^[a-zA-Z]:\//.test(normalized)) {
    const parts = normalized.split("/").map((seg, idx) => (idx === 0 ? seg : encodeURIComponent(seg)));
    return `file:///${parts.join("/")}`;
  }
  if (normalized.startsWith("/")) {
    const parts = normalized.split("/").map((seg) => encodeURIComponent(seg));
    return `file://${parts.join("/")}`;
  }
  return normalized
    .split("/")
    .map((seg) => (seg === "." || seg === ".." ? seg : encodeURIComponent(seg)))
    .join("/");
}

/**
 * Render `--format sarif` (SARIF 2.1.0).
 * Maps `Suggestion` items strictly to `"note"` so IDE/GitHub integrations NEVER display red errors for prose.
 */
export function formatSarifReports(results) {
  const rulesMap = new Map();
  const sarifResults = [];

  for (const { report } of results) {
    for (const item of report.items) {
      if (!rulesMap.has(item.ruleId)) {
        rulesMap.set(item.ruleId, {
          id: item.ruleId,
          shortDescription: { text: item.reason },
        });
      }

      const level =
        item.kind === "defect"
          ? item.severity === "error"
            ? "error"
            : "warning"
          : "note";

      sarifResults.push({
        ruleId: item.ruleId,
        level,
        message: {
          text: item.rewritePrompt ? `${item.reason} (${item.rewritePrompt})` : item.reason,
        },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: toSarifArtifactUri(report.file) },
              region: {
                startLine: Number.isInteger(item.line) && item.line > 0 ? item.line : 1,
                snippet: { text: item.originalQuote },
              },
            },
          },
        ],
      });
    }
  }

  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "dislop",
            version: DISLOP_VERSION,
            informationUri: "https://dislop.com",
            rules: Array.from(rulesMap.values()),
          },
        },
        results: sarifResults,
      },
    ],
  };

  return `${JSON.stringify(sarif, null, 2)}\n`;
}

function escapeGithubProperty(value) {
  return String(value ?? "")
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A")
    .replace(/:/g, "%3A")
    .replace(/,/g, "%2C");
}

function escapeGithubData(value) {
  return String(value ?? "")
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
}

/**
 * Render `--format github`: GitHub Actions workflow command annotations (`::error`, `::warning`, `::notice`).
 */
export function formatGithubReports(results) {
  const lines = [];

  for (const { report } of results) {
    const escapedFile = escapeGithubProperty(report.file || "document");
    for (const item of report.items || []) {
      const level =
        item.kind === "defect"
          ? item.severity === "error"
            ? "error"
            : "warning"
          : item.priority === "strong"
            ? "warning"
            : "notice";
      const lineNum = Number.isInteger(item.line) && item.line > 0 ? item.line : 1;
      const body = item.rewritePrompt ? `${item.reason} (${item.rewritePrompt})` : item.reason;
      const message = `[${item.ruleId}] ${body}`;
      lines.push(`::${level} file=${escapedFile},line=${lineNum}::${escapeGithubData(message)}`);
    }
  }

  return lines.length > 0 ? `${lines.join("\n")}\n` : "";
}

/**
 * Render `--format diff`: preview unified diff for all `safe` / `review` items without modifying disk.
 */
export function formatDiffReports(results) {
  const chunks = [];
  for (const { doc, items, report } of results) {
    const patchable = items.filter(
      (i) =>
        i.fixSafety !== "manual" &&
        (i.actionType === "delete" || (i.actionType === "replace" && i.suggestedReplacement !== "")),
    );
    if (patchable.length === 0) continue;

    if (doc.format === "docx" || doc.format === "pptx") {
      for (const p of patchable) {
        chunks.push(
          `--- a/${report.file} [${p.targetId}]\n+++ b/${report.file} [${p.targetId}]\n-${p.originalQuote}\n+${p.actionType === "delete" ? "" : p.suggestedReplacement}`,
        );
      }
      continue;
    }

    let orig = typeof doc.rawSource === "string" ? doc.rawSource : null;
    if (orig === null) {
      if (!doc.filePath || !fs.existsSync(doc.filePath)) continue;
      orig = fs.readFileSync(doc.filePath, "utf8");
    }
    const next = applyPatchesToText(
      orig,
      doc,
      patchable.map((i) => ({
        targetId: i.targetId,
        locator: i._locator || null,
        originalQuote: i.originalQuote,
        replacement: i.actionType === "delete" ? "" : i.suggestedReplacement,
      })),
    );
    const diff = renderUnifiedDiff(report.file, orig, next);
    if (diff) chunks.push(diff);
  }

  return chunks.length > 0 ? `${chunks.join("\n\n")}\n` : "";
}

/**
 * Render `--format text`: Dual-Track human-readable terminal report.
 */
export function formatTextReports(results, { lang = "en" } = {}) {
  const sections = [];

  for (const { report } of results) {
    const defects = report.items.filter((i) => i.kind === "defect");
    const suggestions = report.items.filter((i) => i.kind === "suggestion");

    const lines = [
      `${report.file}  (engine: ${report.engine}, packs: ${report.mountedPacks.join(", ")})`,
    ];

    if (report.documentToneAnchor) {
      lines.push(`  Tone: ${report.documentToneAnchor}`);
    }
    if (report.detectedGenre) {
      lines.push(`  Genre: ${report.detectedGenre}`);
    }

    if (report.coverage && report.coverage.segmentCount === 0) {
      const rawNotice = report.coverage.notice;
      const localizedNotice =
        lang === "zh"
          ? !rawNotice || rawNotice === ZERO_SEGMENTS_NOTICE_EN
            ? ZERO_SEGMENTS_NOTICE_ZH
            : rawNotice
          : rawNotice || ZERO_SEGMENTS_NOTICE_EN;
      lines.push(
        lang === "zh"
          ? `  \u63d0\u793a: ${localizedNotice}`
          : `  Notice: ${localizedNotice}`,
      );
    }
    if (report.coverage?.skippedPromptOnlyPacks?.length > 0) {
      const packList = report.coverage.skippedPromptOnlyPacks.join(", ");
      lines.push(
        lang === "zh"
          ? `  \u63d0\u793a: \u786e\u5b9a\u6027\u6a21\u5f0f\u4e0b\u5df2\u8df3\u8fc7\u4ec5\u63d0\u793a\u8bcd Pack: ${packList}\uff08\u542f\u7528 LLM \u8def\u7531\u540e\u53ef\u8fd0\u884c\uff09\u3002`
          : `  Notice: Prompt-only pack(s) skipped in deterministic mode: ${packList} (enable an LLM route to run them).`,
      );
    }
    if (report.coverage?.lowCoverageWarning) {
      lines.push(
        lang === "zh"
          ? `  \u8b66\u544a: ${report.coverage.lowCoverageWarning}`
          : `  Warning: ${report.coverage.lowCoverageWarning}`,
      );
    }
    if (Array.isArray(report.coverage?.warnings)) {
      for (const w of report.coverage.warnings) {
        lines.push(
          lang === "zh" ? `  \u8b66\u544a: ${w}` : `  Warning: ${w}`,
        );
      }
    }

    if (defects.length === 0 && suggestions.length === 0) {
      lines.push(
        lang === "zh"
          ? "  \u672a\u53d1\u73b0\u5df2\u77e5\u786c\u4f24\u6216\u53bb\u5473\u5efa\u8bae\u3002"
          : "  No artifact defects or editorial suggestions found.",
      );
      sections.push(lines.join("\n"));
      continue;
    }

    if (defects.length > 0) {
      lines.push(lang === "zh" ? "\n  [\u4ea4\u4ed8\u786c\u4f24 DEFECTS]" : "\n  [DEFECTS]");
      for (const d of defects) {
        const coord = formatDisplayCoordinate(d.targetId, d.line);
        lines.push(`  - ${d.severity.toUpperCase().padEnd(7)} ${coord} ${d.ruleId} (${d.fixSafety})`);
        lines.push(`    Quote : "${d.originalQuote}"`);
        lines.push(`    Reason: ${d.reason}`);
        if (d.actionType === "delete" && d.fixSafety !== "manual") {
          lines.push("    Fix   : (Delete span)");
        } else if (d.suggestedReplacement) {
          lines.push(`    Fix   : "${d.suggestedReplacement}"`);
        } else if (d.rewritePrompt) {
          lines.push(`    Action: ${d.rewritePrompt}`);
        }
      }
    }

    if (suggestions.length > 0) {
      lines.push(
        lang === "zh"
          ? "\n  [\u7f16\u8f91\u5efa\u8bae SUGGESTIONS \u2014 exit 0]"
          : "\n  [SUGGESTIONS — non-blocking, exit 0]",
      );
      for (const s of suggestions) {
        const coord = formatDisplayCoordinate(s.targetId, s.line);
        lines.push(`  - ${s.priority.toUpperCase().padEnd(8)} ${coord} ${s.ruleId} (${s.fixSafety})`);
        lines.push(`    Quote : "${s.originalQuote}"`);
        lines.push(`    Reason: ${s.reason}`);
        if (s.actionType === "delete" && s.fixSafety !== "manual") {
          lines.push("    Fix   : (Delete sentence)");
        } else if (s.suggestedReplacement) {
          lines.push(`    Fix   : "${s.suggestedReplacement}"`);
        } else if (s.rewritePrompt) {
          lines.push(`    Prompt: ${s.rewritePrompt}`);
        }
        if (s.verificationNote) {
          lines.push(`    Gate  : ${s.verificationNote}`);
        }
      }
    }

    sections.push(lines.join("\n"));
  }

  return `${sections.join("\n\n")}\n`;
}

export function renderReports(results, format = "text", { lang = "en" } = {}) {
  switch (format) {
    case "json":
      return formatJsonReports(results);
    case "agent":
      return formatAgentReports(results);
    case "sarif":
      return formatSarifReports(results);
    case "github":
      return formatGithubReports(results);
    case "diff":
      return formatDiffReports(results);
    case "text":
    default:
      return formatTextReports(results, { lang });
  }
}
