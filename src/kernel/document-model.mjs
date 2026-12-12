import fs from "node:fs";
import path from "node:path";
import { inspectImageBuffer, inspectPdfBuffer, readZipArchive } from "./ooxml-binary.mjs";

const EXT_TO_FORMAT = Object.freeze({
  ".md": "md",
  ".markdown": "md",
  ".mdx": "mdx",
  ".txt": "txt",
  ".text": "txt",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
  ".jsx": "jsx",
  ".tsx": "tsx",
  ".svg": "svg",
  ".docx": "docx",
  ".pptx": "pptx",
  ".pdf": "pdf",
  ".png": "png",
  ".jpg": "jpg",
  ".jpeg": "jpeg",
  ".webp": "webp",
  ".gif": "gif",
});

const FORMAT_TO_MODALITY = Object.freeze({
  md: "prose",
  mdx: "prose",
  txt: "prose",
  html: "web-ui",
  jsx: "web-ui",
  tsx: "web-ui",
  css: "web-ui",
  svg: "web-ui",
  docx: "document",
  pptx: "slide-deck",
  pdf: "slide-deck",
  png: "slide-deck",
  jpg: "slide-deck",
  jpeg: "slide-deck",
  webp: "slide-deck",
  gif: "slide-deck",
});

const ABBREVIATIONS = new Set([
  "e.g",
  "i.e",
  "vs",
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "sr",
  "jr",
  "st",
  "fig",
  "eq",
  "no",
  "vol",
  "inc",
  "ltd",
  "co",
  "corp",
  "etc",
  "approx",
  "est",
]);

export function detectFormatFromPath(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  return EXT_TO_FORMAT[ext] || null;
}

