const SENTENCE_INITIAL_STOPWORDS = new Set([
  "A",
  "An",
  "And",
  "Are",
  "As",
  "At",
  "After",
  "Although",
  "Also",
  "Assign",
  "Based",
  "Because",
  "Before",
  "Beyond",
  "Both",
  "But",
  "By",
  "Certainly",
  "Despite",
  "During",
  "Each",
  "Even",
  "Every",
  "Finally",
  "First",
  "For",
  "From",
  "Furthermore",
  "Generally",
  "Given",
  "Here",
  "However",
  "If",
  "Importantly",
  "In",
  "Indeed",
  "Instead",
  "It",
  "Its",
  "Let",
  "Looking",
  "Many",
  "Meanwhile",
  "Moreover",
  "Most",
  "Naturally",
  "Needless",
  "Nevertheless",
  "Next",
  "No",
  "Nor",
  "Not",
  "Notably",
  "Now",
  "Of",
  "Often",
  "On",
  "Once",
  "One",
  "Only",
  "Or",
  "Overall",
  "Perhaps",
  "Please",
  "Rather",
  "Second",
  "Simply",
  "Since",
  "So",
  "Some",
  "Specifically",
  "Still",
  "Such",
  "Sure",
  "That",
  "The",
  "Their",
  "Then",
  "There",
  "Therefore",
  "These",
  "They",
  "This",
  "Those",
  "Though",
  "Through",
  "Thus",
  "To",
  "Today",
  "Ultimately",
  "Under",
  "Unless",
  "Unlike",
  "Until",
  "Upon",
  "Use",
  "Using",
  "We",
  "What",
  "When",
  "Where",
  "Whether",
  "Which",
  "While",
  "Who",
  "Why",
  "With",
  "Within",
  "Without",
  "Yet",
  "You",
  "Your",
  "Zero",
]);

function normalizeNumericToken(raw) {
  return raw.replace(/,/g, "");
}

const ZH_DIGIT_MAP = {
  "\u96f6": 0,
  "\u3007": 0,
  "\u4e00": 1,
  "\u4e8c": 2,
  "\u4e24": 2,
  "\u4e09": 3,
  "\u56db": 4,
  "\u4e94": 5,
  "\u516d": 6,
  "\u4e03": 7,
  "\u516b": 8,
  "\u4e5d": 9,
};

function parseChineseNumeral(str) {
  const s = String(str || "").trim();
  if (!s) return null;
  if (/^[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d]+$/.test(s)) {
    return Number(Array.from(s).map((c) => ZH_DIGIT_MAP[c]).join(""));
  }
  const m = s.match(
    /^([\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])?\u5341([\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])?$/,
  );
  if (m) {
    const tens = m[1] ? ZH_DIGIT_MAP[m[1]] : 1;
    const ones = m[2] ? ZH_DIGIT_MAP[m[2]] : 0;
    return tens * 10 + ones;
  }
  const m2 = s.match(
    /^([\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])\u767e(?:([\u96f6\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])?\u5341?([\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])?)?$/,
  );
  if (m2) {
    const hundreds = ZH_DIGIT_MAP[m2[1]] * 100;
    if (!m2[2] && !m2[3]) return hundreds;
    if (s.includes("\u5341")) {
      const tens = m2[2] && m2[2] !== "\u96f6" ? ZH_DIGIT_MAP[m2[2]] * 10 : 10;
      const ones = m2[3] ? ZH_DIGIT_MAP[m2[3]] : 0;
      return hundreds + tens + ones;
    }
    const last = m2[3] || m2[2];
    return hundreds + (last && last !== "\u96f6" ? ZH_DIGIT_MAP[last] : 0);
  }
  return null;
}

const INLINE_CODE_RE = /(?<!`)(`+)(?!`)([^\r\n]+?)(?<!`)\1(?!`)/g;
const CODE_OR_TAG_RE = new RegExp(`${INLINE_CODE_RE.source}|</?[a-zA-Z][^<>]*>`, "g");

function stripMarkupForFacts(text) {
  const raw = String(text || "");
  if (!/<[a-zA-Z/][^>]*>/.test(raw)) return raw;
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(CODE_OR_TAG_RE, (match) => match.startsWith("`") ? match : " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
}

function normalizeProperNounKey(noun) {
  if (/^[A-Z]{2,}s$/.test(noun)) {
    return noun.slice(0, -1);
  }
  return noun;
}

const GENERIC_NON_ENTITY_CAPS = new Set(["AI", "TODO", "TBD", "FIXME", "XXX", "OK"]);

/**
 * Extract protected factual anchors from a text span:
 * - Numbers, decimals, percentages, currencies, version tags, Chinese classifier quantities
 * - Measurement units paired with numbers (`ms`, `KB`, `GB`, `%`, `hours`, etc.)
 * - URLs (`https://...`, `http://...`, `mailto:...`)
 * - Inline code spans (`` `...` ``)
 * - Mid-clause proper nouns, mixed-case identifiers, and ALL-CAPS / alphanumeric acronyms (`OAuth`, `PostgreSQL`, `GDPR`, `Q3`)
 */
function applyUtf16Mask(str, mask) {
  let out = "";
  for (let i = 0; i < str.length; i += 1) {
    out += mask[i] ? " " : str[i];
  }
  return out;
}

