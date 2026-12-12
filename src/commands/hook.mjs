import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  DislopConfigError,
  normalizeFailOnValue,
  resolveLayeredConfig,
} from "../kernel/config.mjs";
import { detectFormatFromPath } from "../kernel/document-model.mjs";
import { compileIgnoreMatchers } from "../kernel/file-discovery.mjs";
import { arbitrateExitCode, runDocumentPipeline } from "../kernel/pipeline.mjs";
import { formatAgentReports } from "../runners/reporters.mjs";

const BASH_SCAN_EXTS = new Set([".md", ".mdx", ".html", ".jsx", ".tsx", ".docx", ".pptx", ".pdf"]);
const BASH_SCAN_MAX_MS = 15;
const BASH_SCAN_MAX_ENTRIES = 1000;
const BASH_SCAN_MAX_AGE_MS = 60_000;
const HOOK_MAX_FILES = 16;

const HOOK_SKIP_DIRS = new Set([
  ".git",
  ".dislop",
  "node_modules",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
]);

async function readHookInputText(stdin, preloaded = undefined) {
  if (typeof preloaded === "string") return preloaded;
  if (Buffer.isBuffer(preloaded)) return preloaded.toString("utf8");
  if (!stdin || stdin.isTTY) return "";
  const chunks = [];
  for await (const chunk of stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function resolveComparablePath(targetPath) {
  const abs = path.resolve(targetPath);
  if (fs.existsSync(abs)) {
    try {
      return fs.realpathSync(abs);
    } catch {
      return abs;
    }
  }
  return abs;
}

function extractPatchFilePaths(patchText) {
  const paths = [];
  const re = /^\*\*\*\s+(?:Update|Add)\s+File:\s+(.+)$/gm;
  let m;
  while ((m = re.exec(String(patchText || ""))) !== null) {
    const p = m[1].trim();
    if (p) paths.push(p);
  }
  return paths;
}

function isLikelyReadOnlyBashCommand(commandText) {
  const trimmed = String(commandText || "").trim();
  if (!trimmed) return true;
  // Strip harmless fd-to-fd duplications (`2>&1`, `1>&2`) before checking for output redirection
  const withoutFdDup = trimmed.replace(/\b[0-2]>&[0-2]\b/g, "");
  // Any remaining shell redirection or write-capable flag/utility disqualifies read-only classification
  if (
    />{1,2}|\btee\b|(?:^|\s)(?:--output(?:=|\s|$)|-o\s)|\bsed\s+-i\b|\bperl\s+-[a-z]*i|\bcp\b|\bmv\b|\brm\b|\btouch\b|\bmkdir\b/i.test(
      withoutFdDup,
    )
  ) {
    return false;
  }
  // Split command lines & pipelines (`\n`, `&&`, `||`, `;`, `|`) and verify EVERY segment starts with a read-only command verb
  const parts = withoutFdDup.split(/\s*(?:\r?\n|&&|\|\||;|\|)\s*/).filter(Boolean);
  if (parts.length === 0) return true;
  const readOnlyRe =
    /^(?:(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*)(?:(?:ls|ll|la|cat|head|tail|pwd|echo|printf|rg|grep|egrep|fgrep|find|fd|wc|stat|file|which|type|printenv|date|uname|whoami|id|git\s+(?:status|diff|log|show|branch|rev-parse|ls-files|describe|tag\s+-l)|node\s+(?:--version|-v)(?:\s*$)|npm\s+(?:--version|-v)(?:\s*$))\b|env(?:\s*$))/;
  return parts.every((seg) => readOnlyRe.test(seg.trim()));
}

function extractCommandDeliverablePaths(commandText, cwd) {
  const found = [];
  const raw = String(commandText || "");
  const tokenRe =
    /(?:"([^"\r\n]+\.(?:md|mdx|html|jsx|tsx|docx|pptx|pdf|txt))"|'([^'\r\n]+\.(?:md|mdx|html|jsx|tsx|docx|pptx|pdf|txt))'|((?:[^\s"'`<>|;&\\]|\\.)+\.(?:md|mdx|html|jsx|tsx|docx|pptx|pdf|txt)))/gi;
  let m;
  while ((m = tokenRe.exec(raw)) !== null) {
    const rawCandidate = (m[1] || m[2] || m[3] || "").trim();
    const candidate = m[3] ? rawCandidate.replace(/\\(.)/g, "$1") : rawCandidate;
    if (!candidate) continue;
    const abs = path.resolve(cwd, candidate);
    if (fs.existsSync(abs)) {
      try {
        if (fs.statSync(abs).isFile()) {
          found.push(abs);
        }
      } catch {
        // Ignore transient stat failures
      }
    }
  }
  return found;
}

/**
 * Scan recent deliverables breadth first. A slow initial directory read can
 * exhaust the 15 ms budget. In that case try one eligible file in the root
 * without entering subdirectories. Entry, age and output limits still apply.
 */
export function scanRecentBashDeliverables(
  rootDir,
  {
    ignorePatterns = [],
    projectRoot = null,
    nowMs = Date.now(),
    maxMs = BASH_SCAN_MAX_MS,
    maxEntries = BASH_SCAN_MAX_ENTRIES,
    maxAgeMs = BASH_SCAN_MAX_AGE_MS,
    maxFiles = HOOK_MAX_FILES,
  } = {},
) {
  if (maxMs <= 0 || maxFiles <= 0 || maxEntries <= 0) return [];
  const deadline = performance.now() + maxMs;
  const root = resolveComparablePath(rootDir);
  const ignoreRoot = projectRoot && projectRoot !== rootDir ? resolveComparablePath(projectRoot) : root;
  const isIgnored = compileIgnoreMatchers(ignorePatterns);
  const queue = [root];
  const hits = [];
  let visited = 0;
  let triedFile = false;

  while (queue.length > 0 && visited < maxEntries) {
    const dir = queue.shift();
    if (dir !== root && performance.now() >= deadline) break;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const expired = performance.now() >= deadline;
      if (++visited > maxEntries || (expired && (triedFile || dir !== root))) break;
      if (expired && !entry.isFile()) continue;
      if (entry.isFile() && !BASH_SCAN_EXTS.has(path.extname(entry.name).toLowerCase())) continue;

      const full = path.join(dir, entry.name);
      const rel = path.relative(ignoreRoot, full).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (HOOK_SKIP_DIRS.has(entry.name) || isIgnored(rel, true)) continue;
        queue.push(full);
      } else if (entry.isFile()) {
        if (isIgnored(rel, false)) continue;
        triedFile = true;
        let stat;
        try {
          stat = fs.statSync(full);
        } catch {
          continue;
        }
        const ageMs = nowMs - stat.mtimeMs;
        if (ageMs >= -5_000 && ageMs < maxAgeMs) {
          hits.push({ filePath: full, mtimeMs: stat.mtimeMs });
        }
      }
    }
  }

  hits.sort((a, b) => b.mtimeMs - a.mtimeMs || a.filePath.localeCompare(b.filePath));
  return hits.slice(0, maxFiles).map((h) => h.filePath);
}