export function detectDocumentLanguage(text) {
  const sample = String(text || "");
  const cjkMatches = sample.match(/[\u4e00-\u9fff]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonWs = sample.replace(/\s+/g, "").length;
  if (nonWs === 0) return "en";
  const ratio = cjkCount / nonWs;
  if (ratio >= 0.12 || (cjkCount >= 6 && ratio >= 0.04)) {
    return "zh";
  }
  return "en";
}

export function buildLineTable(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

export function offsetToLine(lineStarts, offset) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.max(0, hi) + 1;
}

export function decodeXmlEntities(str) {
  const safeFromCodePoint = (cp) =>
    Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff)
      ? String.fromCodePoint(cp)
      : "\uFFFD";
  return String(str || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeFromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeFromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

function applyMaskToUtf16(str, mask, baseOffset = 0, preserveNewlines = false) {
  const n = str.length;
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const ch = str[i];
    out[i] = mask[baseOffset + i] ? (preserveNewlines && (ch === "\n" || ch === "\r") ? ch : " ") : ch;
  }
  return out.join("");
}

/**
 * Parse real HTML/JSX tag attributes into `[{ name, lowerName, value, hasValue }]`,
 * properly skipping quoted values and JSX `{...}` expressions so values like `alt="src=''"`
 * or `title="data-dislop-ignore"` are never mistaken for attribute names.
 */
function parseHtmlAttributes(attrStr) {
  const attrs = [];
  const src = String(attrStr || "");
  const len = src.length;
  let i = 0;
  while (i < len) {
    while (i < len && /[\s/]/.test(src[i])) i += 1;
    if (i >= len) break;
    if (src[i] === "{") {
      // Skip JSX spread attribute `{...props}`
      let depth = 1;
      i += 1;
      let q = null;
      while (i < len && depth > 0) {
        const c = src[i];
        if (q) {
          if (c === "\\") { i += 2; continue; }
          if (c === q) q = null;
        } else if (c === "'" || c === '"' || c === "`") {
          q = c;
        } else if (c === "{") {
          depth += 1;
        } else if (c === "}") {
          depth -= 1;
        }
        i += 1;
      }
      continue;
    }
    const nameStart = i;
    while (i < len && !/[\s=/>"']/.test(src[i])) i += 1;
    if (i === nameStart) {
      i += 1;
      continue;
    }
    const name = src.slice(nameStart, i);
    const lowerName = name.toLowerCase();
    while (i < len && /\s/.test(src[i])) i += 1;
    if (i < len && src[i] === "=") {
      i += 1;
      while (i < len && /\s/.test(src[i])) i += 1;
      let value = "";
      let isJsxExpr = false;
      if (i < len && (src[i] === '"' || src[i] === "'")) {
        const quote = src[i];
        i += 1;
        const vStart = i;
        while (i < len && src[i] !== quote) i += 1;
        value = src.slice(vStart, i);
        if (i < len && src[i] === quote) i += 1;
      } else if (i < len && src[i] === "{") {
        isJsxExpr = true;
        let depth = 1;
        i += 1;
        const vStart = i;
        let q = null;
        while (i < len && depth > 0) {
          const c = src[i];
          if (q) {
            if (c === "\\") { i += 2; continue; }
            if (c === q) q = null;
          } else if (c === "'" || c === '"' || c === "`") {
            q = c;
          } else if (c === "{") {
            depth += 1;
          } else if (c === "}") {
            depth -= 1;
          }
          i += 1;
        }
        value = src.slice(vStart, Math.max(vStart, i - 1));
      } else {
        const vStart = i;
        while (i < len && !/[\s>]/.test(src[i])) i += 1;
        value = src.slice(vStart, i);
        // Per HTML5, unquoted attribute values may contain `/` (e.g. `src=/real.png`, `href=https://example.com/a`);
        // strip trailing `/` only when it is the self-closing slash at the end of a multi-char value (keep `src=/`).
        if (i === len && value.length > 1 && value.endsWith("/")) {
          value = value.slice(0, -1);
        }
      }
      attrs.push({ name, lowerName, value, hasValue: true, isJsxExpr });
    } else {
      attrs.push({ name, lowerName, value: "", hasValue: false, isJsxExpr: false });
    }
  }
  return attrs;
}

// Match equal backtick runs so a literal fence inside a code span stays inside it.
const INLINE_CODE_RE = /(?<!`)(`+)(?!`)([^\r\n]+?)(?<!`)\1(?!`)/g;

/**
 * Split a prose slice into sentence spans `[{ relStart, relEnd, text }]` while protecting
 * inline code spans, Markdown links, decimals, and common English abbreviations.
 */
export function splitParagraphIntoSentences(slice) {
  const len = slice.length;
  const protectedMask = new Uint8Array(len);

  // Protect inline code `...`
  for (const m of slice.matchAll(INLINE_CODE_RE)) {
    protectedMask.fill(1, m.index, m.index + m[0].length);
  }

  // Protect Markdown links [label](url) and raw URLs
  const linkRe = /\[[^\]]*\]\([^)\n]*\)|https?:\/\/[^\s)>\]]+/g;
  for (const m of slice.matchAll(linkRe)) {
    protectedMask.fill(1, m.index, m.index + m[0].length);
  }

  const spans = [];
  let sentStart = 0;

  const pushSpan = (rawStart, rawEnd) => {
    let s = rawStart;
    let e = rawEnd;
    while (s < e && /\s/.test(slice[s])) s += 1;
    while (e > s && /\s/.test(slice[e - 1])) e -= 1;
    if (e > s) {
      spans.push({
        relStart: s,
        relEnd: e,
        text: slice.slice(s, e),
      });
    }
  };

  for (let i = 0; i < len; i += 1) {
    if (protectedMask[i]) continue;
    const ch = slice[i];

    // CJK sentence-ending punctuation
    if (ch === "\u3002" || ch === "\uff01" || ch === "\uff1f") {
      if (ch === "\uff01") {
        const leadInZh = slice.slice(sentStart, i).trim();
        if (/^(?:\u597d\u7684|\u5f53\u7136|\u5f53\u7136\u53ef\u4ee5|\u6ca1\u95ee\u9898)$/.test(leadInZh) && i + 1 < len) {
          continue;
        }
      }
      let endIdx = i + 1;
      while (endIdx < len && /[\u201d\u2019\u300d\u300f\uff09\u300b"'\]\uff09]/.test(slice[endIdx])) endIdx += 1;
      pushSpan(sentStart, endIdx);
      sentStart = endIdx;
      i = endIdx - 1;
      continue;
    }

    // ASCII sentence-ending punctuation
    if (ch === "." || ch === "!" || ch === "?") {
      if (ch === "!") {
        const leadIn = slice.slice(sentStart, i).trim();
        if (
          /^(?:Certainly|Sure|Of course|Absolutely|Great|Awesome|Great question|Happy to help|Glad to help)$/i.test(
            leadIn,
          ) &&
          i + 1 < len &&
          /\s/.test(slice[i + 1])
        ) {
          continue;
        }
      }
      if (ch === ".") {
        // Ellipsis ...
        if (slice[i + 1] === "." || (i > 0 && slice[i - 1] === ".")) continue;
        // Decimal number 3.14 or version v1.2
        if (i > 0 && /\d/.test(slice[i - 1]) && i + 1 < len && /\d/.test(slice[i + 1])) continue;
        // Check preceding word for abbreviations
        const before = slice.slice(Math.max(0, i - 12), i);
        const wordMatch = before.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/);
        if (wordMatch) {
          const word = wordMatch[1].toLowerCase();
          if (ABBREVIATIONS.has(word) || (word.length === 1 && /[A-Z]/.test(wordMatch[1]))) {
            continue;
          }
        }
      }

      let endIdx = i + 1;
      while (endIdx < len && /["')\]”’]/.test(slice[endIdx])) endIdx += 1;
      if (endIdx < len && !/\s/.test(slice[endIdx])) continue;

      pushSpan(sentStart, endIdx);
      sentStart = endIdx;
      i = endIdx - 1;
    }
  }

  if (sentStart < len) {
    pushSpan(sentStart, len);
  }
  return spans;
}

function detectRawMarkdownLeaksInRun(text, segmentId, line, locator) {
  const leaks = [];
  const rules = [
    { pattern: "bold-asterisks", re: /\*\*[^*\n]{2,120}\*\*/g },
    { pattern: "atx-heading", re: /(?:^|\n)\s*#{2,6}\s+\S[^\n]{1,120}/g },
    { pattern: "markdown-link", re: /\[[^\]\n]{1,80}\]\(https?:\/\/[^)\s]+\)/g },
    {
      pattern: "code-fence",
      re: /(?:^|\n)[ \t]*```[a-zA-Z0-9_+-]*[ \t]*(?:\r?\n|$)|```[a-zA-Z0-9_+-]*\r?\n[\s\S]*?```/g,
    },
    {
      pattern: "markdown-table-sep",
      re: /(?:^|\n)[ \t]*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?[ \t]*(?=\r?\n|$)/g,
    },
  ];
  for (const { pattern, re } of rules) {
    let m;
    while ((m = re.exec(text)) !== null) {
      leaks.push({
        pattern,
        text: m[0],
        segmentId,
        ...(line !== undefined ? { line } : {}),
        ...(locator ? { locator } : {}),
      });
    }
  }
  return leaks;
}

function applySuppressionDirectives(rawText, masked, excludeMask = null) {
  let m;
  const blockDirectiveRe =
    /<!--\s*dislop-(?:ignore|quote|disable)-start(?:\s+--[^>\r\n]*)?\s*-->[\s\S]*?<!--\s*dislop-(?:ignore|quote|disable)-end\s*-->/gi;
  while ((m = blockDirectiveRe.exec(rawText)) !== null) {
    if (excludeMask && excludeMask[m.index]) continue;
    masked.fill(1, m.index, m.index + m[0].length);
  }
  const explicitNextLineRe =
    /<!--\s*dislop-(?:ignore|disable)-next-line(?:\s+--[^>\r\n]*)?\s*-->[ \t]*\r?\n[^\r\n]*/gi;
  while ((m = explicitNextLineRe.exec(rawText)) !== null) {
    if (excludeMask && excludeMask[m.index]) continue;
    masked.fill(1, m.index, m.index + m[0].length);
  }
  const bareDirectiveRe = /<!--\s*dislop-(?:ignore|disable)(?:\s+--[^>\r\n]*)?\s*-->/gi;
  while ((m = bareDirectiveRe.exec(rawText)) !== null) {
    if (excludeMask && excludeMask[m.index]) continue;
    const lineStart = rawText.lastIndexOf("\n", m.index - 1) + 1;
    const nlAfter = rawText.indexOf("\n", m.index + m[0].length);
    const lineEnd = nlAfter === -1 ? rawText.length : nlAfter;
    const before = rawText.slice(lineStart, m.index).trim();
    const after = rawText.slice(m.index + m[0].length, lineEnd).trim();
    if (before.length > 0 || after.length > 0) {
      // Same-line unscoped waiver suppresses the current line
      masked.fill(1, lineStart, lineEnd);
    } else if (nlAfter !== -1) {
      // Standalone unscoped waiver suppresses the following line
      const nextNl = rawText.indexOf("\n", nlAfter + 1);
      const nextEnd = nextNl === -1 ? rawText.length : nextNl;
      masked.fill(1, m.index, nextEnd);
    } else {
      masked.fill(1, m.index, m.index + m[0].length);
    }
  }
}

function splitMarkdownTableRow(rowText, rowStart) {
  const cells = [];
  const maskedRow = rowText.replace(INLINE_CODE_RE, (span) => " ".repeat(span.length));
  let cellStart = 0;
  const len = rowText.length;
  for (let i = 0; i < len; i += 1) {
    const ch = maskedRow[i];
    if (ch === "\\" && i + 1 < len) {
      i += 1;
      continue;
    }
    if (ch === "|") {
      const rawCell = rowText.slice(cellStart, i);
      const lead = rawCell.match(/^\s*/)[0].length;
      const trail = rawCell.match(/\s*$/)[0].length;
      const s = rowStart + cellStart + lead;
      const e = rowStart + i - trail;
      if (e > s) cells.push({ start: s, end: e, text: rowText.slice(cellStart + lead, i - trail) });
      cellStart = i + 1;
    }
  }
  if (cellStart < len) {
    const rawCell = rowText.slice(cellStart);
    const lead = rawCell.match(/^\s*/)[0].length;
    const trail = rawCell.match(/\s*$/)[0].length;
    const s = rowStart + cellStart + lead;
    const e = rowStart + len - trail;
    if (e > s) cells.push({ start: s, end: e, text: rowText.slice(cellStart + lead, len - trail) });
  }
  return cells;
}

function parseMarkdownOrText(rawText, filePath, format) {
  const lineStarts = buildLineTable(rawText);
  const len = rawText.length;
  const masked = new Uint8Array(len);
  const codeBlocks = [];
  const links = [];
  const rawFormattingLeaks = [];

  // 1. Mask leading UTF-8 BOM and YAML frontmatter at byte 0
  const bomLen = rawText.startsWith("\uFEFF") ? 1 : 0;
  if (bomLen > 0) {
    masked[0] = 1;
  }
  if (format === "md" || format === "mdx") {
    const fmSource = bomLen > 0 ? rawText.slice(bomLen) : rawText;
    const fmMatch = fmSource.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
    if (fmMatch) {
      masked.fill(1, 0, bomLen + fmMatch[0].length);
    }
  }

  // 2. Mask fenced code blocks ``` or ~~~ and HTML/suppression comments
  if (format === "md" || format === "mdx") {
    const fenceRe = /(^[ \t]*(`{3,}|~{3,})([^\r\n]*)\r?\n)([\s\S]*?)(^[ \t]*\2[ \t]*(?:\r?\n|$))/gm;
    let m;
    while ((m = fenceRe.exec(rawText)) !== null) {
      masked.fill(1, m.index, m.index + m[0].length);
      codeBlocks.push({
        lang: m[3].trim(),
        content: m[4],
        line: offsetToLine(lineStarts, m.index),
      });
    }

    const directiveExcludeMask = new Uint8Array(masked);
    for (const m of rawText.matchAll(INLINE_CODE_RE)) {
      if (!directiveExcludeMask[m.index]) {
        directiveExcludeMask.fill(1, m.index, m.index + m[0].length);
      }
    }

    applySuppressionDirectives(rawText, masked, directiveExcludeMask);

    const commentRe = /<!--[\s\S]*?-->/g;
    while ((m = commentRe.exec(rawText)) !== null) {
      if (!directiveExcludeMask[m.index]) {
        masked.fill(1, m.index, m.index + m[0].length);
      }
    }
  }

  // 3. Mask MDX top-level import/export statements
  if (format === "mdx") {
    const mdxImportRe = /^(?:import|export)\s+[^\r\n]+(?:\r?\n|$)/gm;
    let m;
    while ((m = mdxImportRe.exec(rawText)) !== null) {
      if (!masked[m.index]) masked.fill(1, m.index, m.index + m[0].length);
    }
  }

  // 4. Scan lines into logical paragraphs
  const lines = [];
  let cursor = 0;
  while (cursor <= len) {
    const nl = rawText.indexOf("\n", cursor);
    const lineEnd = nl === -1 ? len : nl;
    const contentEnd = lineEnd > cursor && rawText[lineEnd - 1] === "\r" ? lineEnd - 1 : lineEnd;
    lines.push({
      start: cursor,
      end: contentEnd,
      rawEnd: nl === -1 ? len : nl + 1,
      lineNumber: lines.length + 1,
      text: rawText.slice(cursor, contentEnd),
    });
    if (nl === -1) break;
    cursor = nl + 1;
  }

  const rawBlocks = [];
  let currentLines = [];

  const flushCurrent = () => {
    if (currentLines.length === 0) return;
    rawBlocks.push({ kind: "prose", lines: currentLines });
    currentLines = [];
  };

  let sliceSource = rawText;
  let hasAnyMaskedChar = false;
  for (let i = 0; i < len; i += 1) {
    if (masked[i]) {
      hasAnyMaskedChar = true;
      break;
    }
  }
  if (hasAnyMaskedChar) {
    const chars = new Array(len);
    for (let i = 0; i < len; i += 1) {
      const ch = rawText[i];
      chars[i] = masked[i] ? (ch === "\n" || ch === "\r" ? ch : " ") : ch;
    }
    sliceSource = chars.join("");
  }

  for (const ln of lines) {
    let allMaskedOrWs = true;
    let hasMaskedInLine = false;
    for (let k = ln.start; k < ln.end; k += 1) {
      if (masked[k]) {
        hasMaskedInLine = true;
      } else if (!/\s/.test(rawText[k])) {
        allMaskedOrWs = false;
      }
    }
    if (ln.start < len && allMaskedOrWs) {
      flushCurrent();
      continue;
    }
    const lineText = hasMaskedInLine ? sliceSource.slice(ln.start, ln.end) : ln.text;
    const effLine = hasMaskedInLine ? { ...ln, text: lineText } : ln;
    const trimmed = effLine.text.trim();
    if (!trimmed) {
      flushCurrent();
      continue;
    }
    // Mask Markdown blockquotes (> ...) so quoted external copy never triggers author-prose warnings
    if ((format === "md" || format === "mdx") && /^\s*>/.test(effLine.text)) {
      flushCurrent();
      masked.fill(1, ln.start, ln.rawEnd);
      continue;
    }
    // Table separator rows |---|---|
    if ((format === "md" || format === "mdx") && /^\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed)) {
      flushCurrent();
      continue;
    }
    // Pipe table rows | a | b |
    if ((format === "md" || format === "mdx") && /^\s*\|.*\|\s*$/.test(effLine.text)) {
      flushCurrent();
      rawBlocks.push({ kind: "table-row", lines: [effLine] });
      continue;
    }
    // Horizontal rules
    if ((format === "md" || format === "mdx") && /^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      flushCurrent();
      continue;
    }
    // Headings & list items each form clean standalone addressable blocks
    if ((format === "md" || format === "mdx") && /^\s*#{1,6}\s+/.test(effLine.text)) {
      flushCurrent();
      rawBlocks.push({ kind: "heading", lines: [effLine] });
      continue;
    }
    if ((format === "md" || format === "mdx") && /^\s*(?:[-*+]|\d+\.|[\u2460-\u2473])\s+/.test(effLine.text)) {
      flushCurrent();
      rawBlocks.push({ kind: "list-item", lines: [effLine] });
      continue;
    }
    currentLines.push(effLine);
  }
  flushCurrent();

  const segments = [];
  const paragraphs = [];
  let pCounter = 0;

  for (const blockEntry of rawBlocks) {
    const blk = blockEntry.lines;
    const blkStart = blk[0].start;
    const blkEnd = blk[blk.length - 1].end;

    if (blockEntry.kind === "table-row") {
      const cells = splitMarkdownTableRow(blk[0].text, blkStart);
      for (const cell of cells) {
        pCounter += 1;
        const paragraphId = `P${pCounter}`;
        const sentenceSpans = splitParagraphIntoSentences(cell.text);
        if (sentenceSpans.length === 0) continue;
        const segIds = [];
        let sCounter = 0;
        for (const sp of sentenceSpans) {
          sCounter += 1;
          const absStart = cell.start + sp.relStart;
          const absEnd = cell.start + sp.relEnd;
          const id = `${paragraphId}-S${sCounter}`;
          segIds.push(id);
          segments.push({
            id,
            paragraphId,
            blockKind: "table-cell",
            line: offsetToLine(lineStarts, absStart),
            text: sp.text,
            locator: {
              kind: "text-span",
              start: absStart,
              end: absEnd,
              lineStart: blkStart,
              lineEnd: blk[0].rawEnd,
            },
          });
        }
        paragraphs.push({
          id: paragraphId,
          blockKind: "table-cell",
          line: offsetToLine(lineStarts, cell.start),
          text: cell.text,
          segmentIds: segIds,
          locator: {
            kind: "text-span",
            start: cell.start,
            end: cell.end,
            lineStart: blkStart,
            lineEnd: blk[0].rawEnd,
          },
        });
      }
      continue;
    }

    let bodyStart = blkStart;
    let listMarker;
    const firstText = blk[0].text;
    let blockKind = blockEntry.kind === "prose" ? "paragraph" : blockEntry.kind;

    if (format === "md" || format === "mdx") {
      const headingPrefix = firstText.match(/^(\s*#{1,6}\s+)/);
      const listPrefix = !headingPrefix
        ? firstText.match(/^(\s*(?:[-*+]|\d+\.|[\u2460-\u2473])\s+(?:\[[ xX]\]\s+)?)/)
        : null;
      const prefix = headingPrefix?.[1] || listPrefix?.[1] || "";
      listMarker = listPrefix?.[1].trim();
      bodyStart += prefix.length;
    }

    const slice = sliceSource.slice(bodyStart, blkEnd);
    if (!slice.trim()) continue;

    pCounter += 1;
    const paragraphId = `P${pCounter}`;
    const sentenceSpans = splitParagraphIntoSentences(slice);
    if (sentenceSpans.length === 0) continue;

    const segIds = [];
    let sCounter = 0;
    for (const sp of sentenceSpans) {
      sCounter += 1;
      const absStart = bodyStart + sp.relStart;
      const absEnd = bodyStart + sp.relEnd;
      const segLine = offsetToLine(lineStarts, absStart);
      const id = `${paragraphId}-S${sCounter}`;
      segIds.push(id);
      segments.push({
        id,
        paragraphId,
        blockKind,
        line: segLine,
        text: sp.text,
        ...(listMarker ? { meta: { listMarker } } : {}),
        locator: {
          kind: "text-span",
          start: absStart,
          end: absEnd,
          lineStart: blkStart,
          lineEnd: blk[blk.length - 1].rawEnd,
        },
      });
    }

    paragraphs.push({
      id: paragraphId,
      blockKind,
      line: offsetToLine(lineStarts, bodyStart),
      text: slice,
      segmentIds: segIds,
      locator: {
        kind: "text-span",
        start: bodyStart,
        end: blkEnd,
        lineStart: blkStart,
        lineEnd: blk[blk.length - 1].rawEnd,
      },
    });
  }

  // 5. Extract Markdown links outside masked regions & inline code
  if (format === "md" || format === "mdx") {
    const inlineCodeMask = new Uint8Array(masked);
    for (const im of rawText.matchAll(INLINE_CODE_RE)) {
      inlineCodeMask.fill(1, im.index, im.index + im[0].length);
    }

    const mdLinkRe = /!?\[([^\]\n]*)\]\((<[^>\n]*>|[^)\n]*)\)/g;
    let lm;
    while ((lm = mdLinkRe.exec(rawText)) !== null) {
      if (inlineCodeMask[lm.index]) continue;
      let rawUrl = lm[2].trim().replace(/\s+["'][^"']*["']$/, "");
      const angleMatch = rawUrl.match(/^<([\s\S]*)>$/);
      if (angleMatch) rawUrl = angleMatch[1].trim();
      const line = offsetToLine(lineStarts, lm.index);
      const seg = segments.find(
        (s) => s.locator.start <= lm.index && s.locator.end >= lm.index + lm[0].length,
      );
      links.push({
        url: rawUrl,
        label: lm[1],
        raw: lm[0],
        ...(seg ? { segmentId: seg.id } : {}),
        line,
        locator: { kind: "text-span", start: lm.index, end: lm.index + lm[0].length },
      });
    }
  }

  const proseCorpus = segments.map((s) => s.text).join("\n") || rawText;
  return {
    filePath,
    format,
    modality: FORMAT_TO_MODALITY[format] || "prose",
    language: detectDocumentLanguage(proseCorpus),
    rawSource: rawText,
    segments,
    paragraphs,
    links,
    artifacts: {
      links,
      codeBlocks,
      rawFormattingLeaks,
    },
  };
}

function parseLengthPx(rawVal) {
  if (!rawVal) return null;
  const m = String(rawVal).trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i);
  return m ? Number(m[1]) : null;
}

function parseButtonAttributes(attrs) {
  const list = [];
  let i = 0;
  const len = attrs.length;
  while (i < len) {
    while (i < len && /\s/.test(attrs[i])) i += 1;
    if (i >= len || attrs[i] === "/") break;
    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(attrs[i])) i += 1;
    const name = attrs.slice(nameStart, i);
    if (!name) {
      i += 1;
      continue;
    }
    while (i < len && /\s/.test(attrs[i])) i += 1;
    let rawValue = null;
    if (i < len && attrs[i] === "=") {
      i += 1;
      while (i < len && /\s/.test(attrs[i])) i += 1;
      if (i < len && (attrs[i] === '"' || attrs[i] === "'")) {
        const q = attrs[i];
        const vStart = i;
        i += 1;
        while (i < len && attrs[i] !== q) {
          if (attrs[i] === "\\" && i + 1 < len) i += 2;
          else i += 1;
        }
        if (i < len) i += 1;
        rawValue = attrs.slice(vStart, i);
      } else if (i < len && attrs[i] === "{") {
        const vStart = i;
        let depth = 0;
        let innerQ = null;
        while (i < len) {
          const ch = attrs[i];
          if (innerQ) {
            if (ch === "\\" && i + 1 < len) {
              i += 2;
              continue;
            }
            if (ch === innerQ) innerQ = null;
          } else {
            if (ch === '"' || ch === "'" || ch === "`") innerQ = ch;
            else if (ch === "{") depth += 1;
            else if (ch === "}") {
              depth -= 1;
              if (depth === 0) {
                i += 1;
                break;
              }
            }
          }
          i += 1;
        }
        rawValue = attrs.slice(vStart, i);
      } else {
        const vStart = i;
        while (i < len && !/[\s>]/.test(attrs[i])) i += 1;
        rawValue = attrs.slice(vStart, i);
      }
    }
    list.push({ name, lowerName: name.toLowerCase(), rawValue });
  }
  return list;
}

