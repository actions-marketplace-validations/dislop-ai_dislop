import path from "node:path";
import { DISLOP_VERSION } from "../../kernel/version.mjs";
import { extractStructuredJson } from "../json-extract.mjs";
import { isLoopbackHostname } from "../privacy-gate.mjs";

export const DEFAULT_CLOUD_REVIEW_URL = "https://dislop.com/api/v1/review";

export function validateCloudEndpointUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || ""));
  } catch {
    throw new Error(`Invalid Official Cloud endpoint URL: ${rawUrl}`);
  }
  const isLocal = isLoopbackHostname(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && isLocal)) {
    throw new Error(`Official Cloud endpoint must use https:// (got ${u.protocol}).`);
  }
  if (u.username || u.password) {
    throw new Error("Official Cloud endpoint must not include embedded credentials.");
  }
  return u;
}

/**
 * Tier 1 Official Cloud adapter (`POST https://dislop.com/api/v1/review`).
 */
export async function invokeCloudProvider({
  credentials,
  payload,
  doc,
  promptRules,
  meta = {},
  timeoutMs = 45000,
  fetchImpl = globalThis.fetch,
  env = process.env,
}) {
  const savedEndpoint = credentials?.endpoint || DEFAULT_CLOUD_REVIEW_URL;
  const endpoint = env.DISLOP_CLOUD_URL || savedEndpoint;
  const parsedEndpoint = validateCloudEndpointUrl(endpoint);
  // Always bind stored Bearer credentials strictly to their saved origin (defaulting legacy token-only creds to DEFAULT_CLOUD_REVIEW_URL)
  if (env.DISLOP_CLOUD_URL) {
    const parsedSaved = validateCloudEndpointUrl(savedEndpoint);
    if (parsedEndpoint.origin !== parsedSaved.origin) {
      const err = new Error(
        `DISLOP_CLOUD_URL origin (${parsedEndpoint.origin}) does not match saved credential origin (${parsedSaved.origin}). Re-run 'dislop login --endpoint <url>' for a different origin.`,
      );
      err.authError = true;
      throw err;
    }
  }
  const token = credentials?.accessToken || credentials?.token || credentials?.apiKey;
  if (!token) {
    const err = new Error("Missing Official Cloud token in credentials.json. Run 'dislop login'.");
    err.authError = true;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const structuredSegments = Array.isArray(doc?.segments)
    ? doc.segments.map((s) => ({
        id: s.id,
        ...(s.paragraphId ? { paragraphId: s.paragraphId } : {}),
        ...(Number.isInteger(s.line) && s.line > 0 ? { line: s.line } : {}),
        ...(typeof s.kind === "string" && s.kind ? { kind: s.kind } : {}),
        text: s.text,
      }))
    : undefined;

  const docLangs =
    Array.isArray(meta?.docLang) && meta.docLang.length > 0
      ? meta.docLang
      : Array.isArray(doc?.languages) && doc.languages.length > 0
        ? doc.languages
        : [doc?.language || "en"];

  const canonicalModality =
    Array.isArray(meta?.modality) && meta.modality.length > 0
      ? meta.modality
      : doc?.modality || doc?.format || "md";

  try {
    const res = await fetchImpl(parsedEndpoint.toString(), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "User-Agent": `dislop-cli/${DISLOP_VERSION}`,
      },
      body: JSON.stringify({
        schema: "dislop.review-request/1",
        text: Array.isArray(doc?.segments)
          ? doc.segments.map((s) => s.text).join("\n\n")
          : String(payload?.userPrompt || ""),
        ...(structuredSegments && structuredSegments.length > 0 ? { segments: structuredSegments } : {}),
        ...(Array.isArray(meta?.readonlyContext) && meta.readonlyContext.length > 0
          ? { readonlyContext: meta.readonlyContext }
          : Array.isArray(payload?.readonlyContext) && payload.readonlyContext.length > 0
            ? { readonlyContext: payload.readonlyContext }
            : {}),
        file: path.basename(doc?.filePath || "document"),
        format: doc?.format || "md",
        modality: canonicalModality,
        language: doc?.language || docLangs[0] || "en",
        docLang: docLangs,
        ...(meta?.reportLang ? { reportLang: meta.reportLang } : {}),
        ...(Array.isArray(meta?.genre) && meta.genre.length > 0 ? { genre: meta.genre } : {}),
        ...(Array.isArray(meta?.packs) && meta.packs.length > 0 ? { packs: meta.packs } : {}),
        ...(meta?.voiceProfile ? { voiceProfile: meta.voiceProfile } : {}),
        ...(meta?.globalToneAnchor ? { globalToneAnchor: meta.globalToneAnchor } : {}),
        systemPrompt: payload.systemPrompt,
        userPrompt: payload.userPrompt,
        rules: promptRules,
      }),
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      const err = new Error(`Official Cloud authentication failed (HTTP ${res.status}). Run 'dislop login'.`);
      err.authError = true;
      throw err;
    }
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      throw new Error(`Official Cloud request failed (HTTP ${res.status}): ${bodyText.slice(0, 240)}`);
    }

    const data = await res.json();
    if (data && typeof data === "object" && Array.isArray(data.items)) {
      return data;
    }
    if (data && typeof data === "object" && Array.isArray(data.findings)) {
      return adaptLegacyCloudFindings(data, doc, promptRules);
    }
    if (typeof data?.content === "string") {
      return extractStructuredJson(data.content);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function adaptLegacyCloudFindings(data, doc, promptRules = []) {
  const proseFallbackRule =
    promptRules.find((r) => r.ruleId.endsWith("/stealth-vapor"))?.ruleId ||
    promptRules[0]?.ruleId ||
    `${doc.language || "en"}/core/prose/stealth-vapor`;
  const mountedByFull = new Map(promptRules.map((r) => [r.ruleId, r.ruleId]));
  const mountedByBare = new Map();
  for (const r of promptRules) {
    const bare = r.ruleId.split("/").pop();
    if (!mountedByBare.has(bare)) mountedByBare.set(bare, r.ruleId);
  }

  const items = [];
  for (const f of data.findings || []) {
    if (!f || typeof f !== "object") continue;
    const rawQuote = String(f.anchor?.quote || f.revision?.find || "").trim();
    const seg =
      (rawQuote && doc.segments.find((s) => s.text.includes(rawQuote))) ||
      (rawQuote && doc.segments.find((s) => rawQuote.includes(s.text))) ||
      null;
    if (!seg) continue;

    const quote = seg.text.includes(rawQuote) ? rawQuote : seg.text;
    const bareId = f.ruleId ? String(f.ruleId).split("/").pop() : "";
    const ruleId =
      mountedByFull.get(f.ruleId) || mountedByBare.get(bareId) || proseFallbackRule;
    const priority = f.severity === "error" ? "strong" : f.severity === "warning" ? "moderate" : "hint";
    const rev = f.revision || {};

    let actionType = "prompt";
    let fixSafety = "manual";
    let suggestedReplacement = "";
    let rewritePrompt = String(rev.instruction || rev.question || f.why || "").trim();
    if (rev.kind === "edit") {
      const rep = String(rev.replace ?? "");
      actionType = rep === "" ? "delete" : "replace";
      fixSafety = "review";
      suggestedReplacement = rep;
      rewritePrompt = "";
    }

    items.push({
      ruleId,
      targetId: seg.id,
      priority,
      fixSafety,
      actionType,
      originalQuote: quote,
      suggestedReplacement,
      reason: String(f.why || "").trim() || "Editorial issue flagged by Official Cloud.",
      rewritePrompt,
    });
  }

  return {
    documentToneAnchor: String(data?.llmReview?.summary || "").trim(),
    items,
  };
}
