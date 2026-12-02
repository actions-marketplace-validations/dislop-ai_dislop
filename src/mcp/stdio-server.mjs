import path from "node:path";
import {
  normalizeDocLangValue,
  normalizeGenreValue,
  normalizeModalityValue,
  resolveLayeredConfig,
} from "../kernel/config.mjs";
import { verifyDocumentRevision } from "../kernel/fact-gate.mjs";
import {
  inspectPackDetails,
  listBuiltinPackIds,
  loadSinglePack,
} from "../kernel/pack-loader.mjs";
import { runDocumentPipeline } from "../kernel/pipeline.mjs";
import { DISLOP_VERSION } from "../kernel/version.mjs";
import { runAutoFixOnDocumentResult } from "../runners/auto-fix.mjs";
import { formatAgentReports } from "../runners/reporters.mjs";
import { resolveExecutionRoute } from "../runtime/router.mjs";
import {
  buildCheckOrFixWorklogEntry,
  buildVerifyWorklogEntry,
  recordWorklogEntry,
} from "../runtime/worklog.mjs";

const SUPPORTED_MCP_VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"];

export const LOCAL_MCP_TOOLS = [
  {
    name: "dislop_check",
    description:
      "Inspect a file or inline text for objective delivery Defects and non-blocking editorial Suggestions (returns compact agent report + dislop.report/1). Provide either filePath or text.",
    annotations: {
      readOnlyHint: true,
      idempotentHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        filePath: { type: "string", description: "Mutually exclusive with text: path to local file on disk" },
        text: { type: "string", description: "Mutually exclusive with filePath: inline document text when checking unsaved content" },
        format: {
          type: "string",
          description: "Document format extension when passing inline text (e.g., md, html, jsx); ignored when filePath is provided",
        },
        docLang: {
          type: "string",
          description: "Optional document language(s) for pack selection (comma-separated, e.g., 'en', 'zh', 'en,zh', or 'auto')",
        },
        reportLang: {
          type: "string",
          enum: ["auto", "en", "zh"],
          description: "Optional diagnostic report language ('auto' matches primary document language)",
        },
        modality: {
          type: "string",
          description: "Optional target modality list (comma-separated: prose, document, web-ui, slide-deck, or 'auto')",
        },
        genre: {
          type: "string",
          description: "Optional writing genre list (comma-separated: tech-doc, essay, wechat-im, social-post, or 'auto')",
        },
        packs: {
          type: "array",
          items: { type: "string" },
          description: "Optional Pack IDs or paths (e.g., ['common/core/artifact-qa', 'en/core/prose', 'en/genre/tech-doc'])",
        },
        noLlm: { type: "boolean", description: "Run deterministic Script Packs only (default true for fast local MCP checks)" },
        level: { type: "string", enum: ["strong", "moderate", "hint", "all"] },
      },
    },
  },
  {
    name: "dislop_fix_safe",
    description:
      "Atomically apply verified fixSafety === 'safe' edits on a local file and return the unified diff + remaining report.",
    annotations: {
      readOnlyHint: false,
      idempotentHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["filePath"],
      properties: {
        filePath: { type: "string" },
        dryRun: { type: "boolean" },
        backup: { type: "boolean" },
        docLang: {
          type: "string",
          description: "Optional document language(s) for pack selection (comma-separated, e.g., 'en', 'zh', 'en,zh', or 'auto')",
        },
        reportLang: {
          type: "string",
          enum: ["auto", "en", "zh"],
          description: "Optional diagnostic report language ('auto' matches primary document language)",
        },
        modality: {
          type: "string",
          description: "Optional target modality list (comma-separated: prose, document, web-ui, slide-deck, or 'auto')",
        },
        genre: {
          type: "string",
          description: "Optional writing genre list (comma-separated: tech-doc, essay, wechat-im, social-post, or 'auto')",
        },
        packs: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "dislop_verify",
    description:
      "Verify that a revised draft preserved all numbers, units, URLs, inline code spans, and proper nouns from the original without introducing second-order AI slogans.",
    annotations: {
      readOnlyHint: true,
      idempotentHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["beforeText", "afterText"],
      properties: {
        beforeText: { type: "string" },
        afterText: { type: "string" },
      },
    },
  },
  {
    name: "dislop_packs",
    description:
      "List built-in Packs (optionally filtered by category, docLang, modality, or genre), or inspect full details of one built-in Pack via 'pack'.",
    annotations: {
      readOnlyHint: true,
      idempotentHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        pack: {
          type: "string",
          description: "Optional built-in Pack ID (e.g., 'en/genre/tech-doc') to inspect full metadata, script hooks, and prompt rules",
        },
        category: {
          type: "string",
          enum: ["core", "modality", "genre"],
          description: "Optional category filter when listing packs",
        },
        docLang: {
          type: "string",
          description: "Optional language filter (comma-separated, e.g., 'en', 'zh')",
        },
        modality: {
          type: "string",
          description: "Optional modality filter (comma-separated: prose, document, web-ui, slide-deck)",
        },
        genre: {
          type: "string",
          description: "Optional genre filter (comma-separated: tech-doc, essay, wechat-im, social-post)",
        },
      },
    },
  },
];