function unquoteAttrValue(rawValue) {
  if (!rawValue) return "";
  if (
    (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
    (rawValue.startsWith("'") && rawValue.endsWith("'"))
  ) {
    return rawValue.slice(1, -1);
  }
  return rawValue;
}

function extractButtonElements(rawSource) {
  const buttons = [];
  const openRe = /<button(?=[\s>/])/gi;
  const closeRe = /<\/button>/gi;
  let noMoreClose = false;
  let openMatch;
  while ((openMatch = openRe.exec(rawSource)) !== null) {
    const start = openMatch.index;
    let i = start + 7;
    let quote = null;
    let braceDepth = 0;
    let tagEnd = -1;
    while (i < rawSource.length) {
      const ch = rawSource[i];
      if (quote) {
        if (ch === "\\" && i + 1 < rawSource.length) {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'" || ch === "`") quote = ch;
        else if (ch === "{") braceDepth += 1;
        else if (ch === "}" && braceDepth > 0) braceDepth -= 1;
        else if (ch === ">" && braceDepth === 0) {
          tagEnd = i;
          break;
        }
      }
      i += 1;
    }
    if (tagEnd === -1) break;
    const attrs = rawSource.slice(start + 7, tagEnd);
    if (attrs.trimEnd().endsWith("/")) {
      openRe.lastIndex = tagEnd + 1;
      continue;
    }
    if (noMoreClose) {
      openRe.lastIndex = tagEnd + 1;
      continue;
    }
    closeRe.lastIndex = tagEnd + 1;
    const closeMatch = closeRe.exec(rawSource);
    if (!closeMatch) {
      noMoreClose = true;
      openRe.lastIndex = tagEnd + 1;
      continue;
    }
    const closeIdx = closeMatch.index;
    buttons.push({
      attrs,
      innerHtml: rawSource.slice(tagEnd + 1, closeIdx),
      fullText: rawSource.slice(start, closeIdx + 9),
      offset: start,
    });
    openRe.lastIndex = closeIdx + 9;
  }
  return buttons;
}

function stripCssComments(cssText) {
  let out = "";
  let i = 0;
  const len = cssText.length;
  while (i < len) {
    if (cssText[i] === "/" && cssText[i + 1] === "*") {
      const end = cssText.indexOf("*/", i + 2);
      const stop = end === -1 ? len : end + 2;
      for (let j = i; j < stop; j += 1) {
        out += cssText[j] === "\n" ? "\n" : " ";
      }
      i = stop;
      continue;
    }
    out += cssText[i];
    i += 1;
  }
  return out;
}

function buildTagBodyRanges(rawSource, tagNames) {
  const ranges = [];
  const openRe = new RegExp(`<(${tagNames.join("|")})(?=[\\s>])[^>]*>`, "gi");
  let m;
  while ((m = openRe.exec(rawSource)) !== null) {
    const tag = m[1].toLowerCase();
    const bodyStart = m.index + m[0].length;
    const closeRe = new RegExp(`</${tag}\\s*>`, "gi");
    closeRe.lastIndex = bodyStart;
    const closeMatch = closeRe.exec(rawSource);
    const bodyEnd = closeMatch ? closeMatch.index : bodyStart;
    if (bodyEnd > bodyStart) {
      ranges.push([bodyStart, bodyEnd]);
    }
  }
  return ranges;
}

function isOffsetInRanges(offset, ranges) {
  for (let i = 0; i < ranges.length; i += 1) {
    if (offset >= ranges[i][0] && offset < ranges[i][1]) return true;
  }
  return false;
}

function extractCssRuleContext(source, offset) {
  const braceOpen = source.lastIndexOf("{", offset);
  const braceCloseBefore = source.lastIndexOf("}", offset);
  if (braceOpen !== -1 && braceOpen > braceCloseBefore) {
    const braceClose = source.indexOf("}", offset);
    const end = braceClose === -1 ? Math.min(source.length, offset + 400) : braceClose + 1;
    const selStart = Math.max(0, braceCloseBefore + 1);
    return {
      selector: source.slice(selStart, braceOpen),
      block: source.slice(braceOpen, end),
    };
  }
  const start = Math.max(0, offset - 200);
  const end = Math.min(source.length, offset + 200);
  return { selector: "", block: source.slice(start, end) };
}

function extractEnclosingOpeningTag(source, offset) {
  const lt = source.lastIndexOf("<", offset);
  const gtBefore = source.lastIndexOf(">", offset);
  if (lt === -1 || lt < gtBefore) return null;
  const gt = source.indexOf(">", offset);
  if (gt === -1) return null;
  const tagText = source.slice(lt, gt + 1);
  const nameMatch = tagText.match(/^<([a-zA-Z][a-zA-Z0-9:-]*)/);
  return {
    tagName: nameMatch ? nameMatch[1].toLowerCase() : "",
    tagText,
  };
}

const KICKER_META_TEXT_RE =
  /^(?:\d{4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|q[1-4]\s+\d{4}|\d{4}\s+q[1-4]|updated\b|published\b|\d+\s+min\s+read)$/i;

const KICKER_DOC_NUMBERING_RE =
  /^(?:(?:section|part|chapter|step|appendix|fig(?:ure)?|table|module|unit|phase|stage|act)\s+[a-z0-9IVXivx.-]+|\d+(?:\.\d+)*\.?|#\d+|v\d+(?:\.\d+)+)$/i;

function collectUiSignals(rawSource, format, scriptText = "", lineStarts = null) {
  const ls = lineStarts || buildLineTable(rawSource);
  const purplePinkGradients = [];
  const glowBlobs = [];
  const pillBadges = [];
  const disabledButtonsWithoutTitle = [];
  const disabledButtons = [];
  const fakeFormSubmits = [];
  const placeholderMedia = [];
  const gradientHeadlines = [];
  const eyebrowKickers = [];
  let missingSvgViewBox = false;
  let missingSvgViewBoxLine = null;

  const twGradRe =
    /(?:from-(?:purple|indigo|violet)-\d{2,3}[^\n"']{0,60}(?:via|to)-(?:pink|fuchsia|cyan)-\d{2,3}|from-fuchsia-\d{2,3}[^\n"']{0,60}(?:via|to)-(?:indigo|purple|cyan)-\d{2,3})/gi;
  let m;
  while ((m = twGradRe.exec(rawSource)) !== null) {
    purplePinkGradients.push({ text: m[0], offset: m.index, line: offsetToLine(ls, m.index) });
  }

  const cssGradRe = /(?:linear|radial)-gradient\([^)]*\)/gi;
  const purpleHueRe = /#(?:8b5cf6|a855f7|6366f1|7c3aed|4f46e5|9333ea)\b|\b(?:purple|indigo|violet)\b/i;
  const contrastNeonRe = /#(?:ec4899|d946ef|f43f5e|06b6d4|22d3ee)\b|\b(?:pink|magenta|fuchsia|cyan)\b/i;
  while ((m = cssGradRe.exec(rawSource)) !== null) {
    if (purpleHueRe.test(m[0]) && contrastNeonRe.test(m[0])) {
      purplePinkGradients.push({ text: m[0], offset: m.index, line: offsetToLine(ls, m.index) });
    }
  }

  // SVG purple-pink gradients
  const svgGradRe = /<(?:linearGradient|radialGradient)\b[\s\S]*?<\/(?:linearGradient|radialGradient)>/gi;
  while ((m = svgGradRe.exec(rawSource)) !== null) {
    const block = m[0];
    const hasPurpleStop = /#(?:8b5cf6|a855f7|6366f1|7c3aed)\b/i.test(block);
    const hasPinkOrCyanStop = /#(?:ec4899|d946ef|f43f5e|06b6d4)\b/i.test(block);
    if (hasPurpleStop && hasPinkOrCyanStop) {
      purplePinkGradients.push({ text: block.slice(0, 120), offset: m.index, line: offsetToLine(ls, m.index) });
    }
  }

  const blobRe = /\bblur-3xl\b[^\n"']{0,80}\b(?:opacity-(?:20|30|40)|animate-pulse|rounded-full)\b/gi;
  while ((m = blobRe.exec(rawSource)) !== null) {
    glowBlobs.push({ text: m[0], offset: m.index, line: offsetToLine(ls, m.index) });
  }

  const cssBlurRe = /filter\s*:\s*blur\(\s*(?:[4-9]\d|\d{3,})px\s*\)/gi;
  const cssOrbCooccurRe =
    /\bposition\s*:\s*(?:absolute|fixed)\b|\bpointer-events\s*:\s*none\b|\bborder-radius\s*:\s*(?:50%(?!\d)|(?:9999|999)px\b)|\bopacity\s*:\s*0?\.[1-5]\b|\b(?:rounded-full|absolute|fixed|pointer-events-none)\b/i;
  while ((m = cssBlurRe.exec(rawSource)) !== null) {
    const ctx = extractCssRuleContext(rawSource, m.index);
    if (cssOrbCooccurRe.test(ctx.block)) {
      glowBlobs.push({ text: m[0], offset: m.index, line: offsetToLine(ls, m.index) });
    }
  }

  const filterRefs = new Set(Array.from(
    rawSource.matchAll(/\bfilter\s*(?:=\s*["']|:)\s*url\(\s*["']?#([^)'"]+)["']?\s*\)/gi),
    (match) => match[1].trim(),
  ));
  const svgBlurRe = /<feGaussianBlur\b[^>]*\bstdDeviation\s*=\s*["']?(?:1[2-9]|[2-9]\d|\d{3,})\b[^>]*>/i;
  for (const filter of rawSource.matchAll(/<filter\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>[\s\S]*?<\/filter>/gi)) {
    const blur = svgBlurRe.exec(filter[0]);
    if (!blur) continue;
    const offset = filter.index + blur.index;
    glowBlobs.push({
      text: blur[0], offset, line: offsetToLine(ls, offset), referenced: filterRefs.has(filter[1]),
    });
  }

  const tableCellRanges = format === "css" || format === "svg" ? [] : buildTagBodyRanges(rawSource, ["td", "th"]);
  const controlRanges = buildTagBodyRanges(rawSource, ["button", "label", "a", "select", "summary"]);
  const styleRanges = format === "css" || format === "svg" ? [] : buildTagBodyRanges(rawSource, ["style"]);
  // Record literal radii on simple local classes and inline styles. No computed CSS.
  const radiusByClass = new Map();
  const radiusOf = (css) => css?.match(/(?:^|;)\s*border-radius\s*:\s*([^;]+)/i)?.[1].trim();
  for (const [start, end] of styleRanges) {
    const css = rawSource.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const rule of css.matchAll(/(?:^|(?<=}))\s*\.([\w-]+)\s*\{([^{}]*)\}/g)) {
      const radius = radiusOf(rule[2]);
      if (radius) radiusByClass.set(rule[1], radius);
    }
  }
  const pillRe = /<(?:span|div)\b([^>]*)>([^<]{1,40})<\/(?:span|div)>/gi;
  while ((m = pillRe.exec(rawSource)) !== null) {
    if (isOffsetInRanges(m.index, tableCellRanges)) {
      continue;
    }
    if (/\brole\s*=\s*["']status["']|\bdata-status\b/i.test(m[1])) {
      continue;
    }
    const classMatch = m[1].match(/\bclass(?:Name)?=["']([^"']*)["']/i);
    const cls = classMatch ? classMatch[1] : "";
    const inline = m[1].match(/\sstyle\s*=\s*["']([^"']*)["']/i)?.[1];
    const radius = radiusOf(inline) ?? cls.split(/\s+/).map((name) => radiusByClass.get(name)).find(Boolean);
    if (!radius && !/\brounded-full\b/.test(cls)) continue;
    const inner = m[2].trim();
    const isSquareAvatar =
      /\bw-(\d+(?:\.\d+)?)\b[^\n"']*\bh-\1\b/.test(cls) ||
      /\bh-(\d+(?:\.\d+)?)\b[^\n"']*\bw-\1\b/.test(cls) ||
      /\bsize-\d+\b/.test(cls);
    if (!inner || isSquareAvatar || /^[A-Z]{1,2}$/.test(inner)) {
      continue;
    }
    pillBadges.push({
      text: m[0], offset: m.index, line: offsetToLine(ls, m.index),
      inControl: isOffsetInRanges(m.index, controlRanges), borderRadius: radius,
    });
  }

  for (const btn of extractButtonElements(rawSource)) {
    const attrList = parseButtonAttributes(btn.attrs);
    const hasTitle = attrList.some(
      (a) => a.lowerName === "title" || a.lowerName === "aria-label" || a.lowerName === "aria-describedby",
    );
    const disabledAttr = attrList.find((a) => a.lowerName === "disabled");
    const ariaDisabledAttr = attrList.find((a) => a.lowerName === "aria-disabled");
    const isAriaDisabled = Boolean(
      ariaDisabledAttr && unquoteAttrValue(ariaDisabledAttr.rawValue).toLowerCase() === "true",
    );
    const hasAriaDisabledWithTitle = isAriaDisabled && hasTitle;
    const isHidden = attrList.some(
      (a) =>
        a.lowerName === "hidden" ||
        (a.lowerName === "type" && unquoteAttrValue(a.rawValue).toLowerCase() === "hidden"),
    );
    const allowDisabled = attrList.some((a) => a.lowerName === "data-allow-disabled");
    const btnLine = offsetToLine(ls, btn.offset);

    if (!disabledAttr) {
      if (hasAriaDisabledWithTitle) {
        disabledButtons.push({
          text: btn.fullText,
          offset: btn.offset,
          line: btnLine,
          isHidden,
          allowDisabled,
          hasAriaDisabledWithTitle: true,
        });
      }
      continue;
    }

    if (disabledAttr.rawValue && disabledAttr.rawValue.startsWith("{") && disabledAttr.rawValue.endsWith("}")) {
      if (disabledAttr.rawValue.slice(1, -1).trim() !== "true") continue;
    }

    if (hasTitle && !isAriaDisabled) {
      continue;
    }

    if (isHidden || allowDisabled || hasAriaDisabledWithTitle) {
      disabledButtons.push({
        text: btn.fullText,
        offset: btn.offset,
        line: btnLine,
        isHidden,
        allowDisabled,
        hasAriaDisabledWithTitle,
      });
      continue;
    }

    if (
      format === "html" &&
      attrList.some((a) => a.lowerName === "onclick" || a.lowerName === "@click" || a.lowerName === "v-on:click")
    ) {
      continue;
    }
    const innerText = btn.innerHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const isLoadingLabel =
      /(?:\.\.\.|\u2026|\b(?:loading|pending|preparing|initializing|saving|submitting|connecting|please wait)\b|\u51c6\u5907\u4e2d|\u52a0\u8f7d\u4e2d|\u5904\u7406\u4e2d|\u751f\u6210\u4e2d|\u8bf7\u7a0d\u5019)/i.test(
        innerText,
      );
    if (isLoadingLabel) continue;
    const idAttr = attrList.find((a) => a.lowerName === "id");
    const btnId = idAttr ? unquoteAttrValue(idAttr.rawValue) : "";
    if (btnId && scriptText) {
      const escId = btnId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escId}\\b`).test(scriptText)) continue;
    }
    if (
      scriptText &&
      attrList.some((a) => {
        if (!a.lowerName.startsWith("data-")) return false;
        const escData = a.lowerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(?<![A-Za-z0-9_-])${escData}(?![A-Za-z0-9_-])`).test(scriptText);
      })
    ) {
      continue;
    }
    const entry = {
      text: btn.fullText,
      offset: btn.offset,
      line: btnLine,
      isHidden: false,
      allowDisabled: false,
      hasAriaDisabledWithTitle: false,
    };
    disabledButtons.push(entry);
    disabledButtonsWithoutTitle.push(entry);
  }

  if (format === "svg" && /<svg\b/i.test(rawSource)) {
    const svgOpen = rawSource.match(/<svg\b[^>]*>/i);
    if (svgOpen && !/\bviewBox\s*=/i.test(svgOpen[0])) {
      const wMatch = svgOpen[0].match(/\bwidth\s*=\s*["']([^"']+)["']/i);
      const hMatch = svgOpen[0].match(/\bheight\s*=\s*["']([^"']+)["']/i);
      const wPx = parseLengthPx(wMatch?.[1]);
      const hPx = parseLengthPx(hMatch?.[1]);
      const isSmallIcon = wPx !== null && hPx !== null && wPx <= 48 && hPx <= 48;
      if (!isSmallIcon) {
        missingSvgViewBox = true;
        missingSvgViewBoxLine = offsetToLine(ls, svgOpen.index ?? 0);
      }
    }
  }

  const backdropBlurRe =
    /\bbackdrop-blur(?:-(?:sm|md|lg|xl|2xl|3xl))?\b|backdrop-filter\s*:\s*blur\(/gi;
  let backdropBlurCount = 0;
  let backdropBlurLine = null;
  while ((m = backdropBlurRe.exec(rawSource)) !== null) {
    const inCssCtx = format === "css" || isOffsetInRanges(m.index, styleRanges);
    if (inCssCtx) {
      const ctx = extractCssRuleContext(rawSource, m.index);
      if (
        /\bposition\s*:\s*(?:sticky|fixed)\b/i.test(ctx.block) ||
        /\bdialog\b|\.(?:modal|drawer|popover|dropdown|sticky)\b/i.test(ctx.selector)
      ) {
        continue;
      }
    } else {
      const openTag = extractEnclosingOpeningTag(rawSource, m.index);
      if (openTag) {
        if (
          openTag.tagName === "dialog" ||
          /\brole\s*=\s*["'](?:dialog|menu|tooltip)["']/i.test(openTag.tagText) ||
          /\b(?:sticky|fixed)\b/i.test(openTag.tagText)
        ) {
          continue;
        }
      }
    }
    if (backdropBlurLine === null) backdropBlurLine = offsetToLine(ls, m.index);
    backdropBlurCount += 1;
  }

  // Fake form submit detection (HTML/JSX/TSX)
  if (format === "html" || format === "jsx" || format === "tsx") {
    const isJsx = format === "jsx" || format === "tsx";
    const tags = scanMarkupTags(rawSource, { jsx: isJsx });
    const combinedSrc = `${rawSource}\n${scriptText}`;
    const hasRealNetworkOrAction =
      /\b(?:fetch|axios|XMLHttpRequest|sendBeacon|useActionState|useFormState|trpc|graphql|apollo|supabase|firebase)\b|["']use server["']/i.test(
        combinedSrc,
      );
    const hasPreventDefault = /\bpreventDefault\s*\(/.test(combinedSrc);
    const hasStaticSuccessCopy =
      /(?:thank\s+you|thanks\s+for\s+(?:subscribing|signing\s+up|reaching\s+out|contacting)|subscribed!|message\s+sent|you(?:'|&#39;|&apos;)?re\s+on\s+the\s+(?:list|waitlist)|we(?:'|&#39;|&apos;)?ll\s+be\s+in\s+touch|successfully\s+submitted|\u611f\u8c22\u8ba2\u9605|\u63d0\u4ea4\u6210\u529f|\u6d88\u606f\u5df2\u53d1\u9001)/i.test(
        combinedSrc,
      );
    if (!hasRealNetworkOrAction && hasPreventDefault && hasStaticSuccessCopy) {
      for (const t of tags) {
        if (t.isClose || t.tag !== "form") continue;
        const parsedAttrs = parseHtmlAttributes(t.attrs);
        const actionAttr = parsedAttrs.find((a) => a.lowerName === "action");
        const actionVal = actionAttr ? actionAttr.value.trim() : "";
        if (actionVal && actionVal !== "#") continue;
        const hasSubmitBinding =
          parsedAttrs.some((a) => a.lowerName === "onsubmit") ||
          /addEventListener\s*\(\s*["']submit["']/i.test(combinedSrc);
        if (hasSubmitBinding) {
          fakeFormSubmits.push({
            text: rawSource.slice(t.start, t.end).slice(0, 120),
            offset: t.start,
            line: offsetToLine(ls, t.start),
            reason: "Form calls preventDefault() with static confirmation copy and no network/action submission.",
          });
        }
      }
    }

    // Placeholder media src detection
    const unsplashCounts = new Map();
    for (const t of tags) {
      if (t.isClose || t.tag !== "img") continue;
      const parsedAttrs = parseHtmlAttributes(t.attrs);
      const srcAttr = parsedAttrs.find((a) => a.lowerName === "src" && a.hasValue && !a.isJsxExpr);
      if (!srcAttr) continue;
      const srcVal = srcAttr.value.trim();
      const rawTag = rawSource.slice(t.start, t.end);
      const line = offsetToLine(ls, t.start);
      if (srcVal === "") {
        placeholderMedia.push({ text: rawTag.slice(0, 120), src: "", offset: t.start, line, reason: "empty-src" });
        continue;
      }
      if (
        /(?:^\/api\/placeholder\/|(?:^https?:\/\/)?(?:via\.placeholder\.com|placehold\.co|placehold\.it|placeholder\.com|dummyimage\.com|picsum\.photos)\b)/i.test(
          srcVal,
        )
      ) {
        placeholderMedia.push({
          text: rawTag.slice(0, 120),
          src: srcVal,
          offset: t.start,
          line,
          reason: "placeholder-service",
        });
        continue;
      }
      if (/^data:image\/svg\+xml/i.test(srcVal)) {
        let decodedSvg = srcVal;
        const commaIdx = srcVal.indexOf(",");
        const headerPart = commaIdx !== -1 ? srcVal.slice(0, commaIdx) : "";
        const payloadPart = commaIdx !== -1 ? srcVal.slice(commaIdx + 1) : "";
        if (/;base64/i.test(headerPart)) {
          try {
            decodedSvg = Buffer.from(payloadPart.replace(/\s+/g, ""), "base64").toString("utf8");
          } catch {
            decodedSvg = payloadPart;
          }
        } else {
          try {
            decodedSvg = decodeURIComponent(payloadPart || srcVal);
          } catch {
            decodedSvg = payloadPart || srcVal;
          }
        }
        const hasRealArt = /<(?:path|circle|polygon|polyline|ellipse|line|image|rect|text|use)\b/i.test(decodedSvg);
        const isBlankPlaceholder =
          decodedSvg.length < 400 && (!hasRealArt || /\bplaceholder\b/i.test(decodedSvg));
        if (isBlankPlaceholder) {
          placeholderMedia.push({
            text: rawTag.slice(0, 120),
            src: srcVal.slice(0, 80),
            offset: t.start,
            line,
            reason: "blank-svg-data-uri",
          });
          continue;
        }
      }
      if (/unsplash\.com\/photo-[a-zA-Z0-9_-]+/i.test(srcVal)) {
        const normUrl = srcVal.split("?")[0];
        const prev = unsplashCounts.get(normUrl);
        if (prev) {
          prev.count += 1;
        } else {
          unsplashCounts.set(normUrl, { count: 1, text: rawTag.slice(0, 120), src: srcVal, offset: t.start, line });
        }
      }
    }
    for (const info of unsplashCounts.values()) {
      if (info.count >= 3) {
        placeholderMedia.push({
          text: info.text,
          src: info.src,
          count: info.count,
          offset: info.offset,
          line: info.line,
          reason: "duplicate-stock-photo",
        });
      }
    }

    // Gradient text headlines (<h1> / <h2> with bg-clip-text + gradient)
    const gradHeadRe = /<(h[12])\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    while ((m = gradHeadRe.exec(rawSource)) !== null) {
      const full = m[0];
      const hasTwClipGrad =
        /\bbg-clip-text\b/i.test(full) &&
        (/\btext-transparent\b/i.test(full) || /\bbg-gradient-to-[a-z]+\b/i.test(full)) &&
        (/\bbg-gradient-to-[a-z]+\b/i.test(full) || /\bfrom-[a-z]+-\d{2,3}\b/i.test(full));
      const hasCssClipGrad =
        /(?:-webkit-)?background-clip\s*:\s*text/i.test(full) && /(?:linear|radial)-gradient\(/i.test(full);
      if (hasTwClipGrad || hasCssClipGrad) {
        gradientHeadlines.push({
          text: full.slice(0, 120),
          offset: m.index,
          line: offsetToLine(ls, m.index),
        });
      }
    }

    // Eyebrow kickers directly preceding <h1>/<h2>/<h3> (exempting hidden containers, <time>/<figcaption>/<th>/<label>, non-Latin text, and metadata)
    const hiddenMask = new Uint8Array(rawSource.length);
    maskElementsByAttr(rawSource, hiddenMask, /^hidden$/i, {
      jsx: isJsx,
      valuePredicate: (v, hasValue) => !hasValue || /^(?:hidden|true|)$/i.test(v.trim()),
    });
    const exemptKickerRanges = buildTagBodyRanges(rawSource, ["td", "th", "figcaption", "label", "time"]);
    const eyebrowRe = /<(span|p|div)\b([^>]*)>([^<]{1,60})<\/\1>\s*(?=<h[1-3]\b)/gi;
    while ((m = eyebrowRe.exec(rawSource)) !== null) {
      if (hiddenMask[m.index] || isOffsetInRanges(m.index, exemptKickerRanges)) continue;
      const attrs = m[2] || "";
      const innerText = decodeXmlEntities(m[3]).trim();
      if (!innerText) continue;
      if (!/[A-Z]{2,}/.test(innerText) && !(/\buppercase\b/i.test(attrs) && /[a-zA-Z]{2,}/.test(innerText))) {
        continue;
      }
      if (KICKER_META_TEXT_RE.test(innerText) || KICKER_DOC_NUMBERING_RE.test(innerText)) continue;
      const isTwEyebrow =
        /\buppercase\b/i.test(attrs) &&
        (/\btracking-(?:wider|widest|\[[^\]]+\])\b/i.test(attrs) || /\btext-(?:xs|\[1[012]px\])\b/i.test(attrs));
      const isNamedEyebrow = /\bclass(?:Name)?\s*=\s*["'][^"']*\b(?:eyebrow|kicker|section-label|overline)\b[^"']*["']/i.test(
        attrs,
      );
      const isCssEyebrow =
        /text-transform\s*:\s*uppercase/i.test(attrs) && /letter-spacing\s*:/i.test(attrs);
      if (isTwEyebrow || isNamedEyebrow || isCssEyebrow) {
        eyebrowKickers.push({
          text: innerText,
          offset: m.index,
          line: offsetToLine(ls, m.index),
        });
      }
    }
  }

  return {
    purplePinkGradients,
    glowBlobs,
    pillBadges,
    disabledButtonsWithoutTitle,
    disabledButtons,
    fakeFormSubmits,
    placeholderMedia,
    gradientHeadlines,
    eyebrowKickers,
    missingSvgViewBox,
    ...(missingSvgViewBoxLine !== null ? { missingSvgViewBoxLine } : {}),
    backdropBlurCount,
    ...(backdropBlurLine !== null ? { backdropBlurLine } : {}),
  };
}

const HTML_VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const PROSE_ELEMENT_TAGS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "figcaption",
  "td",
  "th",
  "dt",
  "dd",
  "summary",
  "blockquote",
  "button",
  "label",
  "text",
  "section",
  "div",
  "span",
  "a",
]);

/**
 * Quote-, brace-, and template-literal-aware HTML/JSX opening/closing tag scanner.
 * Prevents JSX arrow functions (`=>`), generics, or template literals from breaking tag boundaries.
 */
export function scanMarkupTags(rawText, { jsx = false } = {}) {
  const tags = [];
  const len = rawText.length;
  let i = 0;

  while (i < len) {
    const ch = rawText[i];
    // Skip JS template literals and line/block comments outside tags in JSX/TSX
    if (jsx) {
      if (ch === "`") {
        i += 1;
        while (i < len) {
          if (rawText[i] === "\\") {
            i += 2;
            continue;
          }
          if (rawText[i] === "`") {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
    }
    if (ch !== "<") {
      i += 1;
      continue;
    }
    // Skip HTML comments <!-- ... -->
    if (rawText.startsWith("<!--", i)) {
      const endC = rawText.indexOf("-->", i + 4);
      i = endC === -1 ? len : endC + 3;
      continue;
    }
    const next = rawText[i + 1];
    const isClose = next === "/";
    const nameStart = isClose ? i + 2 : i + 1;
    if (nameStart >= len || !/[a-zA-Z]/.test(rawText[nameStart])) {
      i += 1;
      continue;
    }
    let nameEnd = nameStart + 1;
    while (nameEnd < len && /[a-zA-Z0-9:-]/.test(rawText[nameEnd])) {
      nameEnd += 1;
    }
    const afterName = rawText[nameEnd];
    if (afterName !== undefined && !/[\s/>]/.test(afterName)) {
      i += 1;
      continue;
    }
    const tag = rawText.slice(nameStart, nameEnd).toLowerCase();
    // Scan attributes respecting quotes and balanced JSX `{...}` expressions
    let j = nameEnd;
    let quote = null;
    let braceDepth = 0;
    let foundClose = false;
    while (j < len) {
      const cj = rawText[j];
      if (quote) {
        if (cj === "\\" && quote !== "'" && quote !== '"') {
          j += 2;
          continue;
        }
        if (cj === "\\" && jsx) {
          j += 2;
          continue;
        }
        if (cj === quote) quote = null;
        j += 1;
        continue;
      }
      if (braceDepth > 0) {
        if (cj === "'" || cj === '"' || cj === "`") {
          quote = cj;
        } else if (cj === "{") {
          braceDepth += 1;
        } else if (cj === "}") {
          braceDepth -= 1;
        }
        j += 1;
        continue;
      }
      if (cj === "'" || cj === '"') {
        quote = cj;
        j += 1;
        continue;
      }
      if (jsx && cj === "{") {
        braceDepth = 1;
        j += 1;
        continue;
      }
      if (cj === ">") {
        foundClose = true;
        break;
      }
      j += 1;
    }
    if (!foundClose) {
      i += 1;
      continue;
    }
    const attrs = rawText.slice(nameEnd, j);
    const selfClose = !isClose && (/\/\s*$/.test(attrs) || HTML_VOID_TAGS.has(tag));
    tags.push({
      isClose,
      tag,
      attrs,
      selfClose,
      start: i,
      end: j + 1,
    });
    i = j + 1;
  }

  return tags;
}

function maskElementsByAttr(rawText, masked, attrNameRe, { jsx = false, valuePredicate = null } = {}) {
  const tags = scanMarkupTags(rawText, { jsx });
  const ignoreStack = [];
  const matchesAttr = (rawAttrs) => {
    const parsed = parseHtmlAttributes(rawAttrs);
    return parsed.some((a) => {
      if (!attrNameRe.test(a.lowerName)) return false;
      return valuePredicate ? valuePredicate(a.value, a.hasValue) : true;
    });
  };
  for (const t of tags) {
    if (!t.isClose) {
      if (t.selfClose) {
        if (matchesAttr(t.attrs)) masked.fill(1, t.start, t.end);
      } else {
        ignoreStack.push({ tag: t.tag, start: t.start, ignored: matchesAttr(t.attrs) });
      }
    } else {
      for (let i = ignoreStack.length - 1; i >= 0; i -= 1) {
        if (ignoreStack[i].tag === t.tag) {
          const popped = ignoreStack.splice(i, ignoreStack.length - i)[0];
          if (popped.ignored) {
            masked.fill(1, popped.start, t.end);
          }
          break;
        }
      }
    }
  }
}

const HTML_BLOCK_CHILD_TAGS = new Set([
  "div",
  "section",
  "article",
  "main",
  "header",
  "footer",
  "nav",
  "aside",
  "ul",
  "ol",
  "dl",
  "table",
  "thead",
  "tbody",
  "tr",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "blockquote",
  "pre",
  "figure",
  "figcaption",
  "form",
  "svg",
]);

function collectHtmlProseBlocks(rawText, proseMask, { jsx = false } = {}) {
  const tags = scanMarkupTags(rawText, { jsx });
  const stack = [];
  const candidates = [];

  for (const t of tags) {
    if (proseMask[t.start]) continue;

    if (!t.isClose) {
      if (!t.selfClose) {
        stack.push({
          tag: t.tag,
          openStart: t.start,
          innerStart: t.end,
          childBlockSpans: [],
        });
      }
      continue;
    }

    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i].tag === t.tag) {
        const popped = stack.splice(i, stack.length - i)[0];
        const parentTop = stack[stack.length - 1];
        if (parentTop && HTML_BLOCK_CHILD_TAGS.has(t.tag)) {
          parentTop.childBlockSpans.push({ start: popped.openStart, end: t.end });
        }
        if (!PROSE_ELEMENT_TAGS.has(t.tag)) break;
        const innerEnd = t.start;
        const rawInner = rawText.slice(popped.innerStart, innerEnd);
        if (!rawInner.trim()) break;

        // Evaluate nested-block check on masked inner HTML (UTF-16 index safe!)
        const maskedInner = applyMaskToUtf16(rawInner, proseMask, popped.innerStart, false);
        const hasNestedBlock =
          /<(?:div|section|article|main|header|footer|nav|aside|ul|ol|dl|table|thead|tbody|tr|p|h[1-6]|li|blockquote|pre|figure|figcaption|form|svg)\b/i.test(
            maskedInner,
          );
        const hasNestedStructOrControl = /<(?:td|th|dt|dd|summary|button|label|text)\b/i.test(maskedInner);
        const hasNestedInlineSpanOrA = /<(?:span|a)\b/i.test(maskedInner);

        if (hasNestedBlock) {
          // Extract direct text slices around nested block children inside <section>/<div>/<main>/<article>
          if (
            (t.tag === "section" || t.tag === "div" || t.tag === "main" || t.tag === "article") &&
            popped.childBlockSpans.length > 0
          ) {
            const spans = [...popped.childBlockSpans].sort((a, b) => a.start - b.start);
            let cur = popped.innerStart;
            const emitDirectSlice = (s, e) => {
              if (e <= s) return;
              const slice = rawText.slice(s, e);
              const unmasked = applyMaskToUtf16(slice, proseMask, s, false);
              const plain = unmasked.replace(/<[^>]+>/g, "").trim();
              if (!plain) return;
              if (/<(?:td|th|dt|dd|summary|button|label|text)\b/i.test(unmasked)) return;
              candidates.push({
                tag: t.tag,
                openStart: s,
                innerStart: s,
                innerEnd: e,
                rawInner: slice,
                inTableCell: stack.some((st) => st.tag === "td" || st.tag === "th"),
              });
            };
            for (const cs of spans) {
              if (cs.start > cur) emitDirectSlice(cur, cs.start);
              if (cs.end > cur) cur = cs.end;
            }
            if (innerEnd > cur) emitDirectSlice(cur, innerEnd);
          }
          break;
        }
        if ((t.tag === "div" || t.tag === "section") && hasNestedStructOrControl) break;
        if ((t.tag === "span" || t.tag === "a") && (hasNestedStructOrControl || hasNestedInlineSpanOrA)) break;

        candidates.push({
          tag: t.tag,
          openStart: popped.openStart,
          innerStart: popped.innerStart,
          innerEnd,
          rawInner,
          inTableCell: stack.some((s) => s.tag === "td" || s.tag === "th"),
        });
        break;
      }
    }
  }

  candidates.sort((a, b) => a.innerStart - b.innerStart);
  const filtered = [];
  for (const cand of candidates) {
    if (cand.tag === "span" || cand.tag === "a") {
      const insideEmitted = filtered.some(
        (p) => cand.openStart >= p.innerStart && cand.innerEnd <= p.innerEnd,
      );
      if (insideEmitted) continue;
    }
    filtered.push(cand);
  }
  return filtered;
}

function normalizeHtmlInnerToPieces(rawInner, innerOffset) {
  // Split on <br> tags into logical line pieces while keeping rough source offsets
  const brSplitRe = /<br\s*\/?>/gi;
  const parts = [];
  let lastIdx = 0;
  let bm;
  while ((bm = brSplitRe.exec(rawInner)) !== null) {
    parts.push({ raw: rawInner.slice(lastIdx, bm.index), offset: innerOffset + lastIdx });
    lastIdx = bm.index + bm[0].length;
  }
  parts.push({ raw: rawInner.slice(lastIdx), offset: innerOffset + lastIdx });

  const out = [];
  for (const part of parts) {
    const raw = part.raw;
    if (!raw.trim()) continue;
    // Convert inline <code>...</code> to backtick spans so maskInlineCode protects them
    const withInlineCode = raw
      .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, body) => `\`${decodeXmlEntities(body).trim()}\``)
      .replace(/<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^>]*)?>/g, "")
      .replace(/(?<!\{)\{[^{}\n]{1,120}\}(?!\})/g, "");
    const decoded = decodeXmlEntities(withInlineCode);
    if (!decoded.trim()) continue;
    out.push({
      rawPart: raw,
      partOffset: part.offset,
      text: decoded,
      exactOneToOne: raw === decoded,
    });
  }
  return out;
}

const JSON_SKIP_KEYS = new Set([
  "id",
  "uid",
  "uuid",
  "key",
  "slug",
  "url",
  "href",
  "src",
  "path",
  "icon",
  "color",
  "colour",
  "class",
  "classname",
  "style",
  "type",
  "format",
  "version",
  "hash",
  "token",
  "checksum",
  "mime",
  "mimetype",
  "locale",
  "lang",
  "language",
]);

function isHumanReadableProseString(str) {
  const t = String(str || "").trim();
  if (t.length < 4) return false;
  if (/\[(?:TODO|TBD|FIXME|XXX)(?:[:\s][^\][\n]{0,60})?\]|\u5f85\u8865\u5145|\u5f85\u586b\u5199/i.test(t)) {
    return true;
  }
  if (/^(?:https?:\/\/|mailto:|tel:|data:|\/[A-Za-z0-9._~/-]*$|\.{1,2}\/)/i.test(t)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(t)) return false;
  if (/^[0-9a-f]{6,}$/i.test(t) || /^[0-9a-f-]{32,36}$/i.test(t)) return false;
  if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(t)) {
    return false;
  }
  if (/^[+-]?\d+(?:[.,]\d+)?%?(?:\s*(?:ms|s|px|em|rem|kb|mb|gb|tb))?$/i.test(t)) return false;
  const cjkCount = (t.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount >= 2) return true;
  if (/^[A-Za-z0-9_.:/\\-]+$/.test(t)) return false;
  const words = t.match(/[A-Za-z]{2,}/g) || [];
  return words.length >= 2 && /\s/.test(t);
}

function collectJsonProseEntries(rawText, suppressionMask, lineStarts) {
  const results = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let sm;
  while ((sm = scriptRe.exec(rawText)) !== null) {
    if (suppressionMask[sm.index]) continue;
    const attrs = sm[1] || "";
    if (
      !/\btype\s*=\s*(?:"application\/json(?:\s*;[^"]*)?"|'application\/json(?:\s*;[^']*)?'|application\/json(?=[\s>/]|$))/i.test(
        attrs,
      )
    ) {
      continue;
    }
    const body = sm[2] || "";
    const bodyStart = sm.index + sm[0].indexOf(">") + 1;
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      continue;
    }
    const maxItems = 2000;
    const walk = (node, depth, keyName) => {
      if (depth > 20 || results.length >= maxItems || node === null || node === undefined) return;
      if (typeof node === "string") {
        const lowerKey = String(keyName || "").toLowerCase();
        const hasPlaceholder = /\[(?:TODO|TBD|FIXME|XXX)|\u5f85\u8865\u5145/i.test(node);
        if (JSON_SKIP_KEYS.has(lowerKey) && !hasPlaceholder) return;
        if (!isHumanReadableProseString(node)) return;
        let offset = bodyStart;
        const encoded = JSON.stringify(node);
        const foundIdx = body.indexOf(encoded);
        if (foundIdx !== -1) {
          offset = bodyStart + foundIdx + 1;
        } else {
          const rawIdx = body.indexOf(node.slice(0, 24));
          if (rawIdx !== -1) offset = bodyStart + rawIdx;
        }
        results.push({
          text: node.trim(),
          offset,
          line: offsetToLine(lineStarts, offset),
          meta: { source: "json" },
        });
        return;
      }
      if (Array.isArray(node)) {
        for (const item of node) {
          walk(item, depth + 1, keyName);
        }
        return;
      }
      if (typeof node === "object") {
        for (const [k, v] of Object.entries(node)) {
          walk(v, depth + 1, k);
        }
      }
    };
    walk(parsed, 0, "");
  }
  return results;
}

function collectBilingualAttrEntries(rawText, proseMask, lineStarts) {
  const results = [];
  const attrRe = /\bdata-(en|zh)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let am;
  while ((am = attrRe.exec(rawText)) !== null) {
    if (proseMask[am.index]) continue;
    const langHint = am[1].toLowerCase();
    const rawVal = am[2] ?? am[3] ?? "";
    const decoded = decodeXmlEntities(rawVal).trim();
    if (!isHumanReadableProseString(decoded)) continue;
    results.push({
      text: decoded,
      offset: am.index,
      line: offsetToLine(lineStarts, am.index),
      meta: { source: "attr", langHint },
    });
  }
  return results;
}

function parseMarkupOrStylesheet(rawText, filePath, format) {
  const lineStarts = buildLineTable(rawText);
  const links = [];
  const codeBlocks = [];
  const rawFormattingLeaks = [];
  const segments = [];
  const paragraphs = [];

  if (format === "css") {
    const uiSignals = collectUiSignals(stripCssComments(rawText), format, "", lineStarts);
    return {
      filePath,
      format,
      modality: "web-ui",
      language: "en",
      rawSource: rawText,
      segments,
      paragraphs,
      links,
      uiSignals,
      artifacts: {
        links,
        codeBlocks,
        rawFormattingLeaks,
        uiSignals,
      },
    };
  }

  const len = rawText.length;
  const nonUiMask = new Uint8Array(len);

  const maskRegexOn = (targetMask, re) => {
    let m;
    while ((m = re.exec(rawText)) !== null) {
      targetMask.fill(1, m.index, m.index + m[0].length);
    }
  };

  const scriptBodies = [];
  for (const sm of rawText.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (sm[1]) scriptBodies.push(sm[1]);
  }
  const scriptText = scriptBodies.join("\n");

  const isJsx = format === "jsx" || format === "tsx";
  const allMarkupTags = scanMarkupTags(rawText, { jsx: isJsx });

  const codeOrScriptMask = new Uint8Array(len);
  maskRegexOn(codeOrScriptMask, /<script\b[^>]*>[\s\S]*?<\/script>/gi);
  maskRegexOn(codeOrScriptMask, /<style\b[^>]*>[\s\S]*?<\/style>/gi);
  maskRegexOn(codeOrScriptMask, /<pre\b[^>]*>[\s\S]*?<\/pre>/gi);
  maskRegexOn(codeOrScriptMask, /<code\b[^>]*>[\s\S]*?<\/code>/gi);
  maskRegexOn(codeOrScriptMask, /<samp\b[^>]*>[\s\S]*?<\/samp>/gi);
  maskRegexOn(codeOrScriptMask, /<kbd\b[^>]*>[\s\S]*?<\/kbd>/gi);
  maskRegexOn(codeOrScriptMask, /<template\b[^>]*>[\s\S]*?<\/template>/gi);
  maskRegexOn(codeOrScriptMask, /<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi);
  // Mask opening tag attribute spans so `title="... <!-- dislop-ignore ... -->"` never activates directives
  for (const t of allMarkupTags) {
    if (!t.isClose && t.end > t.start) {
      codeOrScriptMask.fill(1, t.start, t.end);
    }
  }

  applySuppressionDirectives(rawText, nonUiMask, codeOrScriptMask);
  maskRegexOn(nonUiMask, /<!--[\s\S]*?-->/g);
  maskRegexOn(nonUiMask, /\{\/\*[\s\S]*?\*\/\}/g);
  maskRegexOn(nonUiMask, /<script\b[^>]*>[\s\S]*?<\/script>/gi);
  maskRegexOn(nonUiMask, /<pre\b[^>]*>[\s\S]*?<\/pre>/gi);
  maskRegexOn(nonUiMask, /<code\b[^>]*>[\s\S]*?<\/code>/gi);
  maskRegexOn(nonUiMask, /<samp\b[^>]*>[\s\S]*?<\/samp>/gi);
  maskRegexOn(nonUiMask, /<kbd\b[^>]*>[\s\S]*?<\/kbd>/gi);
  maskRegexOn(nonUiMask, /<del\b[^>]*>[\s\S]*?<\/del>/gi);
  maskRegexOn(nonUiMask, /<template\b[^>]*>[\s\S]*?<\/template>/gi);
  maskRegexOn(nonUiMask, /<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi);
  maskElementsByAttr(rawText, nonUiMask, /^data-dislop-ignore$/i, { jsx: isJsx });

  let maskedUiSource = applyMaskToUtf16(rawText, nonUiMask, 0, true);
  maskedUiSource = maskedUiSource.replace(
    /<style\b([^>]*)>([\s\S]*?)<\/style>/gi,
    (_all, attrs, body) => `<style${attrs}>${stripCssComments(body)}</style>`,
  );
  const uiSignals = collectUiSignals(maskedUiSource, format, scriptText, lineStarts);

  const proseMask = new Uint8Array(nonUiMask);
  maskRegexOn(proseMask, /<style\b[^>]*>[\s\S]*?<\/style>/gi);

  // Mask for JSON script suppression (does NOT mask <script> tags themselves)
  const jsonSuppressionMask = new Uint8Array(len);
  applySuppressionDirectives(rawText, jsonSuppressionMask, codeOrScriptMask);
  maskRegexOn(jsonSuppressionMask, /<!--[\s\S]*?-->/g);
  maskRegexOn(jsonSuppressionMask, /\{\/\*[\s\S]*?\*\/\}/g);
  maskElementsByAttr(rawText, jsonSuppressionMask, /^data-dislop-ignore$/i, { jsx: isJsx });

  // Separate mask for nested inline exclusions inside prose blocks (masks <script>/<style> too, without masking <code>)
  const inlineIgnoreMask = new Uint8Array(jsonSuppressionMask);
  maskRegexOn(inlineIgnoreMask, /<script\b[^>]*>[\s\S]*?<\/script>/gi);
  maskRegexOn(inlineIgnoreMask, /<style\b[^>]*>[\s\S]*?<\/style>/gi);
  maskRegexOn(inlineIgnoreMask, /<del\b[^>]*>[\s\S]*?<\/del>/gi);

  // Extract <a ... href="..."> links outside masked regions using quote/brace-aware tag + attribute parser
  const openAnchors = [];
  for (const t of allMarkupTags) {
    if (nonUiMask[t.start]) continue;
    if (!t.isClose && t.tag === "a" && !t.selfClose) {
      openAnchors.push(t);
    } else if (t.isClose && t.tag === "a" && openAnchors.length > 0) {
      const openA = openAnchors.pop();
      const parsedAttrs = parseHtmlAttributes(openA.attrs);
      const hrefAttr = parsedAttrs.find((a) => a.lowerName === "href" && a.hasValue);
      if (hrefAttr) {
        let url = hrefAttr.value;
        if (hrefAttr.isJsxExpr) {
          const strLit = url.trim().match(/^["']([^"']*)["']$/);
          if (!strLit) continue;
          url = strLit[1];
        }
        const rawAnchor = rawText.slice(openA.start, t.end);
        const label = rawText.slice(openA.end, t.start).replace(/<[^>]+>/g, "").trim();
        const hasHydrationAttr = parsedAttrs.some(
          (a) => a.lowerName === "id" || a.lowerName.startsWith("data-"),
        );
        const isEmptyHydratedAnchor = url.trim() === "#" && label === "" && hasHydrationAttr;
        const isInteractiveAnchor = parsedAttrs.some(
          (a) =>
            (a.lowerName === "onclick" && a.hasValue && a.value.trim().length > 0) ||
            (a.lowerName === "role" && a.value.trim().toLowerCase() === "button") ||
            (a.lowerName === "data-bs-toggle" && a.hasValue && a.value.trim().length > 0) ||
            (a.lowerName === "data-toggle" && a.hasValue && a.value.trim().length > 0) ||
            (a.lowerName === "aria-controls" && a.hasValue && a.value.trim().length > 0) ||
            (a.lowerName === "aria-expanded" && a.hasValue && a.value.trim().length > 0),
        );
        links.push({
          url,
          label,
          raw: rawAnchor,
          line: offsetToLine(lineStarts, openA.start),
          locator: { kind: "html-span", start: openA.start, end: t.end },
          ...(isEmptyHydratedAnchor ? { isEmptyHydratedAnchor: true } : {}),
          isInteractiveAnchor,
        });
      }
    }
  }

  const blocks = collectHtmlProseBlocks(rawText, proseMask, { jsx: isJsx });
  let bCounter = 0;

  for (const blk of blocks) {
    const strippedInner = applyMaskToUtf16(blk.rawInner, inlineIgnoreMask, blk.innerStart, true);
    const pieces = normalizeHtmlInnerToPieces(strippedInner, blk.innerStart);
    if (pieces.length === 0) continue;

    let blockKind = "paragraph";
    if (/^h[1-6]$/.test(blk.tag)) blockKind = "heading";
    else if (blk.tag === "li") blockKind = "list-item";
    else if (blk.tag === "td" || blk.tag === "th") blockKind = "table-cell";
    else if (blk.tag === "button" || blk.tag === "label" || blk.tag === "a") blockKind = "ui-control";
    const inTableCell = blk.tag === "td" || blk.tag === "th" || Boolean(blk.inTableCell);

    for (const piece of pieces) {
      const cleanSlice = piece.text;
      bCounter += 1;
      const blockId = `B${bCounter}`;
      const sentenceSpans = splitParagraphIntoSentences(cleanSlice);
      if (sentenceSpans.length === 0) continue;

      const segIds = [];
      let sCounter = 0;
      for (const sp of sentenceSpans) {
        sCounter += 1;
        let absStart = piece.partOffset + sp.relStart;
        let absEnd = piece.partOffset + sp.relEnd;
        let locatorKind = "html-readonly";

        if (piece.exactOneToOne && rawText.slice(absStart, absEnd) === sp.text) {
          locatorKind = "html-span";
        } else {
          const idx = piece.rawPart.indexOf(sp.text);
          if (idx !== -1 && piece.rawPart.indexOf(sp.text, idx + 1) === -1) {
            absStart = piece.partOffset + idx;
            absEnd = absStart + sp.text.length;
            locatorKind = "html-span";
          }
        }

        const line = offsetToLine(lineStarts, absStart);
        const id = `${blockId}-S${sCounter}`;
        const locator = { kind: locatorKind, start: absStart, end: absEnd };
        segIds.push(id);
        segments.push({
          id,
          paragraphId: blockId,
          blockKind,
          ...(inTableCell ? { inTableCell: true } : {}),
          line,
          text: sp.text,
          locator,
        });

        const maskedForLeakCheck = sp.text.replace(/`+[^`]+`+/g, (cm) => " ".repeat(cm.length));
        const leaks = detectRawMarkdownLeaksInRun(maskedForLeakCheck, id, line, locator);
        rawFormattingLeaks.push(...leaks);
      }

      paragraphs.push({
        id: blockId,
        blockKind,
        line: offsetToLine(lineStarts, piece.partOffset),
        text: cleanSlice.trim(),
        segmentIds: segIds,
        locator: {
          kind: piece.exactOneToOne ? "html-span" : "html-readonly",
          start: piece.partOffset,
          end: piece.partOffset + piece.rawPart.length,
        },
      });
    }
  }

  // Extract human-readable prose from <script type="application/json"> and data-en / data-zh attributes
  if (format === "html" || format === "jsx" || format === "tsx") {
    const extraEntries = [
      ...collectJsonProseEntries(rawText, jsonSuppressionMask, lineStarts),
      ...collectBilingualAttrEntries(rawText, proseMask, lineStarts),
    ];
    for (const entry of extraEntries) {
      bCounter += 1;
      const blockId = `B${bCounter}`;
      const sentenceSpans = splitParagraphIntoSentences(entry.text);
      if (sentenceSpans.length === 0) continue;

      const segIds = [];
      let sCounter = 0;
      for (const sp of sentenceSpans) {
        sCounter += 1;
        const id = `${blockId}-S${sCounter}`;
        const locator = {
          kind: "html-readonly",
          start: entry.offset,
          end: entry.offset + sp.text.length,
        };
        segIds.push(id);
        segments.push({
          id,
          paragraphId: blockId,
          blockKind: "paragraph",
          line: entry.line,
          text: sp.text,
          locator,
          meta: entry.meta,
        });
        if (entry.meta?.source !== "json") {
          const maskedForLeakCheck = sp.text.replace(/`+[^`]+`+/g, (cm) => " ".repeat(cm.length));
          rawFormattingLeaks.push(...detectRawMarkdownLeaksInRun(maskedForLeakCheck, id, entry.line, locator));
        }
      }

      paragraphs.push({
        id: blockId,
        blockKind: "paragraph",
        line: entry.line,
        text: entry.text,
        segmentIds: segIds,
        meta: entry.meta,
        locator: {
          kind: "html-readonly",
          start: entry.offset,
          end: entry.offset + entry.text.length,
        },
      });
    }
  }

  const extractedProseChars = segments.reduce((sum, s) => sum + s.text.trim().length, 0);
  const lowCoverageWarning =
    format === "html" && rawText.length > 20000 && extractedProseChars < 200
      ? `Low prose coverage: extracted only ${extractedProseChars} characters from ${(rawText.length / 1024).toFixed(1)} KB HTML (content may be JS-rendered or dynamically hydrated).`
      : null;

  const proseCorpus = segments.map((s) => s.text).join("\n");
  const primaryLang = proseCorpus ? detectDocumentLanguage(proseCorpus) : "en";
  let detectedLanguages = [primaryLang];
  if (format === "html" || format === "jsx" || format === "tsx") {
    let enHintWords = 0;
    let zhHintChars = 0;
    for (const seg of segments) {
      if (seg.meta?.langHint === "en") {
        enHintWords += (seg.text.match(/[A-Za-z]{2,}/g) || []).length;
      } else if (seg.meta?.langHint === "zh") {
        zhHintChars += (seg.text.match(/[\u4e00-\u9fff]/g) || []).length;
      } else if (!/[\u4e00-\u9fff]/.test(seg.text)) {
        const words = (seg.text.match(/[A-Za-z]{2,}/g) || []).length;
        if (words >= 4) enHintWords += words;
      }
    }
    const totalZhChars = (proseCorpus.match(/[\u4e00-\u9fff]/g) || []).length;
    if (primaryLang === "zh" && enHintWords >= 8) {
      detectedLanguages = ["zh", "en"];
    } else if (primaryLang === "en" && (zhHintChars >= 8 || totalZhChars >= 24)) {
      detectedLanguages = ["en", "zh"];
    }
  }

  return {
    filePath,
    format,
    modality: FORMAT_TO_MODALITY[format] || "web-ui",
    language: primaryLang,
    languages: detectedLanguages,
    rawSource: rawText,
    ...(lowCoverageWarning ? { lowCoverageWarning } : {}),
    segments,
    paragraphs,
    links,
    uiSignals,
    artifacts: {
      links,
      codeBlocks,
      rawFormattingLeaks,
      uiSignals,
    },
  };
}

const DOCX_CODE_STYLE_RE = /^(?:Code|SourceCode|CodeBlock|CodeChar|HTMLPreformatted|VerbatimChar|MacroText)$/i;

const DOCX_BROKEN_FIELD_RE =
  /(?:Error!\s*(?:Reference source not found|Bookmark not defined|Filename not specified|Hyperlink reference not valid|Not a valid bookmark self-reference|Unknown switch argument)\.?|\u9519\u8bef\uff01\s*(?:\u672a\u627e\u5230\u5f15\u7528\u6e90|\u672a\u5b9a\u4e49\u4e66\u7b7e)\u3002?)/gi;

const DOCX_HF_BRACKET_PLACEHOLDER_RE =
  /(?:\[(?:Company(?:\s+Name)?|Client(?:\s+Name)?|Date|Confidential|Document\s+Title|Project\s+Name|Author|Version|Subtitle|Header|Footer|TODO|TBD|Insert[^\]]{0,40})\]|(?:\[|\u3010)(?:\u516c\u53f8\u540d\u79f0|\u5ba2\u6237\u540d\u79f0|\u65e5\u671f|\u6587\u6863\u6807\u9898|\u9879\u76ee\u540d\u79f0|\u5f85\u8865\u5145|\u5f85\u586b\u5199)(?:\]|\u3011))/gi;

const DOCX_HF_EXACT_PLACEHOLDER_RE =
  /^(?:Document Title|Type the document title|Type the document subtitle|Click here to enter text\.?|\[Type here\]|Company Name|\u952e\u5165\u6587\u6863\u6807\u9898|\u5355\u51fb\u6b64\u5904\u8f93\u5165\u6587\u5b57\u3002?)$/i;

const PPTX_UNREPLACED_PLACEHOLDER_RE =
  /^(?:Click to add title|Click to add subtitle|Click to add text|Click to add notes|Click icon to add picture|Click to edit Master title style|Click to edit Master text styles|\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u6807\u9898|\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u526f\u6807\u9898|\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u6587\u672c|\u5355\u51fb\u6b64\u5904\u6dfb\u52a0\u5907\u6ce8|\u70b9\u51fb\u6b64\u5904\u6dfb\u52a0\u6807\u9898|\u70b9\u51fb\u6b64\u5904\u6dfb\u52a0\u526f\u6807\u9898|\u70b9\u51fb\u6b64\u5904\u6dfb\u52a0\u6587\u672c|\u6309\u4e00\u4e0b\u4ee5\u65b0\u589e\u6a19\u984c|\u6309\u4e00\u4e0b\u4ee5\u65b0\u589e\u526f\u6a19\u984c|\u6309\u4e00\u4e0b\u4ee5\u65b0\u589e\u6587\u5b57)$/i;

function isDocxCodeStyleParagraph(pXml) {
  const pStyleMatch = pXml.match(/<w:pStyle\b[^>]*\bw:val="([^"]+)"/i);
  if (pStyleMatch && DOCX_CODE_STYLE_RE.test(pStyleMatch[1].trim())) {
    return true;
  }
  const runs = Array.from(pXml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)).filter((rm) =>
    /<w:t(?:\s+[^>]*)?>[\s\S]*?<\/w:t>/.test(rm[1]),
  );
  if (runs.length === 0) return false;
  return runs.every((rm) => {
    const rStyle = rm[1].match(/<w:rStyle\b[^>]*\bw:val="([^"]+)"/i);
    return Boolean(rStyle && DOCX_CODE_STYLE_RE.test(rStyle[1].trim()));
  });
}

