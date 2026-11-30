import path from "node:path";
import {
  DislopConfigError,
  normalizeDocLangValue,
  normalizeGenreValue,
  normalizeModalityValue,
} from "../kernel/config.mjs";
import {
  PACK_CATEGORIES,
  inspectPackDetails,
  listBuiltinPackIds,
  loadSinglePack,
} from "../kernel/pack-loader.mjs";
import { validatePackPath } from "../kernel/pack-validator.mjs";

const VALID_LIST_CATEGORIES = new Set([...PACK_CATEGORIES, "custom"]);

/**
 * `dislop packs [list | show <id|path> | lint <path>] [--doc-lang ...] [--modality ...] [--genre ...] [--category ...] [--json]`
 */
export async function runPacksCommand(positionals = [], flags = {}, io = {}) {
  const { cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = io;
  const subcommand = (positionals[0] || "list").trim();

  if (subcommand === "lint" || subcommand === "validate") {
    const target = positionals[1];
    if (!target) {
      throw new DislopConfigError("Usage: dislop packs lint <pack-dir|file.pack.md>");
    }
    const result = validatePackPath(target, { cwd });
    if (!result.exists) {
      throw new DislopConfigError(`Pack path does not exist: ${target}`);
    }
    if (flags.json || flags.format === "json") {
      stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else if (result.ok) {
      const relTarget = path.relative(cwd, result.targetPath) || ".";
      stdout.write(
        `OK ${relTarget}: ${result.checkedFiles} file(s) validated with 0 violations.\n`,
      );
    } else {
      for (const v of result.violations) {
        const rel = path.relative(cwd, v.file) || v.file;
        const loc = v.line ? `:${v.line}` : "";
        stderr.write(`FAIL [${v.ruleId}] ${rel}${loc}: ${v.message}\n`);
      }
    }
    return result.ok ? 0 : 1;
  }

  if (subcommand === "show" || subcommand === "info") {
    const target = positionals[1];
    if (!target) {
      throw new DislopConfigError("Usage: dislop packs show <pack-id|path> [--json]");
    }
    let detail;
    try {
      detail = await inspectPackDetails(target, { cwd });
    } catch (err) {
      throw new DislopConfigError(err.message);
    }

    if (flags.json || flags.format === "json") {
      stdout.write(`${JSON.stringify(detail, null, 2)}\n`);
      return 0;
    }

    stdout.write(`${detail.name} (v${detail.version}) [${detail.category}]\n`);
    if (detail.description) {
      stdout.write(`  Description : ${detail.description}\n`);
    }
    if (detail.sourcePath) {
      stdout.write(`  Location    : ${path.relative(cwd, detail.sourcePath) || "."}\n`);
    }
    stdout.write(`  Languages   : ${detail.languages.join(", ")}\n`);
    stdout.write(`  Modalities  : ${detail.modalities.join(", ")}\n`);
    stdout.write(`  Genres      : ${detail.genres.join(", ")}\n`);
    stdout.write(`  Formats     : ${detail.formats.join(", ")}\n`);
    stdout.write(
      `  Scripts     : ${
        detail.hasScripts
          ? `${detail.scriptFiles.join(", ") || "(in-memory)"} [hooks: ${detail.scriptHooks.join(", ") || "none"}]`
          : "none"
      }\n`,
    );
    stdout.write(
      `  Prompts     : ${
        detail.hasPrompts
          ? `${detail.promptFiles.join(", ") || "(in-memory)"} (${detail.promptRules.length} rule(s))`
          : "none"
      }\n`,
    );
    if (detail.roleHints.length > 0) {
      stdout.write(`  Role Hint   : ${detail.roleHints.join(" | ")}\n`);
    }
    if (detail.promptRules.length > 0) {
      stdout.write("  Prompt Rules:\n");
      for (const r of detail.promptRules) {
        stdout.write(`    - ${r.ruleId} [${r.priority}]: ${r.instruction}\n`);
      }
    }
    return 0;
  }

  if (subcommand !== "list") {
    throw new DislopConfigError(
      `Unknown packs subcommand '${subcommand}'. Expected 'list', 'show', 'lint', or 'validate'.`,
    );
  }

  const filterLangs =
    flags.docLang && flags.docLang.length > 0
      ? normalizeDocLangValue(flags.docLang, "--doc-lang")
      : null;
  const filterModalities =
    flags.modality && flags.modality.length > 0
      ? normalizeModalityValue(flags.modality, "--modality")
      : null;
  const filterGenres =
    flags.genre && flags.genre.length > 0
      ? normalizeGenreValue(flags.genre, "--genre")
      : null;
  const filterCategory = flags.category ? String(flags.category).trim().toLowerCase() : null;
  if (filterCategory && !VALID_LIST_CATEGORIES.has(filterCategory)) {
    throw new DislopConfigError(
      `Invalid --category '${flags.category}' (expected core, modality, or genre)`,
    );
  }

  const ids = listBuiltinPackIds();
  const details = [];
  for (const id of ids) {
    const p = await loadSinglePack(id, { cwd });
    const entry = {
      name: p.name,
      category: p.category || "custom",
      version: p.version,
      description: p.description,
      languages: p.languages ? [...p.languages] : ["all"],
      modalities: p.modalities ? [...p.modalities] : ["all"],
      genres: p.genres ? [...p.genres] : ["all"],
      formats: p.formats ? [...p.formats] : ["all"],
      hasScripts: Boolean(p.hasScripts),
      hasPrompts: Boolean(p.hasPrompts),
      scriptFileCount: p.loadStats?.scriptFileCount ?? 0,
      promptFileCount: p.loadStats?.promptFileCount ?? 0,
    };

    if (filterCategory && entry.category !== filterCategory) continue;
    if (
      Array.isArray(filterLangs) &&
      p.languages &&
      p.languages.length > 0 &&
      !filterLangs.some((l) => p.languages.includes(l))
    ) {
      continue;
    }
    if (
      Array.isArray(filterModalities) &&
      (!p.modalities || !filterModalities.some((m) => p.modalities.includes(m)))
    ) {
      continue;
    }
    if (
      Array.isArray(filterGenres) &&
      (!p.genres || !filterGenres.some((g) => p.genres.includes(g)))
    ) {
      continue;
    }

    details.push(entry);
  }

  if (flags.json || flags.format === "json") {
    stdout.write(`${JSON.stringify({ packs: details }, null, 2)}\n`);
    return 0;
  }

  stdout.write(
    "Built-in Packs (Layout: packs/<scope-or-lang>/<category>/<name>/{pack.json,scripts/,prompts/}):\n",
  );
  if (details.length === 0) {
    stdout.write("  (no matching packs)\n");
    return 0;
  }

  for (const cat of [...PACK_CATEGORIES, "custom"]) {
    const group = details.filter((d) => d.category === cat);
    if (group.length === 0) continue;
    stdout.write(`\n[${cat}]\n`);
    for (const d of group) {
      const layers = [
        d.hasScripts ? `scripts(${d.scriptFileCount})` : null,
        d.hasPrompts ? `prompts(${d.promptFileCount})` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const metaTags = [
        `lang=${d.languages.join(",")}`,
        d.modalities[0] !== "all" ? `modality=${d.modalities.join(",")}` : null,
        d.genres[0] !== "all" ? `genre=${d.genres.join(",")}` : null,
      ]
        .filter(Boolean)
        .join(" | ");
      stdout.write(`  - ${d.name} (v${d.version}) [${layers}] (${metaTags})\n`);
      stdout.write(`    ${d.description}\n`);
    }
  }
  return 0;
}
