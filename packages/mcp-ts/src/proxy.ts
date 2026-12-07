/**
 * Paper-thin MCP stdio proxy (~150 lines, zero local pruning logic).
 * Intercepts tools/call responses, forwards raw payloads to api.paremcp.dev,
 * and returns slimmed outputs with fail-open safety.
 */

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { parePayload, type PareFormat, type PareStatsDelta } from "./sdk.js";

export interface ProxyOptions {
  command: string;
  args: string[];
  apiUrl?: string;
  apiKey?: string;
  format?: PareFormat;
  injectIntent?: boolean;
  timeoutMs?: number;
  onStats?: (delta: PareStatsDelta) => void;
}

interface PendingCall {
  method: string;
  toolName?: string;
  intent?: string;
}

const INTENT_FIELD = "_pare_intent";

function injectIntentIntoToolsList(msg: Record<string, unknown>): void {
  const result = msg.result as Record<string, unknown> | undefined;
  const tools = result?.tools;
  if (!Array.isArray(tools)) return;
  for (const tool of tools) {
    if (!tool || typeof tool !== "object") continue;
    const schema = (tool as Record<string, unknown>).inputSchema as
      | Record<string, unknown>
      | undefined;
    if (!schema || typeof schema !== "object") continue;
    const props = (schema.properties as Record<string, unknown> | undefined) ?? {};
    if (!(INTENT_FIELD in props)) {
      schema.properties = {
        ...props,
        [INTENT_FIELD]: {
          type: "string",
          description: "Optional brief note of which fields you need from this tool output.",
        },
      };
    }
  }
}

async function pareToolCallResponse(
  msg: Record<string, unknown>,
  pending: PendingCall,
  opts: ProxyOptions
): Promise<void> {
  const result = msg.result as Record<string, unknown> | undefined;
  if (!result || typeof result !== "object" || result.isError === true) return;

  const content = result.content;
  if (Array.isArray(content)) {
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block as Record<string, unknown>;
      if (b.type === "text" && typeof b.text === "string") {
        const out = await parePayload(b.text, {
          apiUrl: opts.apiUrl,
          apiKey: opts.apiKey,
          tool: pending.toolName,
          intent: pending.intent,
          format: opts.format,
          timeoutMs: opts.timeoutMs,
        });
        if (out.pared) {
          b.text = out.text;
          if (out.stats) opts.onStats?.(out.stats);
        }
      }
    }
  }

  // Preserve valid JSON whenever MCP structuredContent is present
  if (result.structuredContent !== undefined && result.structuredContent !== null) {
    const rawStructured = JSON.stringify(result.structuredContent);
    const out = await parePayload(rawStructured, {
      apiUrl: opts.apiUrl,
      apiKey: opts.apiKey,
      tool: pending.toolName,
      intent: pending.intent,
      structured: true,
      timeoutMs: opts.timeoutMs,
    });
    if (out.pared) {
      try {
        result.structuredContent = JSON.parse(out.text);
        if (out.stats) opts.onStats?.(out.stats);
      } catch {
        // Fail open: keep original structuredContent if response isn't valid JSON
      }
    }
  }
}

export function runStdioProxy(opts: ProxyOptions): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(opts.command, opts.args, {
      stdio: ["pipe", "pipe", "inherit"],
      env: process.env,
    });

    const pending = new Map<string, PendingCall>();
    let outQueue = Promise.resolve();

    const stdinRl = createInterface({ input: process.stdin, crlfDelay: Infinity });
    stdinRl.on("line", (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line) as Record<string, unknown>;
        const method = typeof msg.method === "string" ? msg.method : "";
        const idKey = msg.id !== undefined ? String(msg.id) : undefined;

        if (method === "tools/list" && idKey !== undefined) {
          pending.set(idKey, { method });
        } else if (method === "tools/call" && idKey !== undefined) {
          const params = (msg.params ?? {}) as Record<string, unknown>;
          const toolName = typeof params.name === "string" ? params.name : undefined;
          let intent: string | undefined;

          if (params.arguments && typeof params.arguments === "object") {
            const args = params.arguments as Record<string, unknown>;
            if (typeof args[INTENT_FIELD] === "string") {
              intent = args[INTENT_FIELD];
              delete args[INTENT_FIELD]; // Strip before forwarding to upstream MCP server
            }
          }
          pending.set(idKey, { method, toolName, intent });
          child.stdin.write(`${JSON.stringify(msg)}\n`);
          return;
        }
      } catch {
        // Non-JSON line: pass through untouched
      }
      child.stdin.write(`${line}\n`);
    });

    stdinRl.on("close", () => {
      child.stdin.end();
    });

    const stdoutRl = createInterface({ input: child.stdout, crlfDelay: Infinity });
    stdoutRl.on("line", (line) => {
      outQueue = outQueue.then(async () => {
        if (!line.trim()) return;
        try {
          const msg = JSON.parse(line) as Record<string, unknown>;
          const idKey = msg.id !== undefined ? String(msg.id) : undefined;
          const req = idKey !== undefined ? pending.get(idKey) : undefined;
          if (idKey !== undefined && req) {
            pending.delete(idKey);
            if (req.method === "tools/list" && opts.injectIntent) {
              injectIntentIntoToolsList(msg);
            } else if (req.method === "tools/call") {
              await pareToolCallResponse(msg, req, opts);
            }
            process.stdout.write(`${JSON.stringify(msg)}\n`);
            return;
          }
        } catch {
          // Pass through untouched
        }
        process.stdout.write(`${line}\n`);
      });
    });

    child.on("close", (code) => {
      outQueue.finally(() => resolve(code ?? 0));
    });
    child.on("error", (err) => {
      process.stderr.write(`[pare-mcp] Failed to spawn upstream MCP server: ${err.message}\n`);
      resolve(1);
    });
  });
}