function parseOoxmlParagraphsFromXml(xml, entryName, nsPrefix, bCounterStart, options = {}) {
  const { zone = null, speakerNoteSlideIndex = null, skipSldNumShapes = false } = options;
  const pTagRe = nsPrefix === "w" ? /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g : /<a:p\b[^>]*>[\s\S]*?<\/a:p>/g;
  const tokenRe =
    nsPrefix === "w"
      ? /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>|(<w:(?:br|cr)\b[^>]*\/?>)|(<w:tab\b[^>]*\/?>)/g
      : /<a:t(?:\s+[^>]*)?>([\s\S]*?)<\/a:t>|(<a:br\b[^>]*\/?>)/g;

  const tables = nsPrefix === "a" ? buildTagBodyRanges(xml, ["a:tbl"]) : [];
  const sldNumRanges = [];
  if (skipSldNumShapes) {
    const spRe = /<p:sp\b[\s\S]*?<\/p:sp>/g;
    let spm;
    while ((spm = spRe.exec(xml)) !== null) {
      if (/<p:ph\b[^>]*\btype\s*=\s*["']sldNum["']/i.test(spm[0])) {
        sldNumRanges.push([spm.index, spm.index + spm[0].length]);
      }
    }
  }

  const segments = [];
  const paragraphs = [];
  const leaks = [];
  let bCounter = bCounterStart;
  let noteSegCounter = 0;
  let pOrd = 0;
  let pm;

  while ((pm = pTagRe.exec(xml)) !== null) {
    const pXml = pm[0];
    const pIdx = pOrd;
    pOrd += 1;

    if (
      sldNumRanges.length > 0 &&
      sldNumRanges.some(([s, e]) => pm.index >= s && pm.index < e)
    ) {
      continue;
    }

    const runTexts = [];
    let hasBreakOrTab = false;
    let tm;
    tokenRe.lastIndex = 0;
    while ((tm = tokenRe.exec(pXml)) !== null) {
      if (tm[1] !== undefined) {
        runTexts.push(decodeXmlEntities(tm[1]));
      } else if (tm[2] !== undefined) {
        runTexts.push("\n");
        hasBreakOrTab = true;
      } else if (tm[3] !== undefined) {
        runTexts.push(" ");
        hasBreakOrTab = true;
      }
    }
    const joined = runTexts.join("");
    if (!joined.trim()) continue;

    const isCodeStyle = nsPrefix === "w" ? isDocxCodeStyleParagraph(pXml) : false;
    const hasFieldXml = nsPrefix === "w" ? /<w:(?:fldChar|fldSimple|instrText)\b/i.test(pXml) : false;
    const meta = {};
    if (zone) meta.zone = zone;
    if (isOffsetInRanges(pm.index, tables)) meta.inTable = true;
    if (isCodeStyle) meta.isCodeStyle = true;
    if (hasFieldXml) meta.hasFieldXml = true;
    if (speakerNoteSlideIndex !== null) {
      meta.isSpeakerNote = true;
      meta.slideIndex = speakerNoteSlideIndex;
    }
    const hasMeta = Object.keys(meta).length > 0;

    bCounter += 1;
    const blockId = speakerNoteSlideIndex !== null ? `S${speakerNoteSlideIndex}-NP${pIdx + 1}` : `B${bCounter}`;
    const sentenceSpans = splitParagraphIntoSentences(joined);
    if (sentenceSpans.length === 0) continue;

    const segIds = [];
    let sCounter = 0;
    for (const sp of sentenceSpans) {
      sCounter += 1;
      let id;
      let displayLocator = null;
      if (speakerNoteSlideIndex !== null) {
        noteSegCounter += 1;
        id = `S${speakerNoteSlideIndex}-N${noteSegCounter}`;
        displayLocator = `[${id}]`;
      } else {
        id = `${blockId}-S${sCounter}`;
      }
      const locator = {
        kind: hasBreakOrTab ? "ooxml-readonly" : "ooxml-span",
        entryName,
        nsPrefix,
        paragraphOrd: pIdx,
        charStart: sp.relStart,
        charEnd: sp.relEnd,
        ...(displayLocator ? { display: displayLocator } : {}),
      };
      segIds.push(id);
      segments.push({
        id,
        paragraphId: blockId,
        text: sp.text,
        locator,
        ...(hasMeta ? { meta } : {}),
      });
      if (!isCodeStyle) {
        leaks.push(...detectRawMarkdownLeaksInRun(sp.text, id, undefined, locator));
      }
    }

    paragraphs.push({
      id: blockId,
      text: joined,
      segmentIds: segIds,
      ...(hasMeta ? { meta } : {}),
      locator: {
        kind: hasBreakOrTab ? "ooxml-readonly" : "ooxml-span",
        entryName,
        nsPrefix,
        paragraphOrd: pIdx,
        charStart: 0,
        charEnd: joined.length,
      },
    });
  }

  return { segments, paragraphs, leaks, nextBCounter: bCounter };
}

function parseRelsHyperlinks(relsXml) {
  const links = [];
  if (!relsXml) return links;
  const relRe = /<Relationship\b([^>]*?)\/?>/gi;
  let m;
  while ((m = relRe.exec(relsXml)) !== null) {
    const attrs = m[1];
    if (!/Type="[^"]*\/hyperlink"/i.test(attrs)) continue;
    const targetMatch = attrs.match(/\bTarget="([^"]*)"/i);
    if (targetMatch) {
      const url = decodeXmlEntities(targetMatch[1]);
      links.push({ url, raw: m[0] });
    }
  }
  return links;
}