function extractDirectPathsFromEvent(payload, cwd) {
  const rawPaths = [];
  const toolInput =
    (payload.tool_input && typeof payload.tool_input === "object" && payload.tool_input) ||
    (payload.toolInput && typeof payload.toolInput === "object" && payload.toolInput) ||
    (payload.input && typeof payload.input === "object" && payload.input) ||
    {};

  for (const key of ["file_path", "filePath", "path", "target_file", "notebook_path"]) {
    if (typeof toolInput[key] === "string" && toolInput[key].trim()) {
      rawPaths.push(toolInput[key].trim());
    }
    if (typeof payload[key] === "string" && payload[key].trim()) {
      rawPaths.push(payload[key].trim());
    }
  }

  for (const list of [toolInput.files, payload.files, toolInput.edits]) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (typeof entry === "string" && entry.trim()) {
        rawPaths.push(entry.trim());
      } else if (entry && typeof entry === "object") {
        const p = entry.file_path || entry.filePath || entry.path;
        if (typeof p === "string" && p.trim()) rawPaths.push(p.trim());
      }
    }
  }

  const toolName = String(payload.tool_name || payload.toolName || payload.tool || "").trim();
  if (
    toolName.toLowerCase() === "apply_patch" ||
    typeof toolInput.patch === "string" ||
    (toolName.toLowerCase() === "apply_patch" && typeof toolInput.input === "string")
  ) {
    rawPaths.push(...extractPatchFilePaths(toolInput.patch || toolInput.input));
  }

  return Array.from(new Set(rawPaths.map((p) => path.resolve(cwd, p))));
}