export function extractProtectedFacts(text) {
  const rawInput = String(text || "");
  const input = stripMarkupForFacts(rawInput);

  // 0. Extract href/src URLs from HTML/JSX attributes before tags are stripped
  const urls = [];
  if (/<[a-zA-Z][^>]*>/.test(rawInput)) {
    const attrUrlRe = /\b(?:href|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
    let am;
    while ((am = attrUrlRe.exec(rawInput)) !== null) {
      const candidate = (am[1] ?? am[2] ?? "").trim();
      if (/^(?:https?:\/\/|mailto:)/i.test(candidate)) {
        urls.push(candidate.replace(/[.,;:!?]+$/, ""));
      }
    }
  }

  // 1. Inline code spans
  const codeSpans = [];
  const codeMask = new Uint8Array(input.length);
  for (const m of input.matchAll(INLINE_CODE_RE)) {
    codeSpans.push(m[2].trim());
    codeMask.fill(1, m.index, m.index + m[0].length);
  }

  // 2. URLs (http://, https://, mailto:)
  const urlRe = /\b(?:https?:\/\/|mailto:)[^\s)>\]"']+/gi;
  let m;
  while ((m = urlRe.exec(input)) !== null) {
    if (codeMask[m.index]) continue;
    const cleanUrl = m[0].replace(/[.,;:!?]+$/, "");
    if (!urls.includes(cleanUrl)) urls.push(cleanUrl);
    codeMask.fill(1, m.index, m.index + cleanUrl.length);
  }

  // Mask unfilled placeholder tokens ([TODO], [Company Name], {{var}}, [oaicite:1]) so resolving/deleting artifacts is never flagged
  const placeholderRe =
    /\[(?:TODO|TBD|FIXME|XXX|oaicite:\d+|turn\d+search\d+|citation:[^\]]+|Company Name|Recipient Name|Client Name|Author Name|Project Name|insert\s+[^\]]+|add\s+[^\]]+|placeholder[^\]]*|\u5f85\u8865\u5145[^\]]*|\u5f85\u586b\u5199[^\]]*|\u6b64\u5904\u63d2\u5165[^\]]*)\](?!\s*\()|\{\{\s*[A-Za-z_][A-Za-z0-9_.-]*\s*\}\}/gi;
  while ((m = placeholderRe.exec(input)) !== null) {
    codeMask.fill(1, m.index, m.index + m[0].length);
  }

  const unmasked = applyUtf16Mask(input, codeMask);

  // 3b. Semver strings (`v1.2.3`, `^1.2.3-rc.1`, `>=2.0.0+build.5`) — extracted before numbers so `v1.2.0` doesn't emit redundant `2.0`
  const semvers = [];
  const semverMask = new Uint8Array(unmasked.length);
  const semverRe =
    /(?<![A-Za-z0-9._^~><-])(?<!>=)(?<!<=)(?:>=|<=|>|<|\^|~)?v?\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?![A-Za-z0-9_+-]|\.\d)/g;
  while ((m = semverRe.exec(unmasked)) !== null) {
    semvers.push(m[0]);
    semverMask.fill(1, m.index, m.index + m[0].length);
  }

  const unmaskedNoSemver = applyUtf16Mask(unmasked, semverMask);

  // 3. Numbers, signed numeric-unit pairs, and units
  const numbers = [];
  const units = [];
  const quantityUnitPairs = [];
  const numUnitRe =
    /(?:[$€£¥]\s*)?(?:(?<![A-Za-z0-9])-(?=\d))?\b\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s*(?:%|ms|s|sec|mins?|hrs?|hours?|days?|weeks?|months?|years?|kb|mb|gb|tb|bps|kbps|mbps|gbps|hz|khz|mhz|ghz|px|pt|x))?\b|(?:[$€£¥]\s*)?(?:(?<![A-Za-z0-9])-(?=\d))?\b\d+(?:\.\d+)?(?:\s*(?:%|ms|s|sec|mins?|hrs?|hours?|days?|weeks?|months?|years?|kb|mb|gb|tb|bps|kbps|mbps|gbps|hz|khz|mhz|ghz|px|pt|x))?(?![A-Za-z0-9_])/gi;

  while ((m = numUnitRe.exec(unmaskedNoSemver)) !== null) {
    const token = m[0].trim();
    const isNeg = /(?:^|[$€£¥]\s*)-\d/.test(token);
    const numPart = token.match(/\d[\d,]*(?:\.\d+)?/);
    let normNum = null;
    if (numPart) {
      normNum = (isNeg ? "-" : "") + normalizeNumericToken(numPart[0]);
      numbers.push(normNum);
    }
    const unitPart = token.match(
      /(?:[$€£¥]|%|ms|s|sec|mins?|hrs?|hours?|days?|weeks?|months?|years?|kb|mb|gb|tb|bps|kbps|mbps|gbps|hz|khz|mhz|ghz|px|pt|x)$/i,
    );
    const normUnit = unitPart ? unitPart[0].toLowerCase() : null;
    if (normUnit) {
      units.push(normUnit);
    }
    const prefixCurrency = token.match(/^[$€£¥]/);
    if (prefixCurrency) {
      units.push(prefixCurrency[0]);
    }
    if (normNum && (normUnit || prefixCurrency)) {
      quantityUnitPairs.push(`${normNum}${normUnit || prefixCurrency[0]}`);
    }
  }

  // CJK numeric units via Unicode escapes so src/ remains strictly English/ASCII
  const cjkUnitRe =
    /(?:(?<![A-Za-z0-9])-(?=\d))?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:\u4e07|\u4ebf|\u500d|\u6beb\u79d2|\u79d2|\u5206\u949f|\u5c0f\u65f6|\u5929|\u5468|\u4e2a\u6708|\u5e74|%|\u4e2a\u767e\u5206\u70b9)/g;
  while ((m = cjkUnitRe.exec(unmaskedNoSemver)) !== null) {
    const u = m[0].replace(/[-\d,.\s]+/g, "");
    const n = m[0].match(/-?\d[\d,]*(?:\.\d+)?/);
    if (u) units.push(u);
    if (n && u) {
      const isNeg = n[0].startsWith("-");
      const normN = (isNeg ? "-" : "") + normalizeNumericToken(isNeg ? n[0].slice(1) : n[0]);
      quantityUnitPairs.push(`${normN}${u}`);
    }
  }

  // CJK spelled quantities followed by explicit classifiers (2+ always count; standalone "\u4e00" only counts with explicit quantifier or measurement unit)
  const cjkQtyRe =
    /(?:[\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e]{1,4}\s*(?=\u4e2a|\u6b21|\u6761|\u9879|\u6a21\u5757|\u53f0|\u5957|\u5f20|\u4efd|\u9875|\u5468|\u5929|\u5c0f\u65f6|\u5206\u949f|\u79d2|\u500d|\u6735|\u679a|\u5bb6|\u4eba|\u5904|\u5c42|\u9636\u6bb5)|(?<=\u5171|\u4ec5|\u53ea\u6709|\u81f3\u5c11|\u6700\u591a|\u7b2c)\u4e00\s*(?=\u4e2a|\u6b21|\u6761|\u9879|\u6a21\u5757|\u53f0|\u5957|\u5f20|\u4efd|\u9875|\u5468|\u5929|\u5c0f\u65f6|\u5206\u949f|\u79d2|\u500d|\u6735|\u679a|\u5bb6|\u4eba|\u5904|\u5c42|\u9636\u6bb5)|\u4e00(?=\s*(?:\u5c0f\u65f6|\u5206\u949f|\u79d2|\u5468|\u5929|\u500d)))/g;
  while ((m = cjkQtyRe.exec(unmaskedNoSemver)) !== null) {
    const val = parseChineseNumeral(m[0]);
    if (val !== null) {
      numbers.push(String(val));
    }
  }

  // 3c. File paths (`src/kernel/fact-gate.mjs`, `./config.json`, `~/docs/spec.md`, `/etc/nginx/nginx.conf`, incl. CJK boundaries & trailing sentence dot)
  const filePaths = [];
  const filePathRe =
    /(?:^|[\s(\["'\u3000-\u303f\uff00-\uffef\u4e00-\u9fff])((?:~|\.\.?)\/[A-Za-z0-9._/@+-]+|\/[A-Za-z0-9._@+-]+(?:\/[A-Za-z0-9._@+-]+)+|[A-Za-z0-9._@+-]+(?:\/[A-Za-z0-9._@+-]+)+\.[A-Za-z][A-Za-z0-9]{0,7})(?=[\s)\]"',.;:!?\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]|$)/g;
  while ((m = filePathRe.exec(unmasked)) !== null) {
    const cleanPath = m[1].replace(/[.,;:!?]+$/, "");
    if (cleanPath) filePaths.push(cleanPath);
  }

  // 3d. camelCase and snake_case code identifiers (`verifyBaselineFacts`, `dislop_check`, `max_retries`)
  const codeIdentifiers = [];
  const codeIdRe =
    /(?<![A-Za-z0-9_])(?:[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*|[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)(?![A-Za-z0-9_])/g;
  while ((m = codeIdRe.exec(unmasked)) !== null) {
    codeIdentifiers.push(m[0]);
  }

  // 3e. CLI long flags (`--dry-run`, `--fail-on`, `--no-llm`)
  const cliFlags = [];
  const cliFlagRe = /(?<![A-Za-z0-9_-])--[a-z][a-z0-9-]{1,32}(?![A-Za-z0-9_-])/g;
  while ((m = cliFlagRe.exec(unmasked)) !== null) {
    cliFlags.push(m[0]);
  }

  // 4. Proper nouns: always protect ALL-CAPS/mixed-case/alphanumeric tokens (excluding generic badges like 'AI'),
  // and protect plain TitleCase words only when they appear mid-clause (never solely at sentence/heading/label starts)
  const properNouns = [];
  const plainStartOnly = new Set();
  const plainMidClause = new Set();
  const wordRe = /\b(?:[A-Z][a-zA-Z0-9]+|[A-Z]{2,}[0-9]*|[a-z]+[A-Z][a-zA-Z0-9]*)\b/g;
  while ((m = wordRe.exec(unmasked)) !== null) {
    const word = m[0];
    if (GENERIC_NON_ENTITY_CAPS.has(word)) continue;

    const idx = m.index;
    const beforeRaw = unmasked.slice(0, idx);
    const beforeSlice = beforeRaw.trimEnd();
    const isBoundaryStart =
      beforeSlice.length === 0 ||
      /[\r\n]/.test(beforeRaw.slice(beforeSlice.length)) ||
      /[.!?\u3002\uff01\uff1f:\uff1a"\u201c\u201d'(\[\-*•·\u2014\u2013\/]$/.test(beforeSlice) ||
      /\*\*$/.test(beforeSlice);

    const isAllCapsOrMixed =
      /^[A-Z]{2,}[0-9]*$/.test(word) ||
      /[a-z][A-Z]/.test(word) ||
      /[A-Z].*\d|\d.*[A-Z]/.test(word);

    if (!isAllCapsOrMixed) {
      if (SENTENCE_INITIAL_STOPWORDS.has(word)) continue;
      if (isBoundaryStart) {
        plainStartOnly.add(word);
        continue;
      }
      const prevTokenMatch = beforeSlice.match(/([A-Za-z]+)$/);
      const prevIsStopwordTitle = prevTokenMatch && SENTENCE_INITIAL_STOPWORDS.has(prevTokenMatch[1]);
      // Mid-clause single-capital word: protect when preceded by lowercase word, CJK, comma, or non-stopword entity
      if (!prevIsStopwordTitle && /(?:^|\s)[a-z][a-z0-9,)\-]*\s+$|[\u4e00-\u9fff,)]\s+$|[A-Z][A-Za-z0-9]+\s+$/.test(beforeRaw)) {
        plainMidClause.add(word);
        properNouns.push(word);
      }
      continue;
    }

    properNouns.push(word);
  }

  for (const w of plainStartOnly) {
    if (plainMidClause.has(w)) {
      properNouns.push(w);
    }
  }

  return {
    numbers,
    units,
    urls,
    codeSpans,
    semvers: Array.from(new Set(semvers)),
    quantityUnitPairs: Array.from(new Set(quantityUnitPairs)),
    filePaths: Array.from(new Set(filePaths)),
    codeIdentifiers: Array.from(new Set(codeIdentifiers)),
    cliFlags: Array.from(new Set(cliFlags)),
    properNouns: Array.from(new Set(properNouns)),
  };
}

function escapeRegExp(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasBoundedToken(haystack, token, charClass) {
  if (!token) return false;
  const re = new RegExp(`(?<!${charClass})${escapeRegExp(token)}(?!${charClass})`);
  return re.test(haystack);
}

function computeRetentionRatio(beforeText, afterText) {
  const beforeClean = stripMarkupForFacts(beforeText).replace(/\s+/g, "");
  const afterClean = stripMarkupForFacts(afterText).replace(/\s+/g, "");
  if (beforeClean.length === 0) {
    return afterClean.length === 0 ? 1 : 0;
  }
  return Number((afterClean.length / beforeClean.length).toFixed(4));
}

function setMissing(expectedList, actualList) {
  const actualSet = new Set(actualList);
  const missing = [];
  for (const req of expectedList) {
    if (!actualSet.has(req)) {
      missing.push(req);
    }
  }
  return Array.from(new Set(missing));
}

function missingProperNouns(origNouns, candNouns, candRaw) {
  const candNormSet = new Set(candNouns.map(normalizeProperNounKey));
  const candLower = candRaw.toLowerCase();
  const missing = [];
  for (const noun of origNouns) {
    const norm = normalizeProperNounKey(noun);
    if (candNouns.includes(noun) || candNormSet.has(norm) || candRaw.includes(noun)) {
      continue;
    }
    if (noun === "RAM" && /\bmemory\b/.test(candLower)) {
      continue;
    }
    missing.push(noun);
  }
  return Array.from(new Set(missing));
}

/**
 * Run the Kernel Baseline Fact Gate comparing `originalText` against `candidateText`.
 * When `checkFabrication` is true (used on automated LLM `suggestedReplacement`s), also blocks
 * newly injected URLs, inline code spans, or fabricated numbers absent from `originalText`.
 */
export function verifyBaselineFacts(
  originalText,
  candidateText,
  { checkFabrication = false, beforeUrls = [], afterUrls = [] } = {},
) {
  const orig = extractProtectedFacts(originalText);
  const cand = extractProtectedFacts(candidateText);
  const origRaw = stripMarkupForFacts(originalText);
  const candRaw = stripMarkupForFacts(candidateText);

  const reasons = [];

  const missingNums = setMissing(orig.numbers, cand.numbers);
  if (missingNums.length > 0) {
    reasons.push(`dropped number(s): ${missingNums.join(", ")}`);
  }

  const missingUnits = setMissing(orig.units, cand.units);
  if (missingUnits.length > 0) {
    reasons.push(`dropped unit/symbol(s): ${missingUnits.join(", ")}`);
  }

  const missingPairs = setMissing(orig.quantityUnitPairs || [], cand.quantityUnitPairs || []);
  if (missingPairs.length > 0 && missingNums.length === 0 && missingUnits.length === 0) {
    reasons.push(`changed quantity-unit pairing(s): ${missingPairs.join(", ")}`);
  }

  // Visible text can still contain the old address after a hyperlink changes.
  const missingUrls = new Set(setMissing(beforeUrls, afterUrls));
  const retainedUrls = new Set([...cand.urls, ...afterUrls]);
  for (const url of orig.urls) {
    if (!retainedUrls.has(url) && !hasBoundedToken(candRaw, url, "[A-Za-z0-9_./:?&#%=-]")) {
      missingUrls.add(url);
    }
  }
  if (missingUrls.size > 0) {
    reasons.push(`dropped URL(s): ${[...missingUrls].join(", ")}`);
  }

  const missingCode = orig.codeSpans.filter(
    (c) => !cand.codeSpans.includes(c) && !candRaw.includes(c),
  );
  if (missingCode.length > 0) {
    reasons.push(`dropped inline code: ${missingCode.map((c) => `\`${c}\``).join(", ")}`);
  }

  const missingSemvers = orig.semvers.filter(
    (sv) =>
      !cand.semvers.includes(sv) &&
      !cand.codeSpans.includes(sv) &&
      !(
        hasBoundedToken(candRaw, sv, "[A-Za-z0-9_+^~><-]") &&
        !new RegExp(`(?:>=|<=)${escapeRegExp(sv)}`).test(candRaw) &&
        !new RegExp(`${escapeRegExp(sv)}\\.\\d`).test(candRaw)
      ),
  );
  if (missingSemvers.length > 0) {
    reasons.push(`dropped semver(s): ${missingSemvers.join(", ")}`);
  }

  const missingPaths = orig.filePaths.filter(
    (fp) =>
      !cand.filePaths.includes(fp) &&
      !cand.codeSpans.includes(fp) &&
      !hasBoundedToken(candRaw, fp, "[A-Za-z0-9._/@+-]"),
  );
  if (missingPaths.length > 0) {
    reasons.push(`dropped file path(s): ${missingPaths.join(", ")}`);
  }

  const missingIdentifiers = orig.codeIdentifiers.filter(
    (id) =>
      !cand.codeIdentifiers.includes(id) &&
      !cand.codeSpans.includes(id) &&
      !hasBoundedToken(candRaw, id, "[A-Za-z0-9_]"),
  );
  if (missingIdentifiers.length > 0) {
    reasons.push(`dropped code identifier(s): ${missingIdentifiers.join(", ")}`);
  }

  const missingFlags = (orig.cliFlags || []).filter(
    (flag) =>
      !(cand.cliFlags || []).includes(flag) &&
      !cand.codeSpans.includes(flag) &&
      !hasBoundedToken(candRaw, flag, "[A-Za-z0-9_-]"),
  );
  if (missingFlags.length > 0) {
    reasons.push(`dropped CLI flag(s): ${missingFlags.join(", ")}`);
  }

  const missingIdSet = new Set(missingIdentifiers);
  const missingNouns = missingProperNouns(orig.properNouns, cand.properNouns, candRaw).filter(
    (n) => !missingIdSet.has(n),
  );
  if (missingNouns.length > 0) {
    reasons.push(`dropped proper noun/entity: ${missingNouns.join(", ")}`);
  }

  // Deterministic anti-injection / anti-fabrication check for automated replacements
  if (checkFabrication && candRaw.trim() !== "") {
    const fabricatedUrls = cand.urls.filter((u) => !orig.urls.includes(u) && !origRaw.includes(u));
    if (fabricatedUrls.length > 0) {
      reasons.push(`injected unverified URL(s): ${fabricatedUrls.join(", ")}`);
    }

    const fabricatedCode = cand.codeSpans.filter(
      (c) => !orig.codeSpans.includes(c) && !origRaw.includes(c),
    );
    if (fabricatedCode.length > 0) {
      reasons.push(`injected unverified inline code: ${fabricatedCode.map((c) => `\`${c}\``).join(", ")}`);
    }

    const fabricatedNums = setMissing(cand.numbers, orig.numbers);
    if (fabricatedNums.length > 0) {
      reasons.push(`fabricated number(s): ${fabricatedNums.join(", ")}`);
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    summary: reasons.join("; "),
    retentionRatio: computeRetentionRatio(originalText, candidateText),
  };
}

/**
 * Execute Step 5 Dual Post-LLM Fact Gate across all candidate items:
 * 1. Kernel Baseline Fact Gate (`verifyBaselineFacts`)
 * 2. Originating Pack Custom Gate (`pack.verifyFix(item, candidateText, doc)`)
 *
 * Items that fail either gate have `suggestedReplacement` cleared, `fixSafety` downgraded
 * to `"manual"`, and `verificationNote` attached.
 */
export async function applyDualFactGate(items, doc, activePacks) {
  const packMap = new Map(activePacks.map((p) => [p.name, p]));
  const gated = [];

  for (const item of items) {
    // Only gate items that propose an automatic/reviewable edit or deletion
    const hasReplacement = Boolean(item.suggestedReplacement && item.suggestedReplacement.trim() !== "");
    const isAutoDelete = item.actionType === "delete" && item.fixSafety !== "manual";
    if (!hasReplacement && !isAutoDelete) {
      gated.push(item);
      continue;
    }

    // Deterministic `defect` artifact deletions (chatbot wrappers & leaked tool citations) intentionally strip meta-wrappers
    if (
      item.kind === "defect" &&
      item.actionType === "delete" &&
      (item.ruleId.endsWith("/chatbot-artifact") || item.ruleId.endsWith("/chatbot-citation-leak"))
    ) {
      gated.push(item);
      continue;
    }

    const candidateText = hasReplacement ? item.suggestedReplacement : "";
    const baseline = verifyBaselineFacts(item.originalQuote, candidateText, {
      checkFabrication: hasReplacement,
    });

    if (!baseline.ok) {
      gated.push({
        ...item,
        suggestedReplacement: "",
        fixSafety: "manual",
        actionType: item.rewritePrompt ? "prompt" : item.actionType,
        verificationNote: `Fact Gate withheld replacement (${baseline.summary}).`,
        _factGateDowngraded: true,
        _factGateReasons: baseline.reasons,
      });
      continue;
    }

    const pack = packMap.get(item.pack);
    let customRejected = null;
    if (pack) {
      if (typeof pack.verifyFix === "function") {
        const res = pack.verifyFix(item, candidateText, doc);
        if (res && res.ok === false) customRejected = res;
      } else if (pack.hasScripts && typeof pack.loadScripts === "function") {
        const scriptModules = await pack.loadScripts();
        for (const sm of scriptModules) {
          if (typeof sm.verifyFix === "function") {
            const res = sm.verifyFix(item, candidateText, doc);
            if (res && res.ok === false) {
              customRejected = res;
              break;
            }
          }
        }
      }
    }

    if (customRejected) {
      gated.push({
        ...item,
        suggestedReplacement: "",
        fixSafety: "manual",
        actionType: item.rewritePrompt ? "prompt" : item.actionType,
        verificationNote: `Pack '${pack.name}' withheld replacement (${customRejected.reason || "failed custom verifyFix"}).`,
        _factGateDowngraded: true,
        _factGateReasons: ["pack_verify_fix"],
      });
      continue;
    }

    gated.push(item);
  }

  return gated;
}

const CLAUSE_STOP_WORDS = new Set([
  "the", "and", "for", "with", "had", "have", "has", "was", "were", "are", "been", "from", "into",
  "that", "this", "these", "those", "than", "then", "more", "less", "over", "under", "about",
  "cases", "case", "count", "total", "pct", "ms", "all", "both", "each", "only", "per",
  "while", "whereas", "when", "where", "which", "would", "could", "should", "also", "other",
]);

function extractClauseBindingsForFactGate(rawText) {
  const withoutUrls = String(rawText || "").replace(
    /\b(?:https?:\/\/|mailto:)[^\s)>\]"'\uff0c\u3002\uff1b\uff1a\uff01\uff1f\u3001]+/gi,
    " ",
  );
  const blocks = withoutUrls.split(
    /(?:\r?\n+|[\u3002\uff01\uff1f\uff1b;!?]+|(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|Inc|Ltd|vs|etc|e\.g|i\.e))\.(?=\s+|$))/gi,
  );
  const clauses = [];
  for (const b of blocks) {
    const trimmed = b.trim();
    if (!trimmed) continue;
    const nums = trimmed.match(/\d+(?:[.,]\d+)?%?/g) || [];
    if (nums.length >= 2 && !trimmed.includes("|")) {
      const subParts = trimmed.split(
        /(?:\s*[,\uff0c\u3001]\s*|\s+\b(?:and|while|whereas|but)\b\s+|(?:\u800c|\u5e76\u4e14|\u540c\u65f6|\u4ee5\u53ca))/i,
      );
      for (const sp of subParts) {
        const sTrim = sp.trim();
        if (sTrim) clauses.push(sTrim);
      }
    } else {
      clauses.push(trimmed);
    }
  }
  return clauses
    .map((c) => {
      const nums = new Set((c.match(/\d+(?:[.,]\d+)?%?/g) || []).map((n) => n.replace(/,/g, "")));
      if (nums.size === 0) return null;
      const tokens = new Set();
      for (const m of c.matchAll(/[A-Za-z][A-Za-z0-9_-]{1,}/g)) {
        const lw = m[0].toLowerCase();
        if (!CLAUSE_STOP_WORDS.has(lw)) tokens.add(lw);
      }
      for (const m of c.matchAll(/[\u4e00-\u9fff]{2,}/g)) {
        const seg = m[0];
        if (seg.length <= 6) tokens.add(seg);
        for (let i = 0; i <= seg.length - 2; i += 1) {
          tokens.add(seg.slice(i, i + 2));
        }
      }
      return { nums, tokens };
    })
    .filter(Boolean);
}

function detectSubjectBindingSwaps(sourceText, revisedText) {
  const origClauses = extractClauseBindingsForFactGate(sourceText);
  if (origClauses.length < 2) return [];
  const distinctSignatures = new Set(origClauses.map((c) => [...c.nums].sort().join(",")));
  if (distinctSignatures.size < 2) return [];

  const origByToken = new Map();
  for (const cl of origClauses) {
    for (const tok of cl.tokens) {
      let cur = origByToken.get(tok);
      if (!cur) {
        cur = { sigs: new Set(), nums: new Set() };
        origByToken.set(tok, cur);
      }
      cur.sigs.add([...cl.nums].sort().join(","));
      for (const n of cl.nums) cur.nums.add(n);
    }
  }

  const revClauses = extractClauseBindingsForFactGate(revisedText);
  const revNumsByToken = new Map();
  for (const cl of revClauses) {
    for (const tok of cl.tokens) {
      let s = revNumsByToken.get(tok);
      if (!s) {
        s = new Set();
        revNumsByToken.set(tok, s);
      }
      for (const n of cl.nums) s.add(n);
    }
  }

  const candidates = [];
  for (const [tok, info] of origByToken.entries()) {
    if (info.sigs.size !== 1) continue;
    const revNums = revNumsByToken.get(tok);
    if (!revNums || revNums.size === 0) continue;
    const lost = [...info.nums].filter((n) => !revNums.has(n));
    const gained = [...revNums].filter((n) => !info.nums.has(n));
    if (lost.length > 0 && gained.length > 0) {
      candidates.push({
        qualifier: tok,
        lostSet: new Set(lost),
        gainedSet: new Set(gained),
        expected: [...info.nums].join("/"),
        actual: [...revNums].join("/"),
      });
    }
  }

  // Require a reciprocal swap pair (`tokA` lost n1 & gained n2 while `tokB` lost n2 & gained n1)
  // so legitimate multi-clause merges or bullet splits never false-positive.
  const swaps = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const a = candidates[i];
    for (let j = i + 1; j < candidates.length; j += 1) {
      const b = candidates[j];
      const abMatch = [...a.lostSet].some((n1) => b.gainedSet.has(n1));
      const baMatch = [...b.lostSet].some((n2) => a.gainedSet.has(n2));
      if (abMatch && baMatch) {
        swaps.push({
          qualifier: `${a.qualifier} <-> ${b.qualifier}`,
          expected: `${a.qualifier}:${a.expected}, ${b.qualifier}:${b.expected}`,
          actual: `${a.qualifier}:${a.actual}, ${b.qualifier}:${b.actual}`,
        });
      }
    }
  }
  return swaps;
}

/**
 * Standalone revision verification used by `dislop verify <before> <after>` and local MCP `dislop_verify`.
 */
export function verifyDocumentRevision(beforeText, afterText, { beforeUrls, afterUrls } = {}) {
  const factCheck = verifyBaselineFacts(beforeText, afterText, { beforeUrls, afterUrls });
  const secondOrderSlopHits = [];

  const regressions = [
    {
      id: "introduced-negation-slogan",
      re: /\b(?:this )?(?:isn't|is not) (?:just|merely|simply)\b[\s\S]{1,60}\bit(?:'s| is)\b/i,
      beforeRe: /\b(?:isn't|is not) (?:just|merely|simply)\b/i,
      message: "Introduced a 'not just X — it's Y' slogan frame not present in original.",
    },
    {
      id: "introduced-zh-negation-slogan",
      re: /(?:\u8fd9)?(?:\u4e0d\u662f|\u5e76\u975e)(?:\u5355\u7eaf\u7684?|\u7b80\u5355\u7684?)?[^\uff0c\u3002\uff1b\n]{1,24}[\uff0c,]\s*\u800c\u662f[^\u3002\uff01\uff1f\n]{1,36}/,
      beforeRe: /(?:\u4e0d\u662f|\u5e76\u975e)[^\uff0c\u3002\uff1b\n]{1,24}[\uff0c,]\s*\u800c\u662f/,
      message: "Introduced an unprompted Chinese 'not X, but Y' slogan pivot.",
    },
    {
      id: "introduced-placeholder",
      re: /\[(?:TODO|TBD|FIXME|insert [^\]]+)\]/i,
      beforeRe: /\[(?:TODO|TBD|FIXME|insert [^\]]+)\]/i,
      message: "Introduced an unfilled bracketed placeholder into revised text.",
    },
  ];

  for (const rule of regressions) {
    if (rule.re.test(afterText) && !rule.beforeRe.test(beforeText)) {
      secondOrderSlopHits.push({ id: rule.id, message: rule.message });
    }
  }

  // Metric direction reversal guard (`from A to B` -> `from B to A`, `\u4ece A \u964d\u81f3 B` -> `\u4ece B \u5347\u81f3 A`)
  const normBefore = String(beforeText || "").replace(/,/g, "");
  const normAfter = String(afterText || "").replace(/,/g, "");
  const dirPairs = [];
  const enDirRe = /\bfrom\s+(\d+(?:\.\d+)?)\s*(?:%|ms|s|sec|mins?|hrs?|hours?|kb|mb|gb|x)?(?![A-Za-z0-9_])\s+to\s+(\d+(?:\.\d+)?)\s*(?:%|ms|s|sec|mins?|hrs?|hours?|kb|mb|gb|x)?(?![A-Za-z0-9_])/gi;
  let dm;
  while ((dm = enDirRe.exec(normBefore)) !== null) {
    if (dm[1] !== dm[2]) dirPairs.push({ fromVal: dm[1], toVal: dm[2], lang: "en" });
  }
  const zhDirRe = /\u4ece\s*(\d+(?:\.\d+)?)\s*(?:%|ms|s|\u6beb\u79d2|\u79d2|\u5206\u949f|\u5c0f\u65f6|\u500d)?[^\u3002\uff01\uff1f\n]{0,12}?(?:\u964d\u5230|\u964d\u81f3|\u5347\u5230|\u5347\u81f3|\u5230|\u81f3|\u53d8\u4e3a)\s*(\d+(?:\.\d+)?)/g;
  while ((dm = zhDirRe.exec(normBefore)) !== null) {
    if (dm[1] !== dm[2]) dirPairs.push({ fromVal: dm[1], toVal: dm[2], lang: "zh" });
  }
  for (const pair of dirPairs) {
    const escA = pair.fromVal.replace(/\./g, "\\.");
    const escB = pair.toVal.replace(/\./g, "\\.");
    const revRe =
      pair.lang === "en"
        ? new RegExp(`\\bfrom\\s+${escB}[^.\\n]{0,20}?\\bto\\s+${escA}(?:\\s*(?:%|ms|s|sec|mins?|hrs?|hours?|kb|mb|gb|x))?(?![A-Za-z0-9_])`, "i")
        : new RegExp(`\\u4ece\\s*${escB}[^\\u3002\\uff01\\uff1f\\n]{0,12}?(?:\\u964d\\u5230|\\u964d\\u81f3|\\u5347\\u5230|\\u5347\\u81f3|\\u5230|\\u81f3|\\u53d8\\u4e3a)\\s*${escA}`);
    if (revRe.test(normAfter)) {
      secondOrderSlopHits.push({
        id: "metric-direction-reversed",
        message: `Reversed metric direction from '${pair.fromVal} -> ${pair.toVal}' to '${pair.toVal} -> ${pair.fromVal}'.`,
      });
      break;
    }
  }

  // Hard negation / prohibition polarity flip guard
  const enNegClaim = String(beforeText || "").match(
    /\b([A-Za-z][A-Za-z0-9_-]{2,24}(?:\s+[A-Za-z0-9_-]{2,20}){0,2})\s+(?:does not|do not|cannot|can't|must not|never)\s+([a-z]{3,20})\b/i,
  );
  if (enNegClaim) {
    const subj = enNegClaim[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const verb = enNegClaim[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const flippedEn = new RegExp(`\\b${subj}\\s+${verb}s?\\b`, "i");
    const hasNegInAfter = /\b(?:not|never|no|zero|without|cannot|can't|won't|don't|doesn't|mustn't)\b/i.test(
      afterText,
    );
    if (flippedEn.test(afterText) && !hasNegInAfter) {
      secondOrderSlopHits.push({
        id: "polarity-negation-dropped",
        message: `Dropped mandatory negation around '${enNegClaim[1]} ... ${enNegClaim[2]}'.`,
      });
    }
  }

  const zhProhibClaim = String(beforeText || "").match(
    /(?:\u4e25\u7981|\u7981\u6b62|\u4e0d\u5f97|\u5207\u52ff|\u7edd\u4e0d|\u4e0d(?:\u4f1a|\u518d)?)([^\uff0c\u3002\uff1b\n]{0,12}?(?:\u4e0a\u4f20|\u5916\u53d1|\u8054\u7f51|\u5199\u5165|\u53d1\u9001|\u4fee\u6539|\u5220\u9664))/,
  );
  if (zhProhibClaim) {
    const action = zhProhibClaim[1].slice(-2);
    const hasZhNegAfter = /(?:\u4e25\u7981|\u7981\u6b62|\u4e0d\u5f97|\u5207\u52ff|\u7edd\u4e0d|\u4e0d|\u672a|\u96f6|\u65e0)/.test(
      afterText,
    );
    if (action && afterText.includes(action) && !hasZhNegAfter) {
      secondOrderSlopHits.push({
        id: "polarity-prohibition-dropped",
        message: "Dropped mandatory Chinese prohibition/negation marker from revised claim.",
      });
    }
  }

  // Verb / guarantee / bound polarity reversal checks
  const hadEnNoGuarantee = /\b(?:not\s+guaranteed|no\s+guarantee|does\s+not\s+guarantee|without\s+guarantee)\b/i.test(
    beforeText,
  );
  const afterHasEnNoGuarantee =
    /\b(?:not\s+guaranteed|no\s+guarantee|does\s+not\s+guarantee|never\s+guaranteed|without\s+guarantee)\b/i.test(
      afterText,
    );
  if (hadEnNoGuarantee && /\bguarantees?\b|\bguaranteed\b/i.test(afterText) && !afterHasEnNoGuarantee) {
    secondOrderSlopHits.push({
      id: "polarity-guarantee-flipped",
      message: "Flipped non-guarantee disclaimer into an unqualified guarantee.",
    });
  }

  const hadZhNoGuarantee = /(?:\u4e0d\u4fdd\u8bc1|\u65e0\u6cd5\u4fdd\u8bc1|\u5e76\u975e\u4fdd\u8bc1)/.test(
    beforeText,
  );
  const afterHasZhNoGuarantee = /(?:\u4e0d\u4fdd\u8bc1|\u65e0\u6cd5\u4fdd\u8bc1|\u5e76\u975e\u4fdd\u8bc1)/.test(
    afterText,
  );
  if (hadZhNoGuarantee && /(?:\u4fdd\u8bc1|\u786e\u4fdd)/.test(afterText) && !afterHasZhNoGuarantee) {
    secondOrderSlopHits.push({
      id: "polarity-zh-guarantee-flipped",
      message: "Flipped Chinese non-guarantee hedge into an unqualified guarantee.",
    });
  }

  // Subject-scoped trend polarity guard (`Revenue rose` -> `Revenue fell`, while allowing `Revenue rose. Expenses fell.`)
  const extractSubjectTrends = (text) => {
    const map = new Map();
    const enTrendRe =
      /\b([A-Za-z][A-Za-z0-9_-]{1,24})\s+(?:have\s+|has\s+)?(rose|increased|grew|gained|climbed|expanded|fell|decreased|dropped|declined|shrank|reduced)\b/gi;
    let tm;
    while ((tm = enTrendRe.exec(text)) !== null) {
      const subj = tm[1].toLowerCase();
      if (["that", "which", "they", "it", "this", "there"].includes(subj)) continue;
      const dir = /^(?:rose|increased|grew|gained|climbed|expanded)$/i.test(tm[2]) ? "up" : "down";
      if (!map.has(subj)) map.set(subj, new Set());
      map.get(subj).add(dir);
    }
    const zhTrendRe =
      /([\u4E00-\u9FFF]{2,12})(?:\u5927\u5e45|\u6301\u7eed|\u660e\u663e|\u6700\u591a|\u81f3\u5c11)?(\u4e0a\u5347|\u589e\u957f|\u589e\u52a0|\u5347\u9ad8|\u63d0\u5347|\u4e0a\u6da8|\u98d9\u5347|\u66b4\u6da8|\u4e0b\u964d|\u51cf\u5c11|\u964d\u4f4e|\u7f29\u51cf|\u7f29\u77ed|\u66b4\u8dcc|\u56de\u843d)/g;
    while ((tm = zhTrendRe.exec(text)) !== null) {
      const subj = tm[1];
      const dir =
        /^(?:\u4e0a\u5347|\u589e\u957f|\u589e\u52a0|\u5347\u9ad8|\u63d0\u5347|\u4e0a\u6da8|\u98d9\u5347|\u66b4\u6da8)$/.test(
          tm[2],
        )
          ? "up"
          : "down";
      if (!map.has(subj)) map.set(subj, new Set());
      map.get(subj).add(dir);
    }
    return map;
  };
  const beforeTrends = extractSubjectTrends(beforeText);
  const afterTrends = extractSubjectTrends(afterText);
  let subjectTrendFlipped = false;
  for (const [subj, dirs] of beforeTrends.entries()) {
    const afterDirs = afterTrends.get(subj);
    if (!afterDirs) continue;
    for (const d of dirs) {
      const opp = d === "up" ? "down" : "up";
      if (!dirs.has(opp) && afterDirs.has(opp)) {
        secondOrderSlopHits.push({
          id: /[\u4E00-\u9FFF]/.test(subj) ? "polarity-zh-trend-flipped" : "polarity-trend-flipped",
          message: `Flipped trend verb polarity for '${subj}' (${d} -> ${opp}).`,
        });
        subjectTrendFlipped = true;
        break;
      }
    }
    if (subjectTrendFlipped) break;
  }

  const polarityPairs = [
    {
      id: "polarity-permission-flipped",
      a: /\b(?:allows|permits|enables|supports)\b/i,
      b: /\b(?:prohibits|forbids|blocks|prevents|disallows)\b/i,
      message: "Flipped permission/prohibition verb polarity.",
    },
    {
      id: "bound-qualifier-flipped",
      a: /\b(?:up\s+to|at\s+most|no\s+more\s+than)\b/i,
      b: /\b(?:at\s+least|more\s+than|always)\b/i,
      message: "Flipped upper bound ('up to' / 'at most') into lower bound or unconditional quantifier.",
    },
    {
      id: "bound-zh-qualifier-flipped",
      a: /(?:\u4e0d\u8d85\u8fc7|\u6700\u591a)/,
      b: /(?:\u81f3\u5c11|\u8d85\u8fc7)/,
      message: "Flipped Chinese bound qualifier between upper and lower limits.",
    },
  ];
  for (const pp of polarityPairs) {
    if (pp.a.test(beforeText) && !pp.b.test(beforeText)) {
      if (pp.b.test(afterText)) {
        secondOrderSlopHits.push({ id: pp.id, message: pp.message });
      }
    } else if (pp.b.test(beforeText) && !pp.a.test(beforeText) && pp.a.test(afterText)) {
      secondOrderSlopHits.push({ id: pp.id, message: pp.message });
    }
  }

  // Dropped "up to X" / "at most X" / "at least X" upper/lower bound qualifier around preserved numbers
  const enBoundRe = /\b(up\s+to|at\s+most|no\s+more\s+than|at\s+least)\s+([$€¥£]?\d[\d.,]*(?:\s*%|\s*[a-zA-Z]{1,6})?)/gi;
  let bm;
  while ((bm = enBoundRe.exec(beforeText)) !== null) {
    const qual = bm[1].replace(/\s+/g, "\\s+");
    const val = bm[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const origNumPresent = new RegExp(val, "i").test(afterText);
    const qualStillPresent = new RegExp(`\\b${qual}\\s+${val}`, "i").test(afterText);
    if (origNumPresent && !qualStillPresent) {
      secondOrderSlopHits.push({
        id: "bound-qualifier-dropped",
        message: `Dropped bound qualifier '${bm[1]}' before '${bm[2]}' in revised text.`,
      });
    }
  }

  // Dropped Chinese bound qualifiers (`\u6700\u591a` / `\u81f3\u5c11` / `\u4e0d\u8d85\u8fc7` / `\u4e0d\u5c11\u4e8e`) before preserved numeric figures
  const zhBoundRe =
    /(\u6700\u591a|\u81f3\u5c11|\u4e0d\u8d85\u8fc7|\u4e0d\u5c11\u4e8e)([\u4e00-\u9fff]{0,4}\s*\d[\d.,]*(?:\s*(?:%|\u500d|\u4e07|\u4ebf|\u6beb\u79d2|\u79d2|\u5206\u949f|\u5c0f\u65f6|\u5929|ms|s|x))?)/g;
  while ((bm = zhBoundRe.exec(beforeText)) !== null) {
    const numMatch = bm[2].match(/\d[\d.,]*/);
    if (!numMatch) continue;
    const escapedNum = escapeRegExp(numMatch[0]);
    const origNumPresent = new RegExp(escapedNum).test(afterText);
    const qualStillPresent = new RegExp(
      `${escapeRegExp(bm[1])}[\\u4e00-\\u9fff]{0,6}\\s*${escapedNum}`,
    ).test(afterText);
    if (origNumPresent && !qualStillPresent) {
      secondOrderSlopHits.push({
        id: "bound-zh-qualifier-dropped",
        message: `Dropped Chinese bound qualifier '${bm[1]}' before '${bm[2].trim()}' in revised text.`,
      });
    }
  }

  // Dropped Chinese negation (`\u672a` / `\u6ca1\u6709` / `\u4e0d\u4f1a` / `\u4e0d\u518d` / `\u4e0d\u5f97` / `\u7981\u6b62` / `\u65e0\u6cd5` / `\u4e0d`) before a preserved verb
  const zhNegRe =
    /(\u672a|\u6ca1\u6709|\u4e0d\u4f1a|\u4e0d\u518d|\u4e0d\u5f97|\u7981\u6b62|\u65e0\u6cd5|\u4e0d)([\u4e00-\u9fff]{2,4})/g;
  const zhAnyNegPrefixRe =
    /(?:\u672a|\u6ca1\u6709|\u4e0d\u4f1a|\u4e0d\u518d|\u4e0d\u5f97|\u7981\u6b62|\u4e25\u7981|\u62d2\u7edd|\u52ff|\u65e0\u6cd5|\u4e0d|\u5e76\u975e|\u975e)$/;
  const zhRhetoricalNegExclusions = new Set([
    "\u4e0d\u662f",
    "\u4e0d\u4ec5",
    "\u4e0d\u53ea",
    "\u4e0d\u4f46",
    "\u4e0d\u8fc7",
    "\u4e0d\u8d85",
    "\u4e0d\u5c11",
    "\u4e0d\u4fdd",
    "\u672a\u6765",
  ]);
  let znm;
  while ((znm = zhNegRe.exec(beforeText)) !== null) {
    const neg = znm[1];
    const verb = znm[2];
    const pair2 = (neg + verb).slice(0, 2);
    if (zhRhetoricalNegExclusions.has(pair2)) continue;
    const stem = verb.slice(0, 2);
    const stemRe = new RegExp(escapeRegExp(stem), "g");
    let foundUnnegated = false;
    let foundNegated = false;
    let am;
    while ((am = stemRe.exec(afterText)) !== null) {
      const prefix = afterText.slice(Math.max(0, am.index - 4), am.index);
      if (zhAnyNegPrefixRe.test(prefix)) {
        foundNegated = true;
      } else {
        foundUnnegated = true;
      }
    }
    if (foundUnnegated && !foundNegated) {
      secondOrderSlopHits.push({
        id: "polarity-zh-negation-dropped",
        message: `Dropped Chinese negation '${neg}' before '${stem}' in revised text.`,
      });
      break;
    }
  }

  // Currency or percentage fabrication check in revised copy
  const moneyOrPctRe = /(?:[$€¥£]\s*\d[\d.,]*|\bHK\$\s*\d[\d.,]*|\b\d+(?:\.\d+)?%)/gi;
  const beforeMoneyOrPct = new Set(
    (String(beforeText || "").match(moneyOrPctRe) || []).map((t) => t.replace(/[,\s]+/g, "").toLowerCase()),
  );
  const afterMoneyOrPct = String(afterText || "").match(moneyOrPctRe) || [];
  for (const tok of afterMoneyOrPct) {
    const norm = tok.replace(/[,\s]+/g, "").toLowerCase();
    if (!beforeMoneyOrPct.has(norm)) {
      secondOrderSlopHits.push({
        id: "fabricated-currency-or-percent",
        message: `Introduced unanchored currency/percentage figure '${tok}' not found in original.`,
      });
    }
  }

  // Swapped Label: <value> row check (`Alpha: 10 ... Beta: 20` vs `Alpha: 20 ... Beta: 10`)
  const rowPairRe = /(?:^|[\n.;\u3002])\s*([A-Za-z0-9_\u4E00-\u9FFF][A-Za-z0-9_\s\u4E00-\u9FFF/()-]{1,30}?)\s*[:\uff1a]\s*([$€¥£]?\d[\d.,]*(?:\s*(?:%|ms|s|x|k|m|b))?)/gi;
  const beforePairs = new Map();
  let pm;
  while ((pm = rowPairRe.exec(beforeText)) !== null) {
    const key = pm[1].replace(/\s+/g, " ").trim().toLowerCase();
    const val = pm[2].replace(/[,\s]+/g, "").toLowerCase();
    if (!beforePairs.has(key)) beforePairs.set(key, new Set());
    beforePairs.get(key).add(val);
  }
  rowPairRe.lastIndex = 0;
  while ((pm = rowPairRe.exec(afterText)) !== null) {
    const key = pm[1].replace(/\s+/g, " ").trim().toLowerCase();
    const val = pm[2].replace(/[,\s]+/g, "").toLowerCase();
    const expected = beforePairs.get(key);
    if (expected && !expected.has(val)) {
      secondOrderSlopHits.push({
        id: "swapped-labeled-metric",
        message: `Metric value for '${pm[1].trim()}' changed from '${Array.from(expected).join("/")}' to '${pm[2]}'.`,
      });
    }
  }

  const subjectSwaps = detectSubjectBindingSwaps(beforeText, afterText);
  if (subjectSwaps.length > 0) {
    const firstSwap = subjectSwaps[0];
    secondOrderSlopHits.push({
      id: "swapped-subject-metric",
      message: `Swapped numeric binding around '${firstSwap.qualifier}' (expected ${firstSwap.expected}, got ${firstSwap.actual}).`,
    });
  }

  const beforeCleanLen = stripMarkupForFacts(beforeText).replace(/\s+/g, "").length;
  if (beforeCleanLen >= 400 && factCheck.retentionRatio < 0.25) {
    secondOrderSlopHits.push({
      id: "severe-prose-truncation",
      message: `Revised document retained only ${(factCheck.retentionRatio * 100).toFixed(1)}% of original text (${beforeCleanLen} chars).`,
    });
  }

  const ok = factCheck.ok && secondOrderSlopHits.length === 0;
  return {
    ok,
    droppedFacts: factCheck.reasons,
    regressions: secondOrderSlopHits,
    retentionRatio: factCheck.retentionRatio,
  };
}