function resolvePptxNotesEntry(xmlEntries, slideEntryName, relsXml) {
  if (relsXml) {
    const relRe = /<Relationship\b([^>]*?)\/?>/gi;
    let m;
    while ((m = relRe.exec(relsXml)) !== null) {
      const attrs = m[1];
      if (!/Type="[^"]*\/notesSlide"/i.test(attrs)) continue;
      const targetMatch = attrs.match(/\bTarget="([^"]+)"/i);
      if (targetMatch) {
        const rawTarget = targetMatch[1].trim();
        const normalized = path.posix.normalize(path.posix.join("ppt/slides", rawTarget)).replace(/^\/+/, "");
        if (xmlEntries[normalized]) return normalized;
        const alt = rawTarget.replace(/^\/+/, "");
        if (xmlEntries[alt]) return alt;
      }
    }
  }
  const numMatch = slideEntryName.match(/slide(\d+)\.xml$/i);
  if (numMatch) {
    const fallback = `ppt/notesSlides/notesSlide${numMatch[1]}.xml`;
    if (xmlEntries[fallback]) return fallback;
  }
  return null;
}

function stripPptxSlideNumberPlaceholderShapes(notesXml) {
  return notesXml.replace(/<p:sp\b[\s\S]*?<\/p:sp>/g, (spBlock) => {
    if (/<p:ph\b[^>]*\btype\s*=\s*["']sldNum["']/i.test(spBlock)) {
      return "";
    }
    return spBlock;
  });
}

function parsePptxSlideDimensions(presXml) {
  if (!presXml) return null;
  const m = presXml.match(/<p:sldSz\b([^>]*)\/?>/i);
  if (!m) return null;
  const cxM = m[1].match(/\bcx="(\d+)"/i);
  const cyM = m[1].match(/\bcy="(\d+)"/i);
  if (!cxM || !cyM) return null;
  const cx = Number(cxM[1]);
  const cy = Number(cyM[1]);
  return cx > 0 && cy > 0 ? { cx, cy } : null;
}

function stripBalancedXmlTag(xml, tagName) {
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, "g");
  const closeTag = `</${tagName}>`;
  let out = "";
  let cursor = 0;
  while (cursor < xml.length) {
    openRe.lastIndex = cursor;
    const m = openRe.exec(xml);
    if (!m) {
      out += xml.slice(cursor);
      break;
    }
    out += xml.slice(cursor, m.index);
    if (/\/\s*>$/.test(m[0])) {
      cursor = m.index + m[0].length;
      continue;
    }
    let depth = 1;
    let pos = m.index + m[0].length;
    while (pos < xml.length && depth > 0) {
      openRe.lastIndex = pos;
      const nextOpen = openRe.exec(xml);
      const nextClose = xml.indexOf(closeTag, pos);
      if (nextClose === -1) {
        pos = xml.length;
        break;
      }
      if (nextOpen && nextOpen.index < nextClose) {
        if (!/\/\s*>$/.test(nextOpen[0])) {
          depth += 1;
        }
        pos = nextOpen.index + nextOpen[0].length;
      } else {
        depth -= 1;
        pos = nextClose + closeTag.length;
      }
    }
    cursor = pos;
  }
  return out;
}

