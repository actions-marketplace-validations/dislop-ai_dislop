import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DislopConfigError } from "./config.mjs";
import { validatePackPath } from "./pack-validator.mjs";
import {
  VALID_ACTION_TYPES,
  VALID_DEFECT_SEVERITIES,
  VALID_FIX_SAFETIES,
  VALID_SUGGESTION_PRIORITIES,
  definePack,
  definePackScripts,
} from "../sdk/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BUILTIN_PACKS_ROOT = path.resolve(__dirname, "..", "..", "packs");

export const PACK_CATEGORIES = Object.freeze(["core", "modality", "genre"]);

export function inferPackCategory(packName) {
  const parts = String(packName || "").split("/");
  if (parts.length >= 3 && PACK_CATEGORIES.includes(parts[1])) {
    return parts[1];
  }
  return "custom";
}

function parseInlineArray(raw) {
  const inner = raw.trim().replace(/^\[/, "").replace(/\]$/, "").trim();
  if (!inner) return [];
  return inner
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function unquoteYamlScalar(raw) {
  return String(raw || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

/**
 * Parse a Markdown prompt file (`prompts/*.md` or `<name>.pack.md`) into `{ meta, roleHint, rules }`.
 */
export function parseMarkdownPromptContent(markdownText, sourcePath = "rules.md") {
  const normalized = String(markdownText || "").replace(/\r\n/g, "\n");
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);

  let fmLines = [];
  let body = normalized.trim();
  if (fmMatch) {
    fmLines = fmMatch[1].split("\n");
    body = fmMatch[2].trim();
  }

  let name = path
    .basename(sourcePath)
    .replace(/\.pack\.md$/i, "")
    .replace(/\.md$/i, "");
  let version = "0.1.0";
  let description = "";
  let roleHint = "";
  let languages;
  let formats;
  let modalities;
  let genres;
  const frontmatterRules = [];

  let inRulesList = false;
  let currentRule = null;

  for (const rawLine of fmLines) {
    const line = rawLine.replace(/#.*$/, "").trimEnd();
    if (!line.trim()) continue;

    if (inRulesList) {
      const itemStart = line.match(/^\s*-\s+([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
      if (itemStart) {
        if (currentRule) frontmatterRules.push(currentRule);
        currentRule = { [itemStart[1]]: unquoteYamlScalar(itemStart[2]) };
        continue;
      }
      const itemProp = line.match(/^\s{2,}([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
      if (itemProp && currentRule) {
        currentRule[itemProp[1]] = unquoteYamlScalar(itemProp[2]);
        continue;
      }
      if (!/^\s/.test(line)) {
        if (currentRule) {
          frontmatterRules.push(currentRule);
          currentRule = null;
        }
        inRulesList = false;
      }
    }

    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const [, key, val] = kv;
    if (key === "rules" && !val.trim()) {
      inRulesList = true;
      continue;
    }
    if (key === "name" && val.trim()) name = unquoteYamlScalar(val);
    else if (key === "version" && val.trim()) version = unquoteYamlScalar(val);
    else if (key === "description" && val.trim()) description = unquoteYamlScalar(val);
    else if (key === "roleHint" && val.trim()) roleHint = unquoteYamlScalar(val);
    else if (key === "languages") languages = parseInlineArray(val);
    else if (key === "formats") formats = parseInlineArray(val);
    else if (key === "modalities") modalities = parseInlineArray(val);
    else if (key === "genres") genres = parseInlineArray(val);
  }
  if (currentRule) frontmatterRules.push(currentRule);

  const bodyMap = new Map();
  const bodyOrdered = [];
  const ruleLineRe = /^(?:\d+\.|[-*+])\s+\*\*([a-zA-Z0-9._-]+)\*\*\s*:\s*(.+)$/gm;
  let m;
  while ((m = ruleLineRe.exec(body)) !== null) {
    const id = m[1].trim();
    const instruction = m[2].trim();
    bodyMap.set(id, instruction);
    bodyOrdered.push({ id, instruction });
  }

  const compiledRules = [];
  if (frontmatterRules.length > 0) {
    for (const r of frontmatterRules) {
      const ruleId = r.id || r.ruleId;
      if (!ruleId) continue;
      const priority = VALID_SUGGESTION_PRIORITIES.includes(r.priority) ? r.priority : "moderate";
      const instruction = r.instruction || bodyMap.get(ruleId) || body;
      compiledRules.push({
        ruleId,
        defaultPriority: priority,
        instruction,
      });
    }
  } else if (bodyOrdered.length > 0) {
    for (const r of bodyOrdered) {
      compiledRules.push({
        ruleId: r.id,
        defaultPriority: "moderate",
        instruction: r.instruction,
      });
    }
  } else if (body) {
    compiledRules.push({
      ruleId: "general",
      defaultPriority: "moderate",
      instruction: body,
    });
  }

  return {
    meta: { name, version, description, languages, formats, modalities, genres },
    roleHint,
    rules: compiledRules,
  };
}

/**
 * Compile a standalone single-file `<name>.pack.md` into a Pack handle.
 */
export function compileMarkdownPack(markdownText, sourcePath = "custom.pack.md") {
  const normalized = String(markdownText || "").replace(/\r\n/g, "\n");
  if (!/^---\n[\s\S]*?\n---/.test(normalized)) {
    throw new Error(`Invalid Markdown Pack '${sourcePath}': missing YAML frontmatter block (--- ... ---)`);
  }
  const parsed = parseMarkdownPromptContent(normalized, sourcePath);
  const pack = definePack({
    name: parsed.meta.name,
    version: parsed.meta.version,
    description:
      parsed.meta.description || `Declarative Markdown Prompt Pack (${path.basename(sourcePath)})`,
    ...(parsed.meta.languages ? { languages: parsed.meta.languages } : {}),
    ...(parsed.meta.formats ? { formats: parsed.meta.formats } : {}),
    ...(parsed.meta.modalities ? { modalities: parsed.meta.modalities } : {}),
    ...(parsed.meta.genres ? { genres: parsed.meta.genres } : {}),
    resolvePrompt(doc) {
      return {
        ...(parsed.roleHint ? { roleHint: interpolateRoleHint(parsed.roleHint, doc) } : {}),
        rules: parsed.rules,
      };
    },
  });
  return wrapEagerPackAsLazyHandle(pack, { sourcePath });
}

/**
 * Interpolate lightweight document telemetry placeholders (`{{uiSummary}}`, `{{deckSummary}}`)
 * inside Markdown prompt `roleHint` strings so `prompts/*.md` stays 100% pure Markdown.
 */
export function interpolateRoleHint(template, doc) {
  if (!template || !template.includes("{{")) return template;
  return template
    .replace(/\{\{\s*uiSummary\s*\}\}/g, () => {
      const ui = doc?.artifacts?.uiSignals || {};
      return `UI telemetry: roundedLabels=${(ui.pillBadges || []).length}, gradients=${(ui.purplePinkGradients || []).length}, links=${(doc?.artifacts?.links || []).length}.`;
    })
    .replace(/\{\{\s*deckSummary\s*\}\}/g, () => {
      const slides = doc?.artifacts?.deckSignals?.slides || [];
      if (slides.length === 0) return "";
      return `Deck structure (${slides.length} slides): ${slides
        .slice(0, 15)
        .map((s) => `S${s.index}("${String(s.title || "").slice(0, 40)}", words=${s.wordCount}, bullets=${s.bulletCount})`)
        .join("; ")}.`;
    })
    .replace(/\{\{\s*slideCount\s*\}\}/g, () => {
      const c = doc?.artifacts?.deckSignals?.slideCount;
      return c ? String(c) : "0";
    })
    .trim();
}

function listFilesWithExt(dirPath, extRegex) {
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((e) => e.isFile() && extRegex.test(e.name))
    .map((e) => path.join(dirPath, e.name))
    .sort();
}

/**
 * Create a lazy stage-gated Pack Handle for a separated Pack directory:
 *   `<packDir>/pack.json`
 *   `<packDir>/scripts/*.mjs`   (imported ONLY when deterministic checks or verifyFix run)
 *   `<packDir>/prompts/*.md`    (read & compiled ONLY when an LLM route is active)
 */
export function createDirectoryPackHandle(packDir) {
  const manifestPath = path.join(packDir, "pack.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Pack directory '${packDir}' is missing pack.json`);
  }
  const rawManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const name = String(rawManifest.name || "").trim();
  if (!name) {
    throw new Error(`Invalid pack.json in '${packDir}': missing 'name'`);
  }

  const version = String(rawManifest.version || "1.0.0").trim();
  const description = String(rawManifest.description || "").trim();
  const languages = Array.isArray(rawManifest.languages)
    ? Object.freeze(rawManifest.languages.map((l) => String(l).trim().toLowerCase()).filter(Boolean))
    : null;
  const formats = Array.isArray(rawManifest.formats)
    ? Object.freeze(
        rawManifest.formats.map((f) => String(f).trim().toLowerCase().replace(/^\./, "")).filter(Boolean),
      )
    : null;
  const modalities = Array.isArray(rawManifest.modalities)
    ? Object.freeze(rawManifest.modalities.map((m) => String(m).trim().toLowerCase()).filter(Boolean))
    : null;
  const genres = Array.isArray(rawManifest.genres)
    ? Object.freeze(rawManifest.genres.map((g) => String(g).trim().toLowerCase()).filter(Boolean))
    : null;

  const scriptsDir = path.join(packDir, "scripts");
  const promptsDir = path.join(packDir, "prompts");

  const scriptFiles = listFilesWithExt(scriptsDir, /\.(?:mjs|js)$/i);
  const promptFiles = listFilesWithExt(promptsDir, /\.md$/i);

  const loadStats = {
    scriptsLoaded: false,
    promptsLoaded: false,
    scriptFileCount: scriptFiles.length,
    promptFileCount: promptFiles.length,
  };

  let cachedScriptsPromise = null;
  let cachedPromptsPromise = null;

  return Object.freeze({
    __dislopPack: true,
    __lazyPackHandle: true,
    packDir,
    sourcePath: packDir,
    name,
    category: inferPackCategory(name),
    version,
    description,
    languages,
    formats,
    modalities,
    genres,
    scriptFiles: Object.freeze([...scriptFiles]),
    promptFiles: Object.freeze([...promptFiles]),
    hasScripts: scriptFiles.length > 0,
    hasPrompts: promptFiles.length > 0,
    loadStats,

    async loadScripts() {
      if (scriptFiles.length === 0) return [];
      if (!cachedScriptsPromise) {
        cachedScriptsPromise = (async () => {
          const modules = [];
          for (const sf of scriptFiles) {
            const mod = await import(pathToFileURL(sf).href);
            const exported = mod.default || mod;
            const normalized = exported?.__dislopPackScripts
              ? exported
              : definePackScripts({
                  appliesTo: exported?.appliesTo || mod.appliesTo,
                  check: exported?.check || mod.check,
                  verifyFix: exported?.verifyFix || mod.verifyFix,
                });
            modules.push(normalized);
          }
          loadStats.scriptsLoaded = true;
          return modules;
        })();
      }
      return cachedScriptsPromise;
    },

    async loadPrompts() {
      if (promptFiles.length === 0) return [];
      if (!cachedPromptsPromise) {
        cachedPromptsPromise = (async () => {
          const parsedPrompts = promptFiles.map((pf) => {
            const raw = fs.readFileSync(pf, "utf8");
            return parseMarkdownPromptContent(raw, pf);
          });
          loadStats.promptsLoaded = true;
          return parsedPrompts;
        })();
      }
      return cachedPromptsPromise;
    },
  });
}

/**
 * Wrap an in-memory programmatic `definePack()` object in the same `LazyPackHandle` interface.
 */
export function wrapEagerPackAsLazyHandle(pack, { sourcePath = null } = {}) {
  if (pack?.__lazyPackHandle) return pack;
  const validated = pack?.__dislopPack ? pack : definePack(pack);

  const loadStats = {
    scriptsLoaded: false,
    promptsLoaded: false,
    scriptFileCount: validated.check || validated.verifyFix ? 1 : 0,
    promptFileCount: validated.resolvePrompt ? 1 : 0,
  };

  return Object.freeze({
    __dislopPack: true,
    __lazyPackHandle: true,
    sourcePath,
    name: validated.name,
    category: inferPackCategory(validated.name),
    version: validated.version,
    description: validated.description,
    languages: validated.languages,
    formats: validated.formats,
    modalities: validated.modalities,
    genres: validated.genres || null,
    scriptFiles: Object.freeze(sourcePath && (validated.check || validated.verifyFix) ? [sourcePath] : []),
    promptFiles: Object.freeze(sourcePath && validated.resolvePrompt ? [sourcePath] : []),
    appliesTo: validated.appliesTo || null,
    hasScripts: Boolean(validated.check || validated.verifyFix),
    hasPrompts: Boolean(validated.resolvePrompt),
    loadStats,

    async loadScripts() {
      loadStats.scriptsLoaded = true;
      if (!validated.check && !validated.verifyFix && !validated.appliesTo) return [];
      return [
        {
          appliesTo: validated.appliesTo || null,
          check: validated.check || null,
          verifyFix: validated.verifyFix || null,
        },
      ];
    },

    async loadPrompts(doc, ctx) {
      loadStats.promptsLoaded = true;
      if (typeof validated.resolvePrompt !== "function") return [];
      const res = validated.resolvePrompt(doc, ctx);
      if (!res || !Array.isArray(res.rules)) return [];
      return [{ roleHint: res.roleHint || "", rules: res.rules }];
    },
  });
}

function isSeparatedPackDirectory(dirPath) {
  return fs.existsSync(path.join(dirPath, "pack.json"));
}

/**
 * Recursively enumerate all built-in Packs under `packs/<scope-or-lang>/<category>/<name>/`
 * by reading directory markers (`pack.json`, `index.mjs`, or `pack.md`) only.
 */
export function listBuiltinPackIds(packsRoot = BUILTIN_PACKS_ROOT) {
  if (!fs.existsSync(packsRoot)) return [];
  const results = [];
  const walk = (dir, relParts) => {
    if (
      relParts.length > 0 &&
      (isSeparatedPackDirectory(dir) ||
        fs.existsSync(path.join(dir, "index.mjs")) ||
        fs.existsSync(path.join(dir, "pack.md")))
    ) {
      results.push(relParts.join("/"));
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      walk(path.join(dir, entry.name), [...relParts, entry.name]);
    }
  };
  walk(packsRoot, []);
  return results.sort();
}

async function loadFromFilesystemEntry(targetPath) {
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    if (isSeparatedPackDirectory(targetPath)) {
      return createDirectoryPackHandle(targetPath);
    }
    const candidates = ["index.mjs", "index.js", "pack.md"].map((f) => path.join(targetPath, f));
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) {
      throw new Error(`Pack directory '${targetPath}' is missing pack.json, index.mjs, or pack.md`);
    }
    return loadFromFilesystemEntry(found);
  }

  if (/\.md$/i.test(targetPath)) {
    return compileMarkdownPack(fs.readFileSync(targetPath, "utf8"), targetPath);
  }
  if (path.basename(targetPath) === "pack.json") {
    return createDirectoryPackHandle(path.dirname(targetPath));
  }

  const mod = await import(pathToFileURL(targetPath).href);
  const candidate = mod.default || mod.pack;
  if (!candidate || typeof candidate !== "object") {
    throw new Error(`Pack module '${targetPath}' does not export a default definePack() object`);
  }
  return wrapEagerPackAsLazyHandle(candidate, { sourcePath: targetPath });
}

/**
 * Resolve a single Pack specifier into a `LazyPackHandle` WITHOUT importing `scripts/` or reading `prompts/`
 * when the pack is a separated Pack directory (`pack.json`).
 */
export async function loadSinglePack(
  specifier,
  {
    docLanguage = "en",
    cwd = process.cwd(),
    packsRoot = BUILTIN_PACKS_ROOT,
    packOrigin = "cli",
    projectDir = null,
  } = {},
) {
  if (specifier && typeof specifier === "object") {
    return wrapEagerPackAsLazyHandle(specifier);
  }
  const raw = String(specifier || "").trim();
  if (!raw) {
    throw new Error("Empty Pack specifier");
  }

  const isUntrustedOrigin = packOrigin === "project" || packOrigin === "mcp";
  const looksLikePath =
    raw.startsWith("./") ||
    raw.startsWith("../") ||
    path.isAbsolute(raw) ||
    /\.(?:mjs|js|cjs|md|json)$/i.test(raw);
  if (looksLikePath) {
    const baseDir = projectDir || cwd;
    const abs = path.resolve(baseDir, raw);
    if (!fs.existsSync(abs)) {
      throw new Error(`Pack path not found: '${raw}' (resolved to '${abs}')`);
    }
    if (isUntrustedOrigin) {
      const realBase = fs.realpathSync(baseDir);
      const realTarget = fs.realpathSync(abs);
      const rel = path.relative(realBase, realTarget);
      if (rel.startsWith("..") || path.isAbsolute(rel)) {
        throw new DislopConfigError(
          `Pack path '${raw}' escapes project directory '${baseDir}' under untrusted origin '${packOrigin}'.`,
        );
      }
      const stat = fs.statSync(realTarget);
      if (stat.isFile() && !/\.md$/i.test(realTarget)) {
        throw new DislopConfigError(
          `Untrusted origin '${packOrigin}' cannot execute script pack '${raw}'. Only validated .pack.md files are permitted.`,
        );
      }
      const validation = validatePackPath(realTarget, { cwd: baseDir });
      if (!validation.ok) {
        throw new DislopConfigError(
          `Pack validation failed for '${raw}': ${validation.violations.map((v) => v.message).join("; ")}`,
        );
      }
      const loaded = await loadFromFilesystemEntry(realTarget);
      if (loaded.hasScripts) {
        throw new DislopConfigError(
          `Untrusted origin '${packOrigin}' cannot mount script-bearing pack '${raw}'.`,
        );
      }
      return loaded;
    }
    return loadFromFilesystemEntry(abs);
  }

  let normalizedId = raw;
  if (normalizedId.includes("\0") || normalizedId.includes("\\") || normalizedId.includes("..")) {
    throw new DislopConfigError(`Invalid Pack identifier '${raw}'`);
  }

  const builtinIds = new Set(listBuiltinPackIds(packsRoot));
  if (!builtinIds.has(normalizedId)) {
    const parts = normalizedId.split("/");
    if (parts.length === 1) {
      // Unscoped name (e.g., 'prose', 'tech-doc', 'web-ui') -> search categories under docLanguage then common
      for (const scope of [docLanguage, "common"]) {
        const hit = PACK_CATEGORIES.map((cat) => `${scope}/${cat}/${normalizedId}`).find((id) =>
          builtinIds.has(id),
        );
        if (hit) {
          normalizedId = hit;
          break;
        }
      }
    } else if (parts.length === 2 && PACK_CATEGORIES.includes(parts[0])) {
      // Category-qualified name (e.g., 'genre/tech-doc', 'core/prose')
      for (const scope of [docLanguage, "common"]) {
        const candidate = `${scope}/${normalizedId}`;
        if (builtinIds.has(candidate)) {
          normalizedId = candidate;
          break;
        }
      }
    }
  }

  if (builtinIds.has(normalizedId)) {
    const realPacksRoot = fs.realpathSync(packsRoot);
    const builtinDir = path.join(realPacksRoot, ...normalizedId.split("/"));
    if (fs.existsSync(builtinDir) && fs.statSync(builtinDir).isDirectory()) {
      const realBuiltinDir = fs.realpathSync(builtinDir);
      const rel = path.relative(realPacksRoot, realBuiltinDir);
      if (rel.startsWith("..") || path.isAbsolute(rel)) {
        throw new DislopConfigError(`Built-in pack '${normalizedId}' escapes packs root`);
      }
      return loadFromFilesystemEntry(realBuiltinDir);
    }
  }

  if (isUntrustedOrigin) {
    throw new DislopConfigError(
      `Untrusted origin '${packOrigin}' cannot resolve external npm pack '${raw}'. Built-in packs: ${listBuiltinPackIds(packsRoot).join(", ")}`,
    );
  }

  // Installed npm package fallback
  try {
    const req = createRequire(path.join(cwd, "package.json"));
    const pkgEntry = req.resolve(raw);
    const pkgDir = path.dirname(pkgEntry);
    if (isSeparatedPackDirectory(pkgDir)) {
      return createDirectoryPackHandle(pkgDir);
    }
    return loadFromFilesystemEntry(pkgEntry);
  } catch {
    throw new Error(
      `Unknown Pack '${raw}'. Built-in packs: ${listBuiltinPackIds(packsRoot).join(", ")}`,
    );
  }
}

function builtinPackExists(packsRoot, id) {
  const dir = path.join(packsRoot, ...id.split("/"));
  return (
    isSeparatedPackDirectory(dir) ||
    fs.existsSync(path.join(dir, "index.mjs")) ||
    fs.existsSync(path.join(dir, "pack.md"))
  );
}

function normalizeAxisList(values) {
  if (!values) return [];
  const arr = Array.isArray(values) ? values : [values];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    for (const part of String(item || "").split(",")) {
      const clean = part.trim().toLowerCase();
      if (!clean || clean === "auto" || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Determine default Pack specifiers for a `DocumentModel` from resolved
 * `(languages, modalities, genres)` axes when no custom `--pack` was given.
 */
export function defaultPackSpecifiersForDoc(doc, packsRootOrOptions = BUILTIN_PACKS_ROOT) {
  const opts =
    typeof packsRootOrOptions === "string"
      ? { packsRoot: packsRootOrOptions }
      : packsRootOrOptions || {};
  const packsRoot = opts.packsRoot || BUILTIN_PACKS_ROOT;

  const langs = normalizeAxisList(opts.languages);
  const effectiveLangs = langs.length > 0 ? langs : [doc.language === "zh" ? "zh" : "en"];

  const mods = normalizeAxisList(opts.modalities);
  const effectiveMods = mods.length > 0 ? mods : [doc.modality || "prose"];

  const effectiveGenres = normalizeAxisList(opts.genres);
  const hasSegments = (doc.segments || []).length > 0;

  const specs = [];
  const seen = new Set();
  const pushIfBuiltinExists = (id) => {
    if (!seen.has(id) && builtinPackExists(packsRoot, id)) {
      seen.add(id);
      specs.push(id);
    }
  };

  pushIfBuiltinExists("common/core/artifact-qa");
  if (hasSegments) {
    for (const lang of effectiveLangs) {
      pushIfBuiltinExists(`${lang}/core/artifact-qa`);
    }
  }

  for (const mod of effectiveMods) {
    pushIfBuiltinExists(`common/modality/${mod}`);
    if (hasSegments) {
      for (const lang of effectiveLangs) {
        pushIfBuiltinExists(`${lang}/modality/${mod}`);
      }
    }
  }

  if (hasSegments) {
    for (const lang of effectiveLangs) {
      pushIfBuiltinExists(`${lang}/core/prose`);
    }
  }

  for (const gen of effectiveGenres) {
    pushIfBuiltinExists(`common/genre/${gen}`);
    if (hasSegments) {
      for (const lang of effectiveLangs) {
        pushIfBuiltinExists(`${lang}/genre/${gen}`);
      }
    }
  }

  return specs;
}

function expandScenarioShorthands(rawSpecs, docLanguages, packsRoot, defaultOrigin = "cli") {
  const langs = normalizeAxisList(docLanguages);
  const effectiveLangs = langs.length > 0 ? langs : ["en"];
  const expanded = [];

  for (const entry of rawSpecs) {
    const isWrapped = entry && typeof entry === "object" && typeof entry.spec === "string";
    const specVal = isWrapped ? entry.spec : entry;
    const itemOrigin = isWrapped && entry.origin ? entry.origin : defaultOrigin;

    if (typeof specVal !== "string") {
      expanded.push({ spec: specVal, origin: itemOrigin, explicit: true });
      continue;
    }
    const trimmed = specVal.trim();
    const looksLikePath =
      trimmed.startsWith("./") ||
      trimmed.startsWith("../") ||
      path.isAbsolute(trimmed) ||
      /\.(?:mjs|js|cjs|md|json)$/i.test(trimmed);

    if (looksLikePath) {
      expanded.push({ spec: trimmed, origin: itemOrigin, explicit: true });
      continue;
    }

    const parts = trimmed.split("/");
    if (parts.length >= 3) {
      expanded.push({ spec: trimmed, origin: itemOrigin, explicit: true });
      continue;
    }

    const matches = [];
    if (parts.length === 2 && PACK_CATEGORIES.includes(parts[0])) {
      const commonId = `common/${trimmed}`;
      if (builtinPackExists(packsRoot, commonId)) matches.push(commonId);
      for (const lang of effectiveLangs) {
        const langId = `${lang}/${trimmed}`;
        if (builtinPackExists(packsRoot, langId)) matches.push(langId);
      }
    } else if (parts.length === 1) {
      for (const cat of PACK_CATEGORIES) {
        const commonId = `common/${cat}/${trimmed}`;
        if (builtinPackExists(packsRoot, commonId)) matches.push(commonId);
        for (const lang of effectiveLangs) {
          const langId = `${lang}/${cat}/${trimmed}`;
          if (builtinPackExists(packsRoot, langId)) matches.push(langId);
        }
      }
    }

    if (matches.length > 0) {
      for (const m of matches) {
        expanded.push({ spec: m, origin: itemOrigin, explicit: true });
      }
    } else {
      expanded.push({ spec: trimmed, origin: itemOrigin, explicit: true });
    }
  }
  return expanded;
}

export function packMetadataAppliesToDoc(pack, doc, options = {}) {
  const activeLangs = normalizeAxisList(options.languages);
  const effectiveLangs = activeLangs.length > 0 ? activeLangs : [doc.language];

  const activeMods = normalizeAxisList(options.modalities);
  const effectiveMods = activeMods.length > 0 ? activeMods : [doc.modality];

  const activeGenres = normalizeAxisList(options.genres);
  const explicitModalities = Boolean(options.explicitModalities);
  const explicitPack = Boolean(options.explicitPack);

  if (
    pack.languages &&
    pack.languages.length > 0 &&
    !effectiveLangs.some((l) => pack.languages.includes(l))
  ) {
    return false;
  }

  const modalityMatched =
    pack.modalities &&
    pack.modalities.length > 0 &&
    effectiveMods.some((m) => pack.modalities.includes(m));

  if (pack.modalities && pack.modalities.length > 0 && !modalityMatched) {
    return false;
  }

  if (pack.formats && pack.formats.length > 0) {
    const bypassFormatForExplicitModality = explicitModalities && modalityMatched;
    if (!bypassFormatForExplicitModality && !pack.formats.includes(doc.format)) {
      return false;
    }
  }

  if (pack.genres && pack.genres.length > 0 && !explicitPack) {
    if (!activeGenres.some((g) => pack.genres.includes(g))) {
      return false;
    }
  }

  if (typeof pack.appliesTo === "function") {
    return Boolean(pack.appliesTo(doc));
  }
  return true;
}

/**
 * Resolve and filter active Packs for `doc` using `pack.json` metadata ONLY
 * (zero `scripts/` imports and zero `prompts/` reads during admission!).
 */
export async function resolveActivePacks(
  doc,
  {
    packSpecifiers = null,
    extraPackSpecifiers = null,
    languages = null,
    modalities = null,
    genres = null,
    explicitModalities = false,
    cwd = process.cwd(),
    packsRoot = BUILTIN_PACKS_ROOT,
    packOrigin = "cli",
    projectDir = null,
  } = {},
) {
  const effectiveLangs = normalizeAxisList(languages);
  const resolvedLangs = effectiveLangs.length > 0 ? effectiveLangs : [doc.language];
  const effectiveMods = normalizeAxisList(modalities);
  const resolvedMods = effectiveMods.length > 0 ? effectiveMods : [doc.modality];
  const resolvedGenres = normalizeAxisList(genres);

  const defaultSpecs = defaultPackSpecifiersForDoc(doc, {
    packsRoot,
    languages: resolvedLangs,
    modalities: resolvedMods,
    genres: resolvedGenres,
  });

  let requested =
    packSpecifiers && packSpecifiers.length > 0
      ? expandScenarioShorthands(packSpecifiers, resolvedLangs, packsRoot, packOrigin)
      : defaultSpecs.map((spec) => ({ spec, origin: "default", explicit: false }));

  if (packOrigin !== "cli" && packSpecifiers && packSpecifiers.length > 0) {
    const qaDefaults = defaultSpecs.filter((s) => s.endsWith("/core/artifact-qa"));
    const missingQa = qaDefaults
      .filter((s) => !requested.some((r) => r.spec === s))
      .map((spec) => ({ spec, origin: "default", explicit: false }));
    if (missingQa.length > 0) {
      requested = [...missingQa, ...requested];
    }
  }
  if (extraPackSpecifiers && extraPackSpecifiers.length > 0) {
    requested = [
      ...requested,
      ...expandScenarioShorthands(extraPackSpecifiers, resolvedLangs, packsRoot, packOrigin),
    ];
  }

  const loaded = [];
  const seenNames = new Set();
  for (const item of requested) {
    const pack = await loadSinglePack(item.spec, {
      docLanguage: resolvedLangs[0] || doc.language,
      cwd,
      packsRoot,
      packOrigin: item.origin,
      projectDir,
    });
    if (seenNames.has(pack.name)) continue;
    seenNames.add(pack.name);
    if (
      packMetadataAppliesToDoc(pack, doc, {
        languages: resolvedLangs,
        modalities: resolvedMods,
        genres: resolvedGenres,
        explicitModalities,
        explicitPack: Boolean(item.explicit),
      })
    ) {
      loaded.push(pack);
    }
  }
  return loaded;
}

/**
 * Inspect full metadata, script hook summary, and compiled prompt rules for `dislop packs show`.
 */
export async function inspectPackDetails(
  specifier,
  { cwd = process.cwd(), packsRoot = BUILTIN_PACKS_ROOT } = {},
) {
  const pack = await loadSinglePack(specifier, {
    cwd,
    packsRoot,
    packOrigin: "cli",
  });

  const hooks = [];
  if (pack.hasScripts) {
    const modules = await pack.loadScripts();
    const seenHooks = new Set();
    for (const m of modules) {
      for (const hookName of ["appliesTo", "check", "verifyFix"]) {
        if (typeof m?.[hookName] === "function" && !seenHooks.has(hookName)) {
          seenHooks.add(hookName);
          hooks.push(hookName);
        }
      }
    }
  }

  const roleHints = [];
  const promptRules = [];
  if (pack.hasPrompts) {
    const entries = await pack.loadPrompts(
      { filePath: "sample.md", format: "md", modality: "prose", language: pack.languages?.[0] || "en", segments: [], artifacts: {} },
      { diagnosticLang: pack.languages?.[0] || "en", cwd },
    );
    for (const entry of entries || []) {
      if (entry?.roleHint) roleHints.push(entry.roleHint);
      for (const r of entry?.rules || []) {
        promptRules.push({
          ruleId: qualifyRuleId(pack.name, r.ruleId),
          priority: r.defaultPriority || "moderate",
          instruction: r.instruction || "",
        });
      }
    }
  }

  return {
    name: pack.name,
    category: pack.category || inferPackCategory(pack.name),
    version: pack.version,
    description: pack.description,
    sourcePath: pack.sourcePath || pack.packDir || null,
    languages: pack.languages ? [...pack.languages] : ["all"],
    modalities: pack.modalities ? [...pack.modalities] : ["all"],
    genres: pack.genres ? [...pack.genres] : ["all"],
    formats: pack.formats ? [...pack.formats] : ["all"],
    hasScripts: Boolean(pack.hasScripts),
    hasPrompts: Boolean(pack.hasPrompts),
    scriptFiles: pack.scriptFiles ? pack.scriptFiles.map((f) => path.relative(cwd, f)) : [],
    promptFiles: pack.promptFiles ? pack.promptFiles.map((f) => path.relative(cwd, f)) : [],
    scriptHooks: hooks,
    roleHints,
    promptRules,
  };
}

export function qualifyRuleId(packName, ruleId) {
  const cleanRule = String(ruleId || "rule").trim();
  if (cleanRule.startsWith(`${packName}/`)) return cleanRule;
  return `${packName}/${cleanRule}`;
}

/**
 * Lazily import `scripts/` ONLY for admitted Packs that declare `hasScripts`,
 * and execute `check(doc, ctx)` in parallel. Never touches `prompts/`.
 */
export async function runDeterministicPackChecks(
  doc,
  activePacks,
  { diagnosticLang = doc.language, cwd = process.cwd() } = {},
) {
  const items = [];

  await Promise.all(
    activePacks.map(async (pack) => {
      if (!pack.hasScripts) return;
      const scriptModules = await pack.loadScripts();
      if (scriptModules.length === 0) return;

      const localItems = [];
      const ctx = Object.freeze({
        diagnosticLang,
        cwd,
        reportDefect(input) {
          if (!input || typeof input !== "object") return;
          const severity = VALID_DEFECT_SEVERITIES.includes(input.severity) ? input.severity : "error";
          const fixSafety = VALID_FIX_SAFETIES.includes(input.fixSafety) ? input.fixSafety : "manual";
          const suggestedReplacement = String(input.suggestedReplacement ?? "");
          const actionType = VALID_ACTION_TYPES.includes(input.actionType)
            ? input.actionType
            : fixSafety !== "manual" && suggestedReplacement === ""
              ? "delete"
              : suggestedReplacement
                ? "replace"
                : "prompt";

          const seg = input.targetId ? doc.segments.find((s) => s.id === input.targetId) : null;
          localItems.push({
            kind: "defect",
            pack: pack.name,
            ruleId: qualifyRuleId(pack.name, input.ruleId),
            targetId: input.targetId || null,
            ...(input.line ?? seg?.line ? { line: input.line ?? seg?.line } : {}),
            severity,
            fixSafety,
            actionType,
            originalQuote: String(input.originalQuote ?? seg?.text ?? ""),
            suggestedReplacement,
            reason: String(input.reason || "Objective artifact defect."),
            ...(input.rewritePrompt ? { rewritePrompt: String(input.rewritePrompt) } : {}),
            ...(input.locator ? { _locator: input.locator } : {}),
          });
        },
        reportSuggestion(input) {
          if (!input || typeof input !== "object") return;
          const priority = VALID_SUGGESTION_PRIORITIES.includes(input.priority)
            ? input.priority
            : "moderate";
          const fixSafety = VALID_FIX_SAFETIES.includes(input.fixSafety) ? input.fixSafety : "review";
          const suggestedReplacement = String(input.suggestedReplacement ?? "");
          const actionType = VALID_ACTION_TYPES.includes(input.actionType)
            ? input.actionType
            : fixSafety !== "manual" && suggestedReplacement === ""
              ? "delete"
              : suggestedReplacement
                ? "replace"
                : "prompt";

          const seg = input.targetId ? doc.segments.find((s) => s.id === input.targetId) : null;
          localItems.push({
            kind: "suggestion",
            pack: pack.name,
            ruleId: qualifyRuleId(pack.name, input.ruleId),
            targetId: input.targetId || null,
            ...(input.line ?? seg?.line ? { line: input.line ?? seg?.line } : {}),
            priority,
            fixSafety,
            actionType,
            originalQuote: String(input.originalQuote ?? seg?.text ?? ""),
            suggestedReplacement,
            reason: String(input.reason || "Editorial improvement suggestion."),
            ...(input.rewritePrompt ? { rewritePrompt: String(input.rewritePrompt) } : {}),
            ...(input.locator ? { _locator: input.locator } : {}),
          });
        },
      });

      for (const sm of scriptModules) {
        if (typeof sm.appliesTo === "function" && !sm.appliesTo(doc)) continue;
        if (typeof sm.check === "function") {
          await sm.check(doc, ctx);
        }
      }
      items.push(...localItems);
    }),
  );

  return items;
}
