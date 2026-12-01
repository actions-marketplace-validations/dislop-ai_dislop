import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DislopConfigError,
  getDislopHomeDir,
  readJsonFileStrict,
  writeJsonFileSecure,
} from "../kernel/config.mjs";

const VALID_HOOK_TARGETS = new Set(["claude", "codex", "cursor"]);

function buildHookConfigTemplate(target, command = "dislop hook") {
  if (target === "claude") {
    return {
      hooks: {
        PostToolUse: [
          {
            matcher: "Write|Edit|MultiEdit",
            hooks: [{ type: "command", command }],
          },
          {
            matcher: "Bash",
            hooks: [{ type: "command", command, async: true }],
          },
        ],
      },
    };
  }
  if (target === "codex") {
    return {
      hooks: {
        PostToolUse: [
          {
            matcher: "apply_patch|Write|Edit|Bash",
            hooks: [{ type: "command", command }],
          },
        ],
      },
    };
  }
  return {
    version: 1,
    hooks: {
      afterFileEdit: [{ command }],
    },
  };
}

function getHookConfigPath(target, { cwd, env, global }) {
  const baseDir = global ? env.HOME || os.homedir() : cwd;
  if (target === "claude") return path.join(baseDir, ".claude", "settings.json");
  if (target === "codex") return path.join(baseDir, ".codex", "hooks.json");
  return path.join(baseDir, ".cursor", "hooks.json");
}

function entryHasDislopHook(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (typeof entry.command === "string" && entry.command.includes("dislop hook")) {
    return true;
  }
  if (Array.isArray(entry.hooks)) {
    return entry.hooks.some(
      (h) => h && typeof h.command === "string" && h.command.includes("dislop hook"),
    );
  }
  return false;
}

function mergeHookConfigNonDestructive(existing, template) {
  const merged = existing && typeof existing === "object" && !Array.isArray(existing)
    ? structuredClone(existing)
    : {};
  if (template.version !== undefined && merged.version === undefined) {
    merged.version = template.version;
  }
  const existingHooks =
    merged.hooks && typeof merged.hooks === "object" && !Array.isArray(merged.hooks)
      ? { ...merged.hooks }
      : {};

  for (const [eventName, templateEntries] of Object.entries(template.hooks || {})) {
    const currentList = Array.isArray(existingHooks[eventName])
      ? [...existingHooks[eventName]]
      : [];
    for (const tplEntry of templateEntries) {
      const alreadyPresent = currentList.some((cur) => {
        if (!entryHasDislopHook(cur)) return false;
        if (tplEntry.matcher !== undefined) {
          return cur.matcher === tplEntry.matcher;
        }
        return true;
      });
      if (!alreadyPresent) {
        currentList.push(tplEntry);
      }
    }
    existingHooks[eventName] = currentList;
  }

  merged.hooks = existingHooks;
  return merged;
}

/**
 * `dislop init [--global] [--hooks [claude|codex|cursor]] [--voice <glob>] [--force] [--dry-run]`
 */
export async function runInitCommand(positionals, flags, io = {}) {
  const { cwd = process.cwd(), env = process.env, stdout = process.stdout } = io;

  if (flags.hooks) {
    const rawTarget = String(flags.hooks).trim().toLowerCase();
    const target =
      rawTarget === "true" || rawTarget === ""
        ? String(positionals?.[0] || "claude").trim().toLowerCase()
        : rawTarget;
    if (!VALID_HOOK_TARGETS.has(target)) {
      throw new DislopConfigError(
        `Invalid --hooks target '${target}' (expected claude, codex, or cursor)`,
      );
    }

    const hookCmd = flags.failOn ? `dislop hook --fail-on ${flags.failOn}` : "dislop hook";
    const template = buildHookConfigTemplate(target, hookCmd);
    const hookPath = getHookConfigPath(target, { cwd, env, global: Boolean(flags.global) });

    if (flags.dryRun || flags.json) {
      stdout.write(`${JSON.stringify(template, null, 2)}\n`);
      return 0;
    }

    const existing = fs.existsSync(hookPath) ? readJsonFileStrict(hookPath) : null;
    const merged = mergeHookConfigNonDestructive(existing, template);
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(hookPath, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
    stdout.write(
      `${existing ? "Updated" : "Initialized"} ${target} dislop hook config at ${hookPath}\n`,
    );
    return 0;
  }

  const targetPath = flags.global
    ? path.join(getDislopHomeDir(env), "config.json")
    : path.join(cwd, ".dislop.json");

  if (fs.existsSync(targetPath) && !flags.force) {
    stdout.write(`Config already exists at ${targetPath} (pass --force to overwrite).\n`);
    return 0;
  }

  const voiceRefs = flags.voiceFiles && flags.voiceFiles.length > 0 ? flags.voiceFiles : [];

  const template = flags.global
    ? {
        routing: "local",
        approvedHosts: [],
        packs: ["artifact-qa", "web-ui", "slide-deck", "prose"],
        voice: {
          referenceFiles: voiceRefs,
        },
        providers: {
          "local-ollama": {
            protocol: "openai",
            baseUrl: "http://127.0.0.1:11434/v1",
            apiKey: "ollama",
            model: "qwen2.5:7b",
            structuredOutput: "json_object",
            maxInputTokens: 8000,
          },
        },
      }
    : {
        routing: "local",
        ignore: [".private/**"],
        ...(voiceRefs.length > 0 ? { voice: { referenceFiles: voiceRefs } } : {}),
      };

  if (flags.global) {
    writeJsonFileSecure(targetPath, template, { mode: 0o600 });
  } else {
    fs.writeFileSync(targetPath, `${JSON.stringify(template, null, 2)}\n`, "utf8");
  }

  stdout.write(`Initialized dislop configuration at ${targetPath}\n`);
  return 0;
}
