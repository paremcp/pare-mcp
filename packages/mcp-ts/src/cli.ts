#!/usr/bin/env node
/**
 * pare-mcp CLI entrypoint:
 *   npx -y pare-mcp wrap [--format=compact|json|markdown] [--inject-intent] -- <cmd> [args...]
 *   npx pare-mcp init [--config=<path>] [--server=<name>]
 *   npx pare-mcp unwrap [--config=<path>]
 *   npx pare-mcp login <api-key> [--api-url=<url>]
 *   npx pare-mcp stats
 */

import {
  discoverMcpConfigPaths,
  loadLocalConfig,
  loadStats,
  recordStats,
  saveLocalConfig,
  unwrapMcpConfigFile,
  wrapMcpConfigFile,
} from "./config.js";
import { runStdioProxy } from "./proxy.js";
import { DEFAULT_TIMEOUT_MS, type PareFormat } from "./sdk.js";

function printHelp(): void {
  process.stdout.write(
    [
      "pare-mcp-proxy — Cut MCP tool output tokens by 70-90% via paremcp.dev",
      "",
      "Usage:",
      "  npx -y pare-mcp-proxy wrap [options] -- <mcp-command> [args...]",
      "  npx -y pare-mcp-proxy init [--config=<path>] [--server=<name>]",
      "  npx -y pare-mcp-proxy unwrap [--config=<path>]",
      "  npx -y pare-mcp-proxy login <api-key> [--api-url=<url>]",
      "  npx -y pare-mcp-proxy stats",
      "",
      "Wrap Options:",
      "  --format=compact|json|markdown  Output format (default: auto-adaptive compact)",
      "  --inject-intent                 Add optional _pare_intent field to wrapped tools",
      "  --timeout=<ms>                  Fail-open API timeout in ms (default: 1500)",
      "  --api-url=<url>                 Override API URL (default: https://api.paremcp.dev)",
      "",
    ].join("\n")
  );
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];

  if (!cmd || cmd === "-h" || cmd === "--help") {
    printHelp();
    process.exit(0);
  }

  if (cmd === "wrap") {
    const rest = argv.slice(1);
    const sepIdx = rest.indexOf("--");
    const flagArgs = sepIdx === -1 ? [] : rest.slice(0, sepIdx);
    const target = sepIdx === -1 ? rest : rest.slice(sepIdx + 1);

    if (target.length === 0) {
      process.stderr.write("Error: missing upstream MCP command. Example: pare-mcp wrap -- npx -y @modelcontextprotocol/server-github\n");
      process.exit(1);
    }

    const saved = loadLocalConfig();
    let format: PareFormat | undefined;
    let injectIntent = false;
    let timeoutMs = DEFAULT_TIMEOUT_MS;
    let apiUrl = saved.apiUrl;

    for (const flag of flagArgs) {
      if (flag.startsWith("--format=")) {
        const val = flag.slice("--format=".length);
        if (val === "compact" || val === "json" || val === "markdown") format = val;
      } else if (flag === "--inject-intent") {
        injectIntent = true;
      } else if (flag.startsWith("--timeout=")) {
        const parsed = Number.parseInt(flag.slice("--timeout=".length), 10);
        if (Number.isFinite(parsed) && parsed > 0) timeoutMs = parsed;
      } else if (flag.startsWith("--api-url=")) {
        apiUrl = flag.slice("--api-url=".length);
      }
    }

    const exitCode = await runStdioProxy({
      command: target[0],
      args: target.slice(1),
      apiUrl,
      apiKey: process.env.PARE_API_KEY ?? saved.apiKey,
      format,
      injectIntent,
      timeoutMs,
      onStats: recordStats,
    });
    process.exit(exitCode);
  }

  if (cmd === "login") {
    const key = argv[1];
    if (!key || key.startsWith("-")) {
      process.stderr.write("Usage: pare-mcp login <api-key> [--api-url=<url>]\n");
      process.exit(1);
    }
    const existing = loadLocalConfig();
    const apiUrlArg = argv.find((a) => a.startsWith("--api-url="))?.slice("--api-url=".length);
    const savedPath = saveLocalConfig({
      ...existing,
      apiKey: key.trim(),
      ...(apiUrlArg ? { apiUrl: apiUrlArg } : {}),
    });
    process.stdout.write(`Saved PareMCP credentials to ${savedPath}\n`);
    process.exit(0);
  }

  if (cmd === "stats") {
    const s = loadStats();
    const saved = Math.max(0, s.tokensOriginal - s.tokensReturned);
    const pct = s.tokensOriginal > 0 ? ((saved / s.tokensOriginal) * 100).toFixed(1) : "0.0";
    process.stdout.write(
      [
        "PareMCP Local Savings",
        `  Pared tool calls : ${s.calls.toLocaleString()}`,
        `  Tokens saved     : ${saved.toLocaleString()} (${pct}% reduction)`,
        `  Original -> Pared: ${s.tokensOriginal.toLocaleString()} -> ${s.tokensReturned.toLocaleString()}`,
        `  Est. LLM savings : $${s.estSavingsUsd.toFixed(4)}`,
        `  Schema cache hits: ${s.cacheHits.toLocaleString()}`,
      ].join("\n") + "\n"
    );
    process.exit(0);
  }

  if (cmd === "init" || cmd === "unwrap") {
    const explicitConfig = argv.find((a) => a.startsWith("--config="))?.slice("--config=".length);
    const servers = argv
      .filter((a) => a.startsWith("--server="))
      .map((a) => a.slice("--server=".length));
    const paths = explicitConfig ? [explicitConfig] : discoverMcpConfigPaths();

    if (paths.length === 0) {
      process.stderr.write("No Claude/Cursor/Windsurf MCP config found. Pass --config=<path>.\n");
      process.exit(1);
    }

    for (const cfgPath of paths) {
      if (cmd === "init") {
        const res = wrapMcpConfigFile(cfgPath, servers.length > 0 ? servers : undefined);
        process.stdout.write(
          `Wrapped ${res.wrappedServers.length} server(s) in ${res.configPath}` +
            (res.backupPath ? ` (backup: ${res.backupPath})` : "") +
            "\n"
        );
      } else {
        const res = unwrapMcpConfigFile(cfgPath);
        process.stdout.write(`Unwrapped ${res.unwrappedServers.length} server(s) in ${cfgPath}\n`);
      }
    }
    process.exit(0);
  }

  process.stderr.write(`Unknown command: ${cmd}\n`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  process.stderr.write(`[pare-mcp] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