function detectPptxShapeOverflows(slideXml, slideIndex, slideDims) {
  const overflows = [];
  if (!slideDims) return overflows;
  const { cx: slideCx, cy: slideCy } = slideDims;
  // Ignore grouped shapes (<p:grpSp>, including nested groups) whose child coords are in group-local EMU space
  const topLevelXml = stripBalancedXmlTag(slideXml, "p:grpSp");
  const spRe = /<p:sp\b[\s\S]*?<\/p:sp>/g;
  let m;
  while ((m = spRe.exec(topLevelXml)) !== null) {
    const spXml = m[0];
    const tMatches = [...spXml.matchAll(/<a:t(?:\s+[^>]*)?>([\s\S]*?)<\/a:t>/g)];
    const shapeText = tMatches.map((tm) => decodeXmlEntities(tm[1])).join("").trim();
    if (!shapeText) continue;

    const spPrMatch = spXml.match(/<p:spPr\b[^>]*>([\s\S]*?)<\/p:spPr>/);
    if (!spPrMatch) continue;
    const xfrmMatch = spPrMatch[1].match(/<a:xfrm\b([^>]*)>([\s\S]*?)<\/a:xfrm>/);
    if (!xfrmMatch) continue;
    const xfrmAttrs = xfrmMatch[1] || "";
    const xfrmBody = xfrmMatch[2] || "";
    const offMatch = xfrmBody.match(/<a:off\b([^>]*)\/?>/);
    const extMatch = xfrmBody.match(/<a:ext\b([^>]*)\/?>/);
    if (!offMatch || !extMatch) continue;

    const xM = offMatch[1].match(/\bx="(-?\d+)"/);
    const yM = offMatch[1].match(/\by="(-?\d+)"/);
    const cxM = extMatch[1].match(/\bcx="(\d+)"/);
    const cyM = extMatch[1].match(/\bcy="(\d+)"/);
    if (!xM || !yM || !cxM || !cyM) continue;

    const x = Number(xM[1]);
    const y = Number(yM[1]);
    const cx = Number(cxM[1]);
    const cy = Number(cyM[1]);

    // Compute rotated axis-aligned bounding box when `<a:xfrm rot="...">` (60,000ths of a degree) is present
    let minX = x;
    let maxX = x + cx;
    let minY = y;
    let maxY = y + cy;
    const rotM = xfrmAttrs.match(/\brot="(-?\d+)"/);
    if (rotM) {
      const deg = Number(rotM[1]) / 60000;
      const rad = (deg * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const effW = cx * cos + cy * sin;
      const effH = cx * sin + cy * cos;
      const centerX = x + cx / 2;
      const centerY = y + cy / 2;
      minX = centerX - effW / 2;
      maxX = centerX + effW / 2;
      minY = centerY - effH / 2;
      maxY = centerY + effH / 2;
    }

    const tolX = slideCx * 0.02;
    const tolY = slideCy * 0.02;
    const reasons = [];
    if (minX < -tolX) reasons.push("left edge overflow (x < 0)");
    if (minY < -tolY) reasons.push("top edge overflow (y < 0)");
    if (maxX > slideCx + tolX) reasons.push("right edge overflow (x + cx > slide width)");
    if (maxY > slideCy + tolY) reasons.push("bottom edge overflow (y + cy > slide height)");
    if (reasons.length > 0) {
      overflows.push({
        slideIndex,
        text: shapeText.slice(0, 100),
        reason: reasons.join("; "),
      });
    }
  }
  return overflows;
}

function resolvePptxSlideOrder(xmlEntries) {
  const presXml = xmlEntries["ppt/presentation.xml"];
  const presRels = xmlEntries["ppt/_rels/presentation.xml.rels"];
  if (presXml && presRels) {
    const ridToTarget = new Map();
    const relRe = /<Relationship\b([^>]*?)\/?>/gi;
    let m;
    while ((m = relRe.exec(presRels)) !== null) {
      const idMatch = m[1].match(/\bId="([^"]+)"/i);
      const targetMatch = m[1].match(/\bTarget="([^"]+)"/i);
      if (idMatch && targetMatch) {
        const clean = targetMatch[1].replace(/^\/+/, "");
        const full = clean.startsWith("ppt/") ? clean : `ppt/${clean}`;
        ridToTarget.set(idMatch[1], full);
      }
    }
    const ordered = [];
    const sldIdRe = /<p:sldId\b[^>]*\br:id="([^"]+)"/gi;
    while ((m = sldIdRe.exec(presXml)) !== null) {
      const target = ridToTarget.get(m[1]);
      if (target && xmlEntries[target]) ordered.push(target);
    }
    if (ordered.length > 0) return ordered;
  }

  return Object.keys(xmlEntries)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/(\d+)\.xml$/)[1], 10);
      const nb = parseInt(b.match(/(\d+)\.xml$/)[1], 10);
      return na - nb;
    });
}

