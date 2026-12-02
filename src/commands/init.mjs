import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DislopConfigError,
  getDislopHomeDir,
  normalizeFailOnValue,
  readJsonFileStrict,
  writeJsonFileSecure,
} from "../kernel/config.mjs";

const VALID_HOOK_TARGETS = new Set(["claude", "codex", "cursor"]);
const VALID_HOOK_MODES = new Set(["stop", "post-tool"]);

function normalizeHookMode(rawMode) {
  if (rawMode === undefined || rawMode === null || rawMode === "") {
    return "stop";
  }
  const normalized = String(rawMode).trim().toLowerCase();
  if (!VALID_HOOK_MODES.has(normalized)) {
    throw new DislopConfigError(
      `Invalid --mode '${rawMode}' (expected 'stop' or 'post-tool')`,
    );
  }
  return normalized;
}

function buildHookConfigTemplate(target, command = "npx --yes dislop hook", mode = "stop") {
  if (mode === "stop") {
    if (target === "claude" || target === "codex") {
      return {
        hooks: {
          Stop: [
            {
              hooks: [{ type: "command", command }],
            },
          ],
        },
      };
    }
    return {
      version: 1,
      hooks: {
        stop: [{ command }],
      },
    };
  }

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
            hooks: [{ type: "command", command }],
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

function mergeHookConfigNonDestructive(existing, template, hookPath = "hook config") {
  if (existing !== null && existing !== undefined) {
    if (typeof existing !== "object" || Array.isArray(existing)) {
      throw new DislopConfigError(`Existing hook config at '${hookPath}' must be a JSON object`);
    }
    if (existing.hooks !== undefined && (typeof existing.hooks !== "object" || existing.hooks === null || Array.isArray(existing.hooks))) {
      throw new DislopConfigError(`'hooks' in '${hookPath}' must be a JSON object`);
    }
  }
  const merged = existing ? structuredClone(existing) : {};
  if (template.version !== undefined && merged.version === undefined) {
    merged.version = template.version;
  }
  const existingHooks = merged.hooks ? { ...merged.hooks } : {};

  for (const [eventName, templateEntries] of Object.entries(template.hooks || {})) {
    if (existingHooks[eventName] !== undefined && !Array.isArray(existingHooks[eventName])) {
      throw new DislopConfigError(`'hooks.${eventName}' in '${hookPath}' must be an array`);
    }
    const currentList = Array.isArray(existingHooks[eventName])
      ? [...existingHooks[eventName]]
      : [];
    for (const tplEntry of templateEntries) {
      const existingIdx = currentList.findIndex((cur) => {
        if (!entryHasDislopHook(cur)) return false;
        if (tplEntry.matcher !== undefined) {
          return cur.matcher === tplEntry.matcher;
        }
        return true;
      });
      if (existingIdx === -1) {
        currentList.push(tplEntry);
      } else {
        // Update dislop hook command in place when --fail-on or template flags change
        const cur = currentList[existingIdx];
        if (typeof cur.command === "string" && typeof tplEntry.command === "string") {
          currentList[existingIdx] = { ...cur, command: tplEntry.command };
        } else if (Array.isArray(cur.hooks) && Array.isArray(tplEntry.hooks) && tplEntry.hooks[0]) {
          currentList[existingIdx] = {
            ...cur,
            hooks: cur.hooks.map((h) => {
              if (h && typeof h.command === "string" && h.command.includes("dislop hook")) {
                const updated = { ...h, command: tplEntry.hooks[0].command };
                delete updated.async;
                return updated;
              }
              return h;
            }),
          };
        }
      }
    }
    existingHooks[eventName] = currentList;
  }

  merged.hooks = existingHooks;
  return merged;
}

/**
 * `dislop init [--global] [--hooks [claude|codex|cursor]] [--mode stop|post-tool] [--voice <glob>] [--force] [--dry-run]`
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

    const mode = normalizeHookMode(flags.mode);
    const validatedFailOn = flags.failOn
      ? normalizeFailOnValue(flags.failOn, "--fail-on")
      : null;
    const hookCmd = validatedFailOn
      ? `npx --yes dislop hook --fail-on ${validatedFailOn}`
      : "npx --yes dislop hook";
    const template = buildHookConfigTemplate(target, hookCmd, mode);
    const hookPath = getHookConfigPath(target, { cwd, env, global: Boolean(flags.global) });

    if (flags.dryRun || flags.json) {
      stdout.write(`${JSON.stringify(template, null, 2)}\n`);
      return 0;
    }

    const existing = fs.existsSync(hookPath) ? readJsonFileStrict(hookPath) : null;
    const merged = mergeHookConfigNonDestructive(existing, template, hookPath);
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    const tmpPath = `${hookPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
    fs.renameSync(tmpPath, hookPath);
    stdout.write(
      `${existing ? "Updated" : "Initialized"} ${target} dislop ${mode} hook config at ${hookPath}\n`,
    );
    return 0;
  }

  if (flags.mode !== undefined && flags.mode !== null && flags.mode !== "") {
    throw new DislopConfigError("--mode requires --hooks [claude|codex|cursor]");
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