/**
 * `dislop hook [--fail-on error|warning] [--tool-event <json>]`
 * Zero-dependency opt-in agent hook for Claude Code, Codex, Cursor, and Antigravity.
 * Handles both end-of-turn `Stop` events (recommended default, bounded recent-file scan with loop guard)
 * and backwards-compatible `PostToolUse` / file-edit events.
 * Runs deterministic `--no-llm --format agent` checks and exits `2` ONLY when findings meet `--fail-on`, `0` otherwise.
 */
export async function runHookCommand(positionals, flags, io = {}) {
  const {
    cwd = process.cwd(),
    env = process.env,
    stdin = process.stdin,
    stdout = process.stdout,
    stderr = process.stderr,
  } = io;

  const failOn = flags.failOn ? normalizeFailOnValue(flags.failOn, "--fail-on") : "error";

  let rawEventText = "";
  if (flags.toolEvent !== undefined && flags.toolEvent !== null) {
    rawEventText = String(flags.toolEvent);
  } else {
    rawEventText = await readHookInputText(stdin, io.stdinText);
  }

  let payload = {};
  if (rawEventText.trim()) {
    try {
      const parsed = JSON.parse(rawEventText);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed;
      }
    } catch (err) {
      if (flags.toolEvent !== undefined && flags.toolEvent !== null) {
        throw new DislopConfigError(`Invalid JSON in --tool-event: ${err.message}`);
      }
      return 0;
    }
  }

  // Infinite-loop guard for end-of-turn Stop hooks (Claude Code / Codex / Cursor)
  if (payload.stop_hook_active === true || payload.stopHookActive === true) {
    return 0;
  }

  const toolName = String(payload.tool_name || payload.toolName || payload.tool || "").trim();
  const toolNameLower = toolName.toLowerCase();

  const eventNameRaw = String(
    payload.hook_event_name ||
      payload.hookEventName ||
      payload.event_name ||
      payload.eventName ||
      payload.event ||
      payload.type ||
      "",
  ).trim();
  const eventNameLower = eventNameRaw.toLowerCase();
  const isStopEvent =
    eventNameLower === "stop" ||
    eventNameLower === "subagentstop" ||
    eventNameLower === "subagent_stop" ||
    eventNameLower === "agent_stop" ||
    eventNameLower === "turn_stop" ||
    (!toolName && ("stop_hook_active" in payload || "stopHookActive" in payload));

  const isCursorStopEvent =
    isStopEvent &&
    (eventNameRaw === "stop" ||
      Array.isArray(payload.workspace_roots) ||
      Array.isArray(payload.workspaceRoots) ||
      typeof payload.loop_count === "number" ||
      typeof payload.loopCount === "number" ||
      typeof payload.conversation_id === "string" ||
      typeof payload.generation_id === "string");

  if (isStopEvent) {
    const loopCount =
      typeof payload.loop_count === "number"
        ? payload.loop_count
        : typeof payload.loopCount === "number"
          ? payload.loopCount
          : 0;
    const stopStatus = typeof payload.status === "string" ? payload.status.trim().toLowerCase() : "";
    if (loopCount > 0 || stopStatus === "aborted" || stopStatus === "cancelled" || stopStatus === "canceled") {
      return 0;
    }
  }

  const rawWorkspaceRoot =
    Array.isArray(payload.workspace_roots) && typeof payload.workspace_roots[0] === "string"
      ? payload.workspace_roots[0].trim()
      : Array.isArray(payload.workspaceRoots) && typeof payload.workspaceRoots[0] === "string"
        ? payload.workspaceRoots[0].trim()
        : "";
  const effectiveCwd =
    typeof payload.cwd === "string" && payload.cwd.trim() && fs.existsSync(payload.cwd)
      ? path.resolve(payload.cwd)
      : rawWorkspaceRoot && fs.existsSync(rawWorkspaceRoot)
        ? path.resolve(rawWorkspaceRoot)
        : path.resolve(cwd);

  const config = resolveLayeredConfig({
    cwd: effectiveCwd,
    env,
    cliFlags: {
      ...flags,
      noLlm: true,
      failOn,
    },
  });

  const ignorePatterns = config.noIgnore ? [] : config.ignore;
  const ignoreRoot = resolveComparablePath(config.projectDir || effectiveCwd);
  const isIgnored = compileIgnoreMatchers(ignorePatterns);

  const toolInput =
    (payload.tool_input && typeof payload.tool_input === "object" && payload.tool_input) ||
    (payload.toolInput && typeof payload.toolInput === "object" && payload.toolInput) ||
    (payload.input && typeof payload.input === "object" && payload.input) ||
    {};

  const candidatePaths = new Set();

  // Explicit positional paths (if user/harness passes file paths directly to `dislop hook <file>`)
  for (const pos of positionals || []) {
    if (typeof pos === "string" && pos.trim()) {
      candidatePaths.add(path.resolve(effectiveCwd, pos.trim()));
    }
  }

  // Direct Write/Edit/MultiEdit/apply_patch paths from hook JSON
  for (const p of extractDirectPathsFromEvent(payload, effectiveCwd)) {
    candidatePaths.add(p);
  }

  // Bash / shell write guard: skip read-only inspection commands; otherwise scan command-named deliverables + bounded mtime<60s BFS
  const isBashEvent =
    toolNameLower === "bash" ||
    toolNameLower === "shell" ||
    toolNameLower === "run_command" ||
    typeof toolInput.command === "string";

  if (isBashEvent) {
    const cmdStr = typeof toolInput.command === "string" ? toolInput.command : "";
    if (!cmdStr || !isLikelyReadOnlyBashCommand(cmdStr)) {
      if (cmdStr) {
        for (const p of extractCommandDeliverablePaths(cmdStr, effectiveCwd)) {
          candidatePaths.add(p);
        }
      }
      const recentFiles = scanRecentBashDeliverables(effectiveCwd, {
        ignorePatterns,
        projectRoot: config.projectDir || effectiveCwd,
        maxFiles: HOOK_MAX_FILES,
      });
      for (const p of recentFiles) {
        candidatePaths.add(p);
      }
    }
  } else if (isStopEvent) {
    // Stop events use the same bounded scan and ignore patterns as shell events.
    const recentFiles = scanRecentBashDeliverables(effectiveCwd, {
      ignorePatterns,
      projectRoot: config.projectDir || effectiveCwd,
      maxFiles: HOOK_MAX_FILES,
    });
    for (const p of recentFiles) {
      candidatePaths.add(p);
    }
  }

  const targets = [];
  for (const abs of candidatePaths) {
    if (targets.length >= HOOK_MAX_FILES) break;
    if (!fs.existsSync(abs)) continue;
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (!detectFormatFromPath(abs)) continue;
    const rel = path.relative(ignoreRoot, resolveComparablePath(abs)).replace(/\\/g, "/");
    if ((isBashEvent || isStopEvent) && (rel.startsWith("..") || path.isAbsolute(rel))) continue;
    if (isIgnored(rel, false)) continue;
    targets.push(abs);
  }

  if (targets.length === 0) {
    return 0;
  }

  const results = [];
  for (const filePath of targets) {
    try {
      const res = await runDocumentPipeline({
        filePath,
        config,
        route: null,
        voiceProfile: null,
        cwd: effectiveCwd,
      });
      if (!res.skippedByIgnore) {
        results.push(res);
      }
    } catch {
      // Never block an agent session on transient parse/IO errors during hook scans
    }
  }

  if (results.length === 0) {
    return 0;
  }

  const failed =
    arbitrateExitCode(results, {
      failOn: config.failOn,
      explicitFailOn: true,
    }) === 1;

  if (!failed) {
    return 0;
  }

  const failingResults = results.filter((entry) => {
    const d = entry?.report?.summary?.defects || {};
    if (config.failOn === "warning") {
      return (d.error || 0) > 0 || (d.warning || 0) > 0;
    }
    return (d.error || 0) > 0;
  });

  const agentOutput = formatAgentReports(failingResults.length > 0 ? failingResults : results);
  if (isCursorStopEvent) {
    stdout.write(`${JSON.stringify({ followup_message: agentOutput.trim() })}\n`);
    return 0;
  }
  if (agentOutput) {
    stderr.write(agentOutput);
  }
  return 2;
}
