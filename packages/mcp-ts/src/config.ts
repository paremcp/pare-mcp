/**
 * Local developer configuration, stats tracking, and reversible MCP client patching
 * for Claude Code, Claude Desktop, Cursor, and Windsurf.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PareStatsDelta } from "./sdk.js";

export interface LocalConfig {
  apiKey?: string;
  apiUrl?: string;
}

export interface CumulativeStats {
  calls: number;
  tokensOriginal: number;
  tokensReturned: number;
  estSavingsUsd: number;
  cacheHits: number;
  updatedAt: string;
}

export function getPareDir(): string {
  return process.env.PARE_HOME ?? path.join(os.homedir(), ".paremcp");
}

export function loadLocalConfig(): LocalConfig {
  const file = path.join(getPareDir(), "config.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as LocalConfig;
  } catch {
    return {};
  }
}

export function saveLocalConfig(cfg: LocalConfig): string {
  const dir = getPareDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, "config.json");
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  return file;
}

export function loadStats(): CumulativeStats {
  const file = path.join(getPareDir(), "stats.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as CumulativeStats;
  } catch {
    return {
      calls: 0,
      tokensOriginal: 0,
      tokensReturned: 0,
      estSavingsUsd: 0,
      cacheHits: 0,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function recordStats(delta: PareStatsDelta): void {
  try {
    const dir = getPareDir();
    fs.mkdirSync(dir, { recursive: true });
    const current = loadStats();
    const updated: CumulativeStats = {
      calls: current.calls + 1,
      tokensOriginal: current.tokensOriginal + delta.tokensOriginal,
      tokensReturned: current.tokensReturned + delta.tokensReturned,
      estSavingsUsd: current.estSavingsUsd + delta.estSavingsUsd,
      cacheHits: current.cacheHits + (delta.cacheStatus === "HIT" ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(dir, "stats.json"), JSON.stringify(updated, null, 2) + "\n");
  } catch {
    // Best-effort stats persistence
  }
}

export interface PatchSummary {
  configPath: string;
  backupPath?: string;
  wrappedServers: string[];
  skippedServers: string[];
}

interface McpServerEntry {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  [key: string]: unknown;
}

function isAlreadyWrapped(entry: McpServerEntry): boolean {
  const cmd = entry.command ?? "";
  const args = entry.args ?? [];
  return (
    cmd === "pare-mcp-proxy" ||
    cmd === "pare-mcp" ||
    (cmd === "npx" &&
      args.some(
        (a) =>
          a === "pare-mcp-proxy" ||
          a.startsWith("pare-mcp-proxy@") ||
          a === "@pare-mcp/cli" ||
          a.startsWith("@pare-mcp/cli@")
      ))
  );
}

/**
 * Wrap stdio servers inside an MCP config file (mcpServers) with `npx -y pare-mcp-proxy wrap -- ...`.
 * Creates a `.pare.bak` backup on first wrap for lossless rollback via `unwrapMcpConfigFile`.
 */
export function wrapMcpConfigFile(configPath: string, serverFilter?: string[]): PatchSummary {
  const raw = fs.readFileSync(configPath, "utf-8");
  const json = JSON.parse(raw) as { mcpServers?: Record<string, McpServerEntry> };
  const servers = json.mcpServers;
  if (!servers || typeof servers !== "object") {
    return { configPath, wrappedServers: [], skippedServers: [] };
  }

  const backupPath = `${configPath}.pare.bak`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, raw, "utf-8");
  }

  const wrappedServers: string[] = [];
  const skippedServers: string[] = [];

  for (const [name, entry] of Object.entries(servers)) {
    if (serverFilter && serverFilter.length > 0 && !serverFilter.includes(name)) {
      skippedServers.push(name);
      continue;
    }
    if (!entry || typeof entry.command !== "string" || isAlreadyWrapped(entry)) {
      skippedServers.push(name);
      continue;
    }
    const origCmd = entry.command;
    const origArgs = Array.isArray(entry.args) ? entry.args : [];
    entry.command = "npx";
    entry.args = ["-y", "pare-mcp-proxy", "wrap", "--", origCmd, ...origArgs];
    wrappedServers.push(name);
  }

  fs.writeFileSync(configPath, JSON.stringify(json, null, 2) + "\n", "utf-8");
  return { configPath, backupPath, wrappedServers, skippedServers };
}

/**
 * Unwrap pare-mcp from an MCP config file (restores original command/args cleanly).
 */
export function unwrapMcpConfigFile(configPath: string): { unwrappedServers: string[] } {
  const raw = fs.readFileSync(configPath, "utf-8");
  const json = JSON.parse(raw) as { mcpServers?: Record<string, McpServerEntry> };
  const servers = json.mcpServers;
  if (!servers || typeof servers !== "object") {
    return { unwrappedServers: [] };
  }

  const unwrappedServers: string[] = [];
  for (const [name, entry] of Object.entries(servers)) {
    if (!entry || !isAlreadyWrapped(entry) || !Array.isArray(entry.args)) continue;
    const sepIdx = entry.args.indexOf("--");
    if (sepIdx !== -1 && sepIdx + 1 < entry.args.length) {
      entry.command = entry.args[sepIdx + 1];
      entry.args = entry.args.slice(sepIdx + 2);
      unwrappedServers.push(name);
    }
  }

  fs.writeFileSync(configPath, JSON.stringify(json, null, 2) + "\n", "utf-8");
  return { unwrappedServers };
}

export function discoverMcpConfigPaths(): string[] {
  const home = os.homedir();
  const candidates = [
    path.join(home, ".claude.json"),
    path.join(home, ".cursor", "mcp.json"),
    path.join(home, ".codeium", "windsurf", "mcp_config.json"),
    path.join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json"),
    path.join(home, ".config", "Claude", "claude_desktop_config.json"),
  ];
  return candidates.filter((p) => fs.existsSync(p));
}
