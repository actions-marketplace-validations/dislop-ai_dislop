import fs from "node:fs";
import path from "node:path";
import { definePackScripts, maskInlineCode } from "dislop/sdk";

const UNIVERSAL_PLACEHOLDER_PATTERNS = [
  /\[(?:TODO|TBD|FIXME|XXX)(?:[:\s][^\][\n]{0,60})?\](?!\s*\()/gi,
  /\[(?:(?:INSERT|ADD|YOUR|PLACEHOLDER|ENTER|FILL_IN|REPLACE)_[A-Z0-9_]{1,40}|(?:COMPANY|CLIENT|RECIPIENT|AUTHOR|PROJECT|USER|PRODUCT)_NAME|PLACEHOLDER)\](?!\s*\()/g,
  /\{\{\s*[A-Za-z_][A-Za-z0-9_.-]{0,40}\s*\}\}/g,
  /<INSERT_[A-Z0-9_]{1,40}>/g,
];

const DOMAIN_ACRONYM_BRACKET_ALLOWLIST = new Set([
  "RFC", "HTTP", "HTTPS", "INFO", "WARN", "ERROR", "DEBUG", "TRACE", "FATAL",
  "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS",
  "JSON", "XML", "YAML", "HTML", "CSS", "SQL", "API", "CLI", "SDK", "MCP",
  "OK", "PASS", "FAIL", "SKIP", "DONE", "WIP", "NEW", "BETA", "ALPHA",
  "UTC", "GMT", "ISO", "UTF", "ASCII", "TCP", "UDP", "TLS", "SSL", "DNS",
  "URL", "URI", "EOF", "PDF", "PNG", "SVG", "CSV", "TSV", "DOCX", "PPTX",
  "CPU", "GPU", "RAM", "SSD", "IO", "OS", "UI", "UX", "CI", "CD", "PR", "QA",
  "EN", "ZH", "JA", "KO", "US", "EU", "CN", "HK", "TW",
]);

const GENERIC_PDF_TITLE_RE =
  /^(?:untitled(?:\s+document)?|document\d*|index\.html?|draft(?:\.(?:md|html?|docx|pdf))?|new\s+document|microsoft\s+word\s*-\s*document\d*|https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/.*)?)$/i;

const DOCX_BROKEN_FIELD_REF_RE =
  /Error!\s+(?:Reference source not found|Bookmark not defined|Not a valid bookmark self-reference|Hyperlink reference not valid)\.?/i;

const DOCX_RAW_TABLE_SEP_RE =
  /(?:^|\n)\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*(?:\n|$)/;

const DOCX_RAW_FENCE_RE =
  /(?:^|\n)\s*```[a-zA-Z0-9_+-]*\s*(?:\n|$)/;

const CITATION_ARTIFACT_RE =
  /(?::contentReference\[oaicite:\d+\](?:\{[^}]*\})?|\[(?:oaicite|turn\d+search\d+|citation):\s*[^\]]+\])/i;

const LOCAL_HOME_PATH_RE =
  /(?:file:\/\/\/(?:Users|home|private\/var|[A-Za-z]:)[^\s)"'<>`\uFF0C\u3002\u3001\uFF09\uFF1B\uFF1A\u3011\u300D\u300F]*|(?<![A-Za-z0-9:/._-])\/(?:Users|home)\/[A-Za-z0-9._-]+\/[^\s)"'<>`\uFF0C\u3002\u3001\uFF09\uFF1B\uFF1A\u3011\u300D\u300F]*|[A-Za-z]:\\+Users\\[A-Za-z0-9._-]+\\+[^\s)"'<>`\uFF0C\u3002\u3001\uFF09\uFF1B\uFF1A\u3011\u300D\u300F]*)/;

const PLACEHOLDER_LOCAL_USERNAMES = new Set([
  "alice",
  "bob",
  "user",
  "username",
  "me",
  "yourname",
  "demo",
]);