function validateToolArguments(toolDef, rawArgs) {
  if (rawArgs === undefined) {
    rawArgs = {};
  }
  if (typeof rawArgs !== "object" || rawArgs === null || Array.isArray(rawArgs)) {
    throw new Error(`'arguments' for ${toolDef.name} must be a JSON object.`);
  }
  const schema = toolDef.inputSchema || {};
  const props = schema.properties || {};
  const allowedKeys = Object.keys(props);

  if (schema.additionalProperties === false) {
    for (const key of Object.keys(rawArgs)) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        const hint = allowedKeys.length > 0 ? allowedKeys.join(", ") : "(none)";
        throw new Error(`Unknown argument '${key}' for ${toolDef.name}. Allowed arguments: ${hint}.`);
      }
    }
  }

  for (const reqKey of schema.required || []) {
    if (rawArgs[reqKey] === undefined || rawArgs[reqKey] === null) {
      throw new Error(`${toolDef.name} requires '${reqKey}'.`);
    }
  }

  for (const [key, propSchema] of Object.entries(props)) {
    const val = rawArgs[key];
    if (val === undefined) continue;
    if (propSchema.type === "string" && typeof val !== "string") {
      throw new Error(`Argument '${key}' for ${toolDef.name} must be a string.`);
    }
    if (propSchema.type === "boolean" && typeof val !== "boolean") {
      throw new Error(`Argument '${key}' for ${toolDef.name} must be a boolean.`);
    }
    if (propSchema.type === "array") {
      if (!Array.isArray(val) || (propSchema.items?.type === "string" && val.some((item) => typeof item !== "string"))) {
        throw new Error(`Argument '${key}' for ${toolDef.name} must be an array of strings.`);
      }
    }
    if (Array.isArray(propSchema.enum) && !propSchema.enum.includes(val)) {
      throw new Error(`Argument '${key}' for ${toolDef.name} must be one of: ${propSchema.enum.join(", ")}.`);
    }
  }

  return rawArgs;
}