function parseOoxmlDocument(buffer, filePath, format) {
  const { xmlEntries } = readZipArchive(buffer);
  const segments = [];
  const paragraphs = [];
  const rawFormattingLeaks = [];
  const links = [];
  const ooxmlSignals = {
    unreplacedPlaceholders: [],
    shapeOverflows: [],
    brokenFieldRefs: [],
    headerFooterPlaceholders: [],
  };
  let bCounter = 0;

  if (format === "docx") {
    const docXml = xmlEntries["word/document.xml"];
    if (!docXml) {
      throw new Error("Invalid .docx archive: missing word/document.xml");
    }

    const sortXmlByNum = (re) =>
      Object.keys(xmlEntries)
        .filter((k) => re.test(k))
        .sort((a, b) => {
          const na = parseInt(a.match(/(\d+)\.xml$/i)?.[1] || "0", 10);
          const nb = parseInt(b.match(/(\d+)\.xml$/i)?.[1] || "0", 10);
          return na - nb;
        });

    const docxParts = [
      { entryName: "word/document.xml", zone: null, relsName: "word/_rels/document.xml.rels" },
      ...sortXmlByNum(/^word\/header\d*\.xml$/i).map((entryName) => ({
        entryName,
        zone: "header",
        relsName: `word/_rels/${path.basename(entryName)}.rels`,
      })),
      ...sortXmlByNum(/^word\/footer\d*\.xml$/i).map((entryName) => ({
        entryName,
        zone: "footer",
        relsName: `word/_rels/${path.basename(entryName)}.rels`,
      })),
      ...(xmlEntries["word/footnotes.xml"]
        ? [{ entryName: "word/footnotes.xml", zone: "footnote", relsName: "word/_rels/footnotes.xml.rels" }]
        : []),
    ];

    for (const part of docxParts) {
      const xml = xmlEntries[part.entryName];
      if (!xml) continue;
      const res = parseOoxmlParagraphsFromXml(xml, part.entryName, "w", bCounter, {
        zone: part.zone,
      });
      bCounter = res.nextBCounter;
      segments.push(...res.segments);
      paragraphs.push(...res.paragraphs);
      rawFormattingLeaks.push(...res.leaks);
      if (part.relsName && xmlEntries[part.relsName]) {
        links.push(...parseRelsHyperlinks(xmlEntries[part.relsName]));
      }

      for (const para of res.paragraphs) {
        const text = para.text;
        const hasFieldXml = Boolean(para.meta?.hasFieldXml);
        DOCX_BROKEN_FIELD_RE.lastIndex = 0;
        let fm;
        while ((fm = DOCX_BROKEN_FIELD_RE.exec(text)) !== null) {
          const prevCh = fm.index > 0 ? text[fm.index - 1] : "";
          const nextCh = text[fm.index + fm[0].length] || "";
          const isQuotedMention =
            /["'\u201c\u2018\u300c`]/.test(prevCh) || /["'\u201d\u2019\u300d`]/.test(nextCh);
          if (!hasFieldXml && isQuotedMention) continue;
          ooxmlSignals.brokenFieldRefs.push({
            text: fm[0].trim(),
            location: part.entryName,
          });
        }
        if (part.zone === "header" || part.zone === "footer") {
          const trimmed = text.trim();
          let matchedBracket = false;
          DOCX_HF_BRACKET_PLACEHOLDER_RE.lastIndex = 0;
          let hm;
          while ((hm = DOCX_HF_BRACKET_PLACEHOLDER_RE.exec(text)) !== null) {
            matchedBracket = true;
            ooxmlSignals.headerFooterPlaceholders.push({
              text: hm[0],
              location: part.entryName,
            });
          }
          if (!matchedBracket && DOCX_HF_EXACT_PLACEHOLDER_RE.test(trimmed)) {
            ooxmlSignals.headerFooterPlaceholders.push({
              text: trimmed,
              location: part.entryName,
            });
          }
        }
      }
    }

    const corpus = segments.map((s) => s.text).join("\n");
    return {
      filePath,
      format: "docx",
      modality: "document",
      language: detectDocumentLanguage(corpus),
      segments,
      paragraphs,
      links,
      ooxmlSignals,
      artifacts: {
        links,
        codeBlocks: [],
        rawFormattingLeaks,
        ooxmlSignals,
      },
    };
  }

  // format === "pptx"
  const slideNames = resolvePptxSlideOrder(xmlEntries);
  if (slideNames.length === 0) {
    throw new Error("Invalid .pptx archive: no slide XML entries found");
  }

  const slideDims = parsePptxSlideDimensions(xmlEntries["ppt/presentation.xml"]);
  const visitedNotesEntries = new Set();
  const slideMetrics = [];
  let visibleSlideCount = 0;

  for (let idx = 0; idx < slideNames.length; idx += 1) {
    const entryName = slideNames[idx];
    const xml = xmlEntries[entryName];
    if (/<p:sld\b[^>]*\bshow\s*=\s*["'](?:0|false)["']/i.test(xml)) {
      continue;
    }
    visibleSlideCount += 1;
    const startSegIdx = segments.length;
    const res = parseOoxmlParagraphsFromXml(xml, entryName, "a", bCounter);
    bCounter = res.nextBCounter;
    segments.push(...res.segments);
    paragraphs.push(...res.paragraphs);
    rawFormattingLeaks.push(...res.leaks);

    for (const para of res.paragraphs) {
      const trimmed = para.text.trim();
      if (PPTX_UNREPLACED_PLACEHOLDER_RE.test(trimmed)) {
        ooxmlSignals.unreplacedPlaceholders.push({
          slideIndex: visibleSlideCount,
          text: trimmed,
          location: entryName,
        });
      }
    }

    ooxmlSignals.shapeOverflows.push(
      ...detectPptxShapeOverflows(xml, visibleSlideCount, slideDims),
    );

    const slideBasename = path.basename(entryName);
    const relsName = `ppt/slides/_rels/${slideBasename}.rels`;
    const slideRelsXml = xmlEntries[relsName];
    links.push(...parseRelsHyperlinks(slideRelsXml));

    // Parse PPTX speaker notes if present (preserve original <a:p> ordinals while skipping sldNum placeholder shapes)
    const notesEntryName = resolvePptxNotesEntry(xmlEntries, entryName, slideRelsXml);
    if (notesEntryName && !visitedNotesEntries.has(notesEntryName)) {
      visitedNotesEntries.add(notesEntryName);
      const notesRes = parseOoxmlParagraphsFromXml(xmlEntries[notesEntryName], notesEntryName, "a", bCounter, {
        speakerNoteSlideIndex: visibleSlideCount,
        skipSldNumShapes: true,
      });
      bCounter = notesRes.nextBCounter;
      segments.push(...notesRes.segments);
      paragraphs.push(...notesRes.paragraphs);
      rawFormattingLeaks.push(...notesRes.leaks);
    }

    const slideText = res.paragraphs.map((p) => p.text).join(" ");
    const words = slideText.trim() ? slideText.trim().split(/\s+/).length : 0;
    const cjkCount = (slideText.match(/[\u4e00-\u9fff]/g) || []).length;
    const tableText = res.paragraphs.filter((p) => p.meta?.inTable).map((p) => p.text).join(" ");
    const bulletMatches = xml.match(/<a:bu(?:Char|AutoNum)\b/g);
    const bulletCount = bulletMatches ? bulletMatches.length : 0;
    const autofitMatch = xml.match(/<a:normAutofit\b[^>]*\bfontScale="(\d+)"/i);
    const autofitFontScale = autofitMatch ? parseInt(autofitMatch[1], 10) / 1000 : 100;
    const firstSegmentId = segments[startSegIdx]?.id || null;

    slideMetrics.push({
      index: visibleSlideCount,
      entryName,
      firstSegmentId,
      title: res.paragraphs[0]?.text || "",
      wordCount: words,
      cjkCount,
      tableWordCount: tableText.trim() ? tableText.trim().split(/\s+/).length : 0,
      tableCjkCount: (tableText.match(/[\u4e00-\u9fff]/g) || []).length,
      bulletCount,
      autofitFontScale,
    });
  }

  const corpus = segments.map((s) => s.text).join("\n");
  return {
    filePath,
    format: "pptx",
    modality: "slide-deck",
    language: detectDocumentLanguage(corpus),
    segments,
    paragraphs,
    links,
    ooxmlSignals,
    artifacts: {
      links,
      codeBlocks: [],
      rawFormattingLeaks,
      ooxmlSignals,
      deckSignals: {
        slideCount: visibleSlideCount,
        slides: slideMetrics,
      },
    },
  };
}

/**
 * Parse any supported buffer into a unified `DocumentModel` (for both disk reads and binary-safe stdin).
 */
export function parseDocumentBuffer(buf, filePath = "untitled.md", explicitFormat = null) {
  const format = explicitFormat || detectFormatFromPath(filePath);
  if (!format) {
    throw new Error(`Unsupported file extension for '${filePath}'`);
  }

  if (format === "docx" || format === "pptx") {
    return parseOoxmlDocument(buf, filePath, format);
  }

  if (["png", "jpg", "jpeg", "webp", "gif"].includes(format)) {
    const mediaSignals = inspectImageBuffer(buf, format);
    return {
      filePath,
      format,
      modality: "slide-deck",
      language: "en",
      segments: [],
      paragraphs: [],
      links: [],
      artifacts: {
        links: [],
        codeBlocks: [],
        rawFormattingLeaks: [],
        mediaSignals,
      },
    };
  }

  if (format === "pdf") {
    const pdfInfo = inspectPdfBuffer(buf);
    const pages = pdfInfo.pages || [];
    const segments = [];
    const paragraphs = [];
    const rawFormattingLeaks = [];
    let pCounter = 0;

    for (const page of pages) {
      if (!page.text || !page.text.trim()) continue;
      const pageDoc = parseMarkdownOrText(page.text, filePath, "txt");
      const pageIdOffset = pCounter;
      for (const seg of pageDoc.segments) {
        const pNum = parseInt(seg.paragraphId.slice(1), 10) + pageIdOffset;
        const sNum = seg.id.split("-")[1];
        const id = `P${pNum}-${sNum}`;
        const locator = { kind: "pdf-readonly", page: page.index };
        segments.push({
          ...seg,
          id,
          paragraphId: `P${pNum}`,
          line: page.index,
          locator,
        });
      }
      for (const para of pageDoc.paragraphs) {
        const pNum = parseInt(para.id.slice(1), 10) + pageIdOffset;
        paragraphs.push({
          ...para,
          id: `P${pNum}`,
          line: page.index,
          segmentIds: para.segmentIds.map((sid) => {
            const sNum = sid.split("-")[1];
            return `P${pNum}-${sNum}`;
          }),
          locator: { kind: "pdf-readonly", page: page.index },
        });
      }
      pCounter += pageDoc.paragraphs.length;

      if (page.nonMonoText && page.nonMonoText.trim()) {
        const nonMonoDoc = parseMarkdownOrText(page.nonMonoText, filePath, "txt");
        for (const seg of nonMonoDoc.segments) {
          rawFormattingLeaks.push(
            ...detectRawMarkdownLeaksInRun(seg.text, null, page.index, {
              kind: "pdf-readonly",
              page: page.index,
            }),
          );
        }
      }
    }

    const landscapeSlidePages = pages.filter((p) => p.width > p.height * 1.25);
    const wordCounts = landscapeSlidePages.map((p) => p.wordCount).sort((a, b) => a - b);
    const cjkCounts = landscapeSlidePages.map((p) => p.cjkCount).sort((a, b) => a - b);
    const medianWords = wordCounts.length ? wordCounts[Math.floor(wordCounts.length / 2)] : 0;
    const medianCjk = cjkCounts.length ? cjkCounts[Math.floor(cjkCounts.length / 2)] : 0;
    const isSlideDeckPdf =
      pages.length >= 1 &&
      landscapeSlidePages.length >= Math.ceil(pages.length * 0.7) &&
      medianWords <= 180 &&
      medianCjk <= 420;

    // Detect repeated running headers/footers across >=50% of pages (when pageCount >= 3)
    const repeatedLines = new Set();
    if (pages.length >= 3) {
      const linePageFreq = new Map();
      for (const p of pages) {
        const uniqueLines = new Set(
          p.text
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
        );
        for (const ln of uniqueLines) {
          linePageFreq.set(ln, (linePageFreq.get(ln) || 0) + 1);
        }
      }
      const threshold = pages.length * 0.5;
      for (const [ln, cnt] of linePageFreq.entries()) {
        if (cnt >= threshold) repeatedLines.add(ln);
      }
    }

    const pickSlideTitle = (pageText) => {
      const nonEmpty = pageText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const nonRepeated = nonEmpty.find((l) => !repeatedLines.has(l));
      return (nonRepeated || nonEmpty[0] || "").slice(0, 80);
    };

    // Trailing orphan page: pageCount >= 2, non-slide-deck, earlier pages have text, last page < 15 words/CJK-tokens
    let trailingOrphanPage = null;
    if (pages.length >= 2 && !isSlideDeckPdf) {
      const earlierHasText = pages.slice(0, -1).some((p) => p.text.trim().length > 0);
      const lastPage = pages[pages.length - 1];
      if (earlierHasText && lastPage.text.trim().length > 0) {
        const nonCjkWords = lastPage.text
          .replace(/[\u4e00-\u9fff]/g, " ")
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
        const totalTokens = nonCjkWords + lastPage.cjkCount;
        if (totalTokens > 0 && totalTokens < 15) {
          trailingOrphanPage = {
            page: lastPage.index,
            wordCount: totalTokens,
            sample: lastPage.text.trim().slice(0, 80),
          };
        }
      }
    }

    const basePdfSignals = pdfInfo.pdfSignals || {
      pageCount: pdfInfo.pageCount,
      isSlideDeck: false,
      externalActions: [],
      type3Fonts: [],
      titleMetadata: null,
      mojibakePages: [],
      emptyPages: [],
      trailingOrphanPage: null,
    };
    const pdfSignals = {
      ...basePdfSignals,
      pageCount: pdfInfo.pageCount,
      isSlideDeck: isSlideDeckPdf,
      trailingOrphanPage,
    };

    const pdfLinks = pdfInfo.links || [];
    const corpus = segments.map((s) => s.text).join("\n");
    const pdfDecodeWarning =
      (pdfSignals.streamDecodeErrors || 0) > 0
        ? `PDF stream decode warning: ${pdfSignals.streamDecodeErrors} content stream(s) could not be decompressed; text inspection may be incomplete.`
        : null;
    return {
      filePath,
      format: "pdf",
      modality: isSlideDeckPdf ? "slide-deck" : "document",
      language: corpus ? detectDocumentLanguage(corpus) : "en",
      ...(pdfDecodeWarning ? { lowCoverageWarning: pdfDecodeWarning } : {}),
      segments,
      paragraphs,
      links: pdfLinks,
      pdfSignals,
      artifacts: {
        links: pdfLinks,
        codeBlocks: [],
        rawFormattingLeaks,
        pdfSignals,
        ...(isSlideDeckPdf
          ? {
              deckSignals: {
                slideCount: pages.length,
                slides: pages.map((p) => ({
                  index: p.index,
                  firstSegmentId: segments.find((s) => s.line === p.index)?.id || null,
                  title: pickSlideTitle(p.text),
                  wordCount: p.wordCount,
                  cjkCount: p.cjkCount,
                  bulletCount: 0,
                  autofitFontScale: 100,
                })),
              },
            }
          : {}),
        mediaSignals: {
          encrypted: pdfInfo.encrypted,
          pageCount: pdfInfo.pageCount,
        },
      },
    };
  }

  if (buf.includes(0)) {
    throw new Error(`Binary or non-UTF-8 file cannot be parsed as ${format}: '${filePath}'`);
  }
  const rawText = buf.toString("utf8");
  return parseDocumentText(rawText, filePath, format);
}

/**
 * Parse any supported file on disk into a unified `DocumentModel`.
 */
export function parseDocumentFile(filePath, explicitFormat = null) {
  const format = explicitFormat || detectFormatFromPath(filePath);
  if (!format) {
    throw new Error(`Unsupported file extension for '${filePath}'`);
  }
  const buf = fs.readFileSync(filePath);
  return parseDocumentBuffer(buf, filePath, format);
}

/**
 * Parse an in-memory UTF-8 text document into a `DocumentModel`.
 */
export function parseDocumentText(rawText, filePath = "untitled.md", explicitFormat = null) {
  const format = explicitFormat || detectFormatFromPath(filePath) || "md";
  if (["html", "jsx", "tsx", "svg", "css"].includes(format)) {
    return parseMarkupOrStylesheet(rawText, filePath, format);
  }
  return parseMarkdownOrText(rawText, filePath, format);
}

export function formatDisplayCoordinate(targetId, line) {
  if (!targetId) return line ? `[L${line}]` : "[doc]";
  return line ? `[${targetId}|L${line}]` : `[${targetId}]`;
}