function isPlaceholderLocalPath(candidate) {
  const str = String(candidate || "");
  if (/^file:\/\//i.test(str)) return false;
  const m = str.match(/(?:\/(?:Users|home)\/|[A-Za-z]:\\+Users\\+)([A-Za-z0-9._-]+)(?:\/|\\)/);
  if (!m) return false;
  return PLACEHOLDER_LOCAL_USERNAMES.has(m[1].toLowerCase());
}

const TRAILING_PATH_PUNCT = new Set([
  ".", ",", ";", ":", "!", "?", "*", "]", "}",
  "\u2019", "\u201D", "\uFF01", "\uFF1F", "\u300B",
]);

function trimTrailingPathPunct(str) {
  let end = str.length;
  while (end > 0 && TRAILING_PATH_PUNCT.has(str[end - 1])) {
    end -= 1;
  }
  return str.slice(0, end);
}

function safeDecodeUriComponent(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isExternalOrSpecialScheme(url) {
  return /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/.test(url);
}

function localTargetExists(docDir, cleanRel) {
  const resolvedTarget = path.resolve(docDir, cleanRel);
  const candidates = [
    resolvedTarget,
    `${resolvedTarget}.html`,
    `${resolvedTarget}.md`,
    path.join(resolvedTarget, "index.html"),
    path.join(resolvedTarget, "index.md"),
  ];
  if (candidates.some((c) => fs.existsSync(c))) {
    return true;
  }
  for (const staticSubdir of ["site", "dist", "public"]) {
    const altBase = path.resolve(docDir, "..", staticSubdir, cleanRel);
    if (
      fs.existsSync(altBase) ||
      fs.existsSync(`${altBase}.html`) ||
      fs.existsSync(path.join(altBase, "index.html"))
    ) {
      return true;
    }
  }
  return false;
}

export default definePackScripts({
  check(doc, ctx) {
    const isRenderedArtifact = ["html", "jsx", "tsx", "svg", "docx", "pptx", "pdf"].includes(
      doc.format,
    );
    const reportedLeaks = new Set();
    const reportedPaths = new Set();

    for (const seg of doc.segments) {
      const proseOnly = maskInlineCode(seg.text);

      for (const re of UNIVERSAL_PLACEHOLDER_PATTERNS) {
        for (const m of proseOnly.matchAll(re)) {
          const hitQuote = seg.text.slice(m.index, m.index + m[0].length);
          const bracketInner = hitQuote.startsWith("[") && hitQuote.endsWith("]")
            ? hitQuote.slice(1, -1).trim().toUpperCase()
            : "";
          if (bracketInner && DOMAIN_ACRONYM_BRACKET_ALLOWLIST.has(bracketInner)) {
            continue;
          }
          ctx.reportDefect({
            ruleId: "unfilled-placeholder",
            severity: "error",
            targetId: seg.id,
            line: seg.line,
            originalQuote: hitQuote,
            fixSafety: "manual",
            actionType: "prompt",
            reason: "Unfilled developer or template token left in deliverable.",
            rewritePrompt: "Fill this field only from a verified source. Keep deadlines, conditions and exceptions in the same sentence. If the value is unknown, list it separately and ask the author before publishing.",
          });
        }
      }

      const citeMatch = proseOnly.match(CITATION_ARTIFACT_RE);
      if (citeMatch) {
        const hitQuote = seg.text.slice(citeMatch.index, citeMatch.index + citeMatch[0].length);
        ctx.reportDefect({
          ruleId: "chatbot-citation-leak",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: hitQuote,
          fixSafety: "safe",
          actionType: "delete",
          suggestedReplacement: "",
          reason: "Internal AI search/citation token leaked into output text.",
        });
      }
    }

    const docDir = doc.filePath ? path.dirname(path.resolve(ctx.cwd, doc.filePath)) : ctx.cwd;
    const links =
      Array.isArray(doc.links) && doc.links.length > 0
        ? doc.links
        : doc.artifacts?.links || [];
    for (const link of links) {
      const url = String(link.url || "").trim();

      if (url === "") {
        ctx.reportDefect({
          ruleId: "empty-link-target",
          severity: "error",
          targetId: link.segmentId || null,
          line: link.line,
          originalQuote: link.raw || link.url,
          fixSafety: "manual",
          actionType: "prompt",
          reason: "Link has an empty destination URL.",
          rewritePrompt: "Provide a valid destination URL or unwrap the link.",
          locator: link.locator,
        });
        continue;
      }

      if (url === "#" || /^javascript:\s*(?:void\(0\)|;)?$/i.test(url)) {
        const rawLinkStr = String(link.raw || "");
        const isEmptyHydrated =
          link.isEmptyHydratedAnchor === true ||
          (url === "#" &&
            typeof link.label === "string" &&
            link.label.trim() === "" &&
            /\b(?:id|data-[a-z0-9-]+)\s*=/i.test(rawLinkStr));
        const isInteractiveControl =
          typeof link.isInteractiveAnchor === "boolean"
            ? link.isInteractiveAnchor
            : /(?<![A-Za-z0-9_-])on[cC]lick\s*=\s*(?:"[^"\s][^"]*"|'[^'\s][^']*'|\{[^}]+\})|\brole\s*=\s*["']button["']|\bdata-(?:bs-)?toggle\s*=\s*["'][^"']+["']|\baria-(?:controls|expanded)\s*=\s*["'][^"']+["']/i.test(
                rawLinkStr,
              );
        if (isEmptyHydrated || isInteractiveControl) {
          continue;
        }
        const isMarkupFormat = ["html", "jsx", "tsx"].includes(doc.format);
        ctx.reportDefect({
          ruleId: "placeholder-dead-link",
          severity: isMarkupFormat ? "error" : "warning",
          targetId: link.segmentId || null,
          line: link.line,
          originalQuote: link.raw || url,
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Placeholder non-navigating link target '${url}'.`,
          rewritePrompt: "Wire a real destination URL or use a <button type=\"button\"> control.",
          locator: link.locator,
        });
        continue;
      }

      if (
        !url.startsWith("#") &&
        !url.startsWith("/") &&
        !url.startsWith("~/") &&
        !isExternalOrSpecialScheme(url)
      ) {
        const cleanRel = safeDecodeUriComponent(url.split("#")[0].split("?")[0]);
        if (cleanRel && doc.filePath && fs.existsSync(doc.filePath)) {
          const isExtensionlessRoute =
            ["html", "jsx", "tsx"].includes(doc.format) &&
            cleanRel.endsWith("/") &&
            !path.extname(cleanRel.replace(/\/+$/, ""));
          if (!isExtensionlessRoute && !localTargetExists(docDir, cleanRel)) {
            ctx.reportDefect({
              ruleId: "broken-local-link",
              severity: "error",
              targetId: link.segmentId || null,
              line: link.line,
              originalQuote: link.raw || url,
              fixSafety: "manual",
              actionType: "prompt",
              reason: `Broken relative link: target '${cleanRel}' does not exist on disk.`,
              rewritePrompt: `Fix path '${cleanRel}' to point to an existing file.`,
              locator: link.locator,
            });
          }
        }
      }

      if (!/^https?:\/\//i.test(url) && LOCAL_HOME_PATH_RE.test(url) && !isPlaceholderLocalPath(url)) {
        const leakKey = `${link.segmentId || "doc"}:${url}`;
        if (!reportedLeaks.has(leakKey)) {
          reportedLeaks.add(leakKey);
          reportedPaths.add(url);
          ctx.reportDefect({
            ruleId: "local-path-leak",
            severity: isRenderedArtifact ? "error" : "warning",
            targetId: link.segmentId || null,
            line: link.line,
            originalQuote: link.raw || url,
            fixSafety: "manual",
            actionType: "prompt",
            reason: `Personal or local machine filesystem path leaked in deliverable link ('${url}').`,
            rewritePrompt: "Replace local machine path with a portable relative path or public URL.",
            locator: link.locator,
          });
        }
      }
    }

    const globalLeakRe = new RegExp(LOCAL_HOME_PATH_RE.source, "g");
    for (const seg of doc.segments || []) {
      const scanText = maskInlineCode(String(seg.text || "")).replace(
        /https?:\/\/[^\s)>\]"'`]+/gi,
        (um) => " ".repeat(um.length),
      );
      for (const m of scanText.matchAll(globalLeakRe)) {
        const leakedPath = trimTrailingPathPunct(m[0]);
        if (!leakedPath || isPlaceholderLocalPath(leakedPath)) continue;
        const leakKey = `${seg.id}:${leakedPath}`;
        const alreadyFromLink = reportedPaths.has(leakedPath) || reportedLeaks.has(`${seg.id}:${leakedPath}`);
        if (alreadyFromLink || reportedLeaks.has(leakKey)) continue;
        reportedLeaks.add(leakKey);
        reportedPaths.add(leakedPath);
        ctx.reportDefect({
          ruleId: "local-path-leak",
          severity: isRenderedArtifact ? "error" : "warning",
          targetId: seg.id,
          line: seg.line,
          originalQuote: leakedPath,
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Personal or local machine filesystem path leaked in content ('${leakedPath}').`,
          rewritePrompt: "Replace concrete local user path with a relative path, env placeholder, or public URL.",
        });
      }
    }

    const reportedRawLeakSegPatterns = new Set();
    for (const leak of doc.artifacts?.rawFormattingLeaks || []) {
      reportedRawLeakSegPatterns.add(`${leak.segmentId || "doc"}:${leak.pattern}`);
      let safeCleanup = "";
      let fixSafety = "manual";
      if (leak.pattern === "bold-asterisks" && /^\*\*([^*]+)\*\*$/.test(leak.text)) {
        const seg = doc.segments.find((s) => s.id === leak.segmentId);
        if (seg) {
          safeCleanup = seg.text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
          fixSafety = "safe";
        }
      }

      ctx.reportDefect({
        ruleId: "raw-markdown-leak",
        severity: "error",
        targetId: leak.segmentId,
        line: leak.line,
        originalQuote:
          fixSafety === "safe"
            ? doc.segments.find((s) => s.id === leak.segmentId)?.text || leak.text
            : leak.text,
        fixSafety,
        actionType: fixSafety === "safe" ? "replace" : "prompt",
        suggestedReplacement: safeCleanup,
        reason: `Unrendered raw Markdown syntax (${leak.pattern}) leaked into ${doc.format.toUpperCase()} content.`,
        ...(fixSafety === "manual"
          ? { rewritePrompt: "Convert raw Markdown syntax into native document formatting." }
          : {}),
      });
    }

    // PDF export hygiene checks (consumes doc.pdfSignals or doc.artifacts?.pdfSignals)
    const pdf = doc.pdfSignals || doc.artifacts?.pdfSignals;
    if (pdf) {
      for (const action of pdf.externalActions || []) {
        if (!action || (action.type !== "GoToR" && action.type !== "Launch")) continue;
        const target = String(action.target || action.type);
        ctx.reportDefect({
          ruleId: "pdf-external-file-action",
          severity: "error",
          targetId: null,
          ...(action.page ? { line: action.page } : {}),
          originalQuote: `/${action.type} ${target}`.slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `PDF contains an external local file action (/${action.type}) targeting '${target}', which breaks or triggers security warnings on recipient machines.`,
          rewritePrompt:
            "Replace /GoToR or /Launch file actions with portable https:// links or inline appendix content before exporting the PDF.",
        });
      }

      for (const mp of pdf.mojibakePages || []) {
        if (!mp || (mp.count !== undefined && mp.count <= 0)) continue;
        ctx.reportDefect({
          ruleId: "pdf-mojibake-or-tofu",
          severity: "error",
          targetId: null,
          ...(mp.page ? { line: mp.page } : {}),
          originalQuote: String(mp.sample || "\uFFFD").slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `PDF page ${mp.page || "?"} contains ${mp.count || 1} Unicode replacement character(s) (U+FFFD), indicating missing font glyphs or broken encoding.`,
          rewritePrompt:
            "Embed a font supporting the document script (such as a TrueType/CID Type0 font) and re-export the PDF.",
        });
      }

      const type3Fonts = (pdf.type3Fonts || []).filter((font) => font.hasUnmappedGlyphs);
      if (type3Fonts.length > 0) {
        const names = Array.from(new Set(type3Fonts.map((f) => String(f?.name || "Type3")))).slice(0, 5);
        const firstPage = type3Fonts.find((f) => f?.page)?.page;
        ctx.reportDefect({
          ruleId: "pdf-type3-font",
          severity: "warning",
          targetId: null,
          ...(firstPage ? { line: firstPage } : {}),
          originalQuote: `/Subtype /Type3 (${names.join(", ")})`.slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Some Type 3 glyphs (${names.join(", ")}) could not be decoded. Search and copy may omit text.`,
          rewritePrompt:
            "Copy the affected text from the PDF and compare it with the source. If characters are missing, export with a font that includes a Unicode mapping.",
        });
      }

      const rawTitle = typeof pdf.titleMetadata === "string" ? pdf.titleMetadata.trim() : "";
      if (rawTitle && GENERIC_PDF_TITLE_RE.test(rawTitle)) {
        ctx.reportDefect({
          ruleId: "pdf-generic-metadata-leak",
          severity: "warning",
          targetId: null,
          line: 1,
          originalQuote: rawTitle.slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `PDF /Title metadata leaked a generic scaffold or localhost default ('${rawTitle}').`,
          rewritePrompt:
            "Set an explicit <title> or PDF metadata title matching the deliverable before exporting.",
        });
      }

      const orphan = pdf.trailingOrphanPage;
      if (
        orphan &&
        (pdf.pageCount === undefined || pdf.pageCount >= 2) &&
        (orphan.wordCount === undefined || orphan.wordCount < 15)
      ) {
        ctx.reportDefect({
          ruleId: "pdf-trailing-orphan-page",
          severity: "warning",
          targetId: null,
          ...(orphan.page ? { line: orphan.page } : {}),
          originalQuote: String(orphan.sample || `Page ${orphan.page || pdf.pageCount || "?"}`).slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Final PDF page (page ${orphan.page || pdf.pageCount || "?"}) is a trailing orphan with only ${orphan.wordCount ?? 0} word(s), likely from pagination overflow.`,
          rewritePrompt:
            "Tighten margins, spacing, or print CSS page-break rules so the trailing line fits on the previous page.",
        });
      }
    }

    // DOCX hygiene checks (consumes doc.ooxmlSignals or doc.artifacts?.ooxmlSignals)
    const ooxml = doc.ooxmlSignals || doc.artifacts?.ooxmlSignals;
    const reportedFieldRefs = new Set();
    if (ooxml) {
      for (const ref of ooxml.brokenFieldRefs || []) {
        const text = String(ref?.text || "").trim();
        if (!text) continue;
        const key = `${ref.location || "doc"}:${text}`;
        if (reportedFieldRefs.has(key)) continue;
        reportedFieldRefs.add(key);
        ctx.reportDefect({
          ruleId: "docx-broken-field-ref",
          severity: "error",
          targetId: null,
          originalQuote: text.slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Word field reference failed to resolve (${ref.location || "word/document.xml"}).`,
          rewritePrompt:
            "Repair or remove the broken Word cross-reference or bookmark field and update fields before exporting.",
        });
      }

      for (const hf of ooxml.headerFooterPlaceholders || []) {
        const text = String(hf?.text || "").trim();
        if (!text) continue;
        ctx.reportDefect({
          ruleId: "docx-header-footer-placeholder",
          severity: "warning",
          targetId: null,
          originalQuote: text.slice(0, 120),
          fixSafety: "manual",
          actionType: "prompt",
          reason: `Unreplaced template placeholder found in DOCX header/footer (${hf.location || "header/footer"}).`,
          rewritePrompt:
            "Check the source for the title, company or date. Ask the author about missing details. Check each affected header or footer after export.",
        });
      }
    }

    if (doc.format === "docx") {
      if (reportedFieldRefs.size === 0) {
        const refSources =
          (doc.paragraphs || []).length > 0 ? doc.paragraphs : doc.segments || [];
        for (const unit of refSources) {
          const text = String(unit.text || "");
          const refMatch = text.match(DOCX_BROKEN_FIELD_REF_RE);
          if (refMatch) {
            const hasFieldXml = Boolean(unit.meta?.hasFieldXml);
            const idx = refMatch.index ?? 0;
            const prevCh = idx > 0 ? text[idx - 1] : "";
            const nextCh = text[idx + refMatch[0].length] || "";
            const isQuotedMention =
              /["'\u201c\u2018\u300c`]/.test(prevCh) || /["'\u201d\u2019\u300d`]/.test(nextCh);
            if (!hasFieldXml && isQuotedMention) continue;
            ctx.reportDefect({
              ruleId: "docx-broken-field-ref",
              severity: "error",
              targetId: unit.segmentIds?.[0] || unit.id || null,
              line: unit.line,
              originalQuote: refMatch[0],
              fixSafety: "manual",
              actionType: "prompt",
              reason: "Word field reference failed to resolve in DOCX paragraph.",
              rewritePrompt:
                "Repair or remove the broken Word cross-reference or bookmark field and update fields before exporting.",
            });
          }
        }
      }

      for (const seg of doc.segments || []) {
        if (seg.meta?.isCodeStyle) continue;
        const text = String(seg.text || "");
        const tableMatch = text.match(DOCX_RAW_TABLE_SEP_RE);
        if (
          tableMatch &&
          !reportedRawLeakSegPatterns.has(`${seg.id}:markdown-table`) &&
          !reportedRawLeakSegPatterns.has(`${seg.id}:markdown-table-sep`)
        ) {
          reportedRawLeakSegPatterns.add(`${seg.id}:markdown-table`);
          reportedRawLeakSegPatterns.add(`${seg.id}:markdown-table-sep`);
          ctx.reportDefect({
            ruleId: "raw-markdown-leak",
            severity: "error",
            targetId: seg.id,
            line: seg.line,
            originalQuote: tableMatch[0].trim(),
            fixSafety: "manual",
            actionType: "prompt",
            reason: "Unrendered raw Markdown table separator syntax leaked into DOCX content.",
            rewritePrompt: "Convert the raw Markdown pipe table into a native Word table.",
          });
        }

        const fenceMatch = text.match(DOCX_RAW_FENCE_RE);
        if (fenceMatch && !reportedRawLeakSegPatterns.has(`${seg.id}:code-fence`)) {
          reportedRawLeakSegPatterns.add(`${seg.id}:code-fence`);
          ctx.reportDefect({
            ruleId: "raw-markdown-leak",
            severity: "error",
            targetId: seg.id,
            line: seg.line,
            originalQuote: fenceMatch[0].trim(),
            fixSafety: "manual",
            actionType: "prompt",
            reason: "Unrendered raw Markdown code-fence syntax leaked into DOCX content.",
            rewritePrompt: "Convert raw triple-backtick code fences into a native Word code style.",
          });
        }
      }
    }
  },
});