export async function handleMcpJsonRpcRequest(msg, { cwd = process.cwd(), env = process.env } = {}) {
  if (!msg || typeof msg !== "object") {
    return {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32600, message: "Invalid JSON-RPC request" },
    };
  }

  // Notifications carry no `id` and produce no response frame
  if (msg.id === undefined) {
    return null;
  }

  const { id, method, params = {} } = msg;

  try {
    if (method === "initialize") {
      const clientVer = params?.protocolVersion;
      const protocolVersion = SUPPORTED_MCP_VERSIONS.includes(clientVer)
        ? clientVer
        : "2025-03-26";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion,
          serverInfo: {
            name: "dislop",
            version: DISLOP_VERSION,
          },
          capabilities: {
            tools: {},
          },
          instructions:
            "Use dislop_check to audit deliverables (Defects vs. non-blocking Suggestions). After revising prose in project context, call dislop_verify to ensure no numbers, units, URLs, code spans, or entities were dropped.",
        },
      };
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: LOCAL_MCP_TOOLS },
      };
    }

    if (method === "tools/call") {
      if (params !== undefined && (typeof params !== "object" || params === null || Array.isArray(params))) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Invalid params: expected an object" },
        };
      }
      const toolName = params?.name;
      if (typeof toolName !== "string" || !toolName) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Invalid params: 'name' must be a non-empty string" },
        };
      }
      const toolDef = LOCAL_MCP_TOOLS.find((t) => t.name === toolName);
      if (!toolDef) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown tool '${toolName}'` },
        };
      }
      const args = validateToolArguments(toolDef, params?.arguments);

      if (toolName === "dislop_packs") {
        const builtinIds = listBuiltinPackIds();
        if (args.pack !== undefined) {
          const requestedId = args.pack.trim();
          if (!builtinIds.includes(requestedId)) {
            throw new Error(
              `Unknown built-in Pack '${args.pack}'. Available built-in packs: ${builtinIds.join(", ")}.`,
            );
          }
          const detail = await inspectPackDetails(requestedId, { cwd });
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(detail, null, 2) }],
              structuredContent: detail,
            },
          };
        }

        const filterLangs = args.docLang ? normalizeDocLangValue(args.docLang, "docLang") : null;
        const filterModalities = args.modality
          ? normalizeModalityValue(args.modality, "modality")
          : null;
        const filterGenres = args.genre ? normalizeGenreValue(args.genre, "genre") : null;
        const filterCategory = args.category || null;

        const details = [];
        for (const packId of builtinIds) {
          const p = await loadSinglePack(packId, { cwd });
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

        const packs = details.map((d) => d.name);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify({ packs, details }, null, 2) }],
            structuredContent: { packs, details },
          },
        };
      }

      if (toolName === "dislop_verify") {
        const startedAt = Date.now();
        const res = verifyDocumentRevision(args.beforeText, args.afterText);
        try {
          const cfg = resolveLayeredConfig({ cwd, env });
          recordWorklogEntry(
            buildVerifyWorklogEntry({
              source: "mcp",
              command: "verify",
              mode: "mcp-verify",
              cwd,
              config: cfg,
              targetLabel: "mcp-inline",
              verification: res,
              durationMs: Date.now() - startedAt,
              exitCode: res.ok ? 0 : 1,
            }),
            cfg,
            env,
          );
        } catch {
          // Worklog recording must never break MCP tool calls
        }
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
            structuredContent: res,
          },
        };
      }

      if (toolName === "dislop_check") {
        if (args.filePath !== undefined && args.text !== undefined) {
          throw new Error("Provide either 'filePath' or 'text' to dislop_check, not both.");
        }
        if (args.filePath !== undefined && !args.filePath.trim()) {
          throw new Error("dislop_check requires a non-empty 'filePath'.");
        }
        const ext = String(args.format || "md").replace(/^\./, "");
        if (!/^[a-z0-9_-]+$/i.test(ext)) {
          throw new Error("Invalid 'format' extension for dislop_check.");
        }
        const startedAt = Date.now();
        const isInline = args.filePath === undefined;
        if (isInline && typeof args.text !== "string") {
          throw new Error("Provide either 'filePath' or 'text' to dislop_check.");
        }
        const virtualInlineName = `inline.${ext}`;
        const targetPath = isInline
          ? path.resolve(cwd, virtualInlineName)
          : path.resolve(cwd, args.filePath);

        const config = resolveLayeredConfig({
          cwd,
          env,
          cliFlags: {
            packs: Array.isArray(args.packs) ? args.packs : null,
            packOrigin: Array.isArray(args.packs) ? "mcp" : undefined,
            docLang: args.docLang !== undefined ? [args.docLang] : null,
            reportLang: args.reportLang || null,
            modality: args.modality !== undefined ? [args.modality] : null,
            genre: args.genre !== undefined ? [args.genre] : null,
            noLlm: args.noLlm !== undefined ? Boolean(args.noLlm) : true,
            noIgnore: isInline,
            level: args.level || "all",
          },
        });
        const route = await resolveExecutionRoute({ config, isTty: false, env });
        const docRes = await runDocumentPipeline({
          filePath: targetPath,
          textContent: isInline ? args.text : null,
          config,
          route,
          cwd,
        });
        if (docRes.skippedByIgnore || !docRes.report) {
          const skippedPayload = {
            skippedByIgnore: true,
            file: isInline ? virtualInlineName : args.filePath,
            message: `File '${args.filePath}' matched an ignore pattern and was skipped.`,
          };
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: skippedPayload.message }],
              structuredContent: skippedPayload,
            },
          };
        }
        if (isInline) {
          docRes.report.file = virtualInlineName;
        }
        const agentText = formatAgentReports([docRes]);
        const exitCode = (docRes.report.summary?.defects?.error || 0) > 0 ? 1 : 0;
        try {
          recordWorklogEntry(
            buildCheckOrFixWorklogEntry({
              source: "mcp",
              command: "check",
              mode: isInline ? "mcp-inline" : "mcp-file",
              cwd,
              config,
              route,
              results: [docRes],
              durationMs: Date.now() - startedAt,
              exitCode,
            }),
            config,
            env,
          );
        } catch {
          // Never fail MCP check responses on unwritable worklog paths
        }

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: agentText }],
            structuredContent: docRes.report,
          },
        };
      }

      if (toolName === "dislop_fix_safe") {
        if (!args.filePath.trim()) {
          throw new Error("dislop_fix_safe requires 'filePath'.");
        }
        const startedAt = Date.now();
        const targetPath = path.resolve(cwd, args.filePath);
        const config = resolveLayeredConfig({
          cwd,
          env,
          cliFlags: {
            packs: Array.isArray(args.packs) ? args.packs : null,
            packOrigin: Array.isArray(args.packs) ? "mcp" : undefined,
            docLang: args.docLang !== undefined ? [args.docLang] : null,
            reportLang: args.reportLang || null,
            modality: args.modality !== undefined ? [args.modality] : null,
            genre: args.genre !== undefined ? [args.genre] : null,
            noLlm: true,
          },
        });
        const route = await resolveExecutionRoute({ config, isTty: false, env });
        const docRes = await runDocumentPipeline({ filePath: targetPath, config, route, cwd });
        if (docRes.skippedByIgnore || !docRes.report) {
          const skippedPayload = {
            skippedByIgnore: true,
            file: args.filePath,
            appliedCount: 0,
            changed: false,
            message: `File '${args.filePath}' matched an ignore pattern and was skipped.`,
          };
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: skippedPayload.message }],
              structuredContent: skippedPayload,
            },
          };
        }
        const fixRes = runAutoFixOnDocumentResult(docRes, {
          dryRun: Boolean(args.dryRun),
          backup: Boolean(args.backup),
        });
        const exitCode = (fixRes.report.summary?.defects?.error || 0) > 0 ? 1 : 0;
        try {
          recordWorklogEntry(
            buildCheckOrFixWorklogEntry({
              source: "mcp",
              command: "fix",
              mode: args.dryRun ? "mcp-fix-dry-run" : "mcp-fix-auto",
              cwd,
              config,
              route,
              results: [docRes],
              decisionsByFile: [
                {
                  decisions: fixRes.decisions || {},
                  undoCount: 0,
                  aborted: false,
                },
              ],
              durationMs: Date.now() - startedAt,
              exitCode,
            }),
            config,
            env,
          );
        } catch {
          // Never fail MCP fix responses on unwritable worklog paths
        }

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    appliedCount: fixRes.appliedCount,
                    modified: fixRes.modified,
                    diff: fixRes.diff,
                    report: fixRes.report,
                  },
                  null,
                  2,
                ),
              },
            ],
            structuredContent: {
              appliedCount: fixRes.appliedCount,
              modified: fixRes.modified,
              report: fixRes.report,
            },
          },
        };
      }

      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unknown tool '${toolName}'` },
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: '${method}'` },
    };
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: err.message }],
      },
    };
  }
}

/**
 * Start the stdio JSON-RPC 2.0 MCP server loop (supports newline-delimited JSON-RPC and Content-Length framing).
 */
export function startStdioMcpServer({
  stdin = process.stdin,
  stdout = process.stdout,
  cwd = process.cwd(),
  env = process.env,
} = {}) {
  let buffer = Buffer.alloc(0);
  let useContentLength = false;

  const sendResponse = (resObj) => {
    if (!resObj) return;
    const json = JSON.stringify(resObj);
    if (useContentLength) {
      const byteLen = Buffer.byteLength(json, "utf8");
      stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
    } else {
      stdout.write(`${json}\n`);
    }
  };

  const drainBuffer = async () => {
    while (buffer.length > 0) {
      const asciiHead = buffer.subarray(0, Math.min(buffer.length, 32)).toString("utf8");
      if (/^Content-Length:/i.test(asciiHead)) {
        useContentLength = true;
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        const headerStr = buffer.subarray(0, headerEnd).toString("utf8");
        const lenMatch = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!lenMatch) {
          buffer = buffer.subarray(headerEnd + 4);
          continue;
        }
        const bodyLen = parseInt(lenMatch[1], 10);
        const frameEnd = headerEnd + 4 + bodyLen;
        if (buffer.length < frameEnd) return;
        const bodyStr = buffer.subarray(headerEnd + 4, frameEnd).toString("utf8");
        buffer = buffer.subarray(frameEnd);
        try {
          const parsed = JSON.parse(bodyStr);
          const reply = await handleMcpJsonRpcRequest(parsed, { cwd, env });
          sendResponse(reply);
        } catch {
          sendResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        }
      } else {
        const nl = buffer.indexOf(0x0a);
        if (nl === -1) return;
        const line = buffer.subarray(0, nl).toString("utf8").trim();
        buffer = buffer.subarray(nl + 1);
        if (!line) continue;
        try {
          const parsed = JSON.parse(line);
          const reply = await handleMcpJsonRpcRequest(parsed, { cwd, env });
          sendResponse(reply);
        } catch {
          sendResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        }
      }
    }
  };

  stdin.on("data", (chunk) => {
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
    buffer = Buffer.concat([buffer, bufChunk]);
    drainBuffer();
  });
}
