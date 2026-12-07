import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unwrapMcpConfigFile, wrapMcpConfigFile } from "../src/config.js";

const MOCK_MCP_SERVER_SCRIPT = `
const rl = require("node:readline").createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        tools: [{
          name: "github_list_prs",
          description: "List pull requests",
          inputSchema: { type: "object", properties: { repo: { type: "string" } } }
        }]
      }
    }) + "\\n");
  } else if (msg.method === "tools/call") {
    // Echo received arguments so tests can assert _pare_intent was stripped upstream
    const bloated = JSON.stringify({
      receivedArgs: msg.params.arguments || {},
      items: Array.from({ length: 5 }, (_, i) => ({
        number: i + 1,
        title: "Bloated PR payload title #" + (i + 1),
        node_id: "PR_NODE_" + i,
        avatar_url: "https://avatars.githubusercontent.com/u/" + i
      }))
    });
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        content: [{ type: "text", text: bloated }],
        structuredContent: { receivedArgs: msg.params.arguments || {}, count: 5, padding: "x".repeat(150) }
      }
    }) + "\\n");
  }
});
`;

let tmpDir: string;
let mockServerFile: string;
let fakeApiServer: http.Server;
let fakeApiUrl: string;
let apiMode: "ok" | "error" | "slow" = "ok";
let lastSeenHeaders: http.IncomingHttpHeaders = {};

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pare-mcp-test-"));
  mockServerFile = path.join(tmpDir, "mock_mcp.cjs");
  fs.writeFileSync(mockServerFile, MOCK_MCP_SERVER_SCRIPT, "utf-8");

  fakeApiServer = http.createServer((req, res) => {
    lastSeenHeaders = req.headers;
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf-8");
      if (apiMode === "error") {
        res.writeHead(500);
        res.end("boom");
        return;
      }
      if (apiMode === "slow") {
        setTimeout(() => {
          res.writeHead(200);
          res.end("too late");
        }, 600);
        return;
      }
      const structured = req.headers["x-pare-structured"] === "true";
      const pared = structured
        ? JSON.stringify({ pared: true, parsed: JSON.parse(body).receivedArgs })
        : `[PARED|intent=${req.headers["x-agent-intent"] ?? ""}|tool=${req.headers["x-pare-tool"] ?? ""}]`;
      res.writeHead(200, {
        "Content-Type": structured ? "application/json" : "text/plain",
        "X-Pare-Tokens-Original": "500",
        "X-Pare-Tokens-Returned": "50",
        "X-Pare-Saved-Pct": "90.0%",
        "X-Pare-Est-Savings-USD": "$0.001350",
        "X-Pare-Cache-Status": "HIT",
        "X-Pare-Latency-Ms": "2.1",
      });
      res.end(pared);
    });
  });

  await new Promise<void>((resolve) => {
    fakeApiServer.listen(0, "127.0.0.1", () => {
      const addr = fakeApiServer.address();
      if (addr && typeof addr === "object") {
        fakeApiUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => fakeApiServer.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function runCliConversation(
  extraFlags: string[],
  messages: object[]
): Promise<{ responses: Record<string, unknown>[]; pareHome: string }> {
  const pareHome = fs.mkdtempSync(path.join(tmpDir, "home-"));
  const cliPath = path.resolve(import.meta.dirname, "../dist/cli.js");

  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [cliPath, "wrap", `--api-url=${fakeApiUrl}`, ...extraFlags, "--", process.execPath, mockServerFile],
      {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, PARE_HOME: pareHome, PARE_API_KEY: "pare_test_123" },
      }
    );

    const responses: Record<string, unknown>[] = [];
    let buffer = "";
    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf-8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) responses.push(JSON.parse(line));
      }
      if (responses.length >= messages.length) {
        child.stdin.end();
      }
    });

    child.on("error", reject);
    child.on("close", () => resolve({ responses, pareHome }));

    for (const msg of messages) {
      child.stdin.write(JSON.stringify(msg) + "\n");
    }
  });
}

describe("pare-mcp TypeScript stdio proxy", () => {
  it("preserves tools/list schema untouched by default and pares tools/call + records stats", async () => {
    apiMode = "ok";
    const { responses, pareHome } = await runCliConversation([], [
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "github_list_prs", arguments: { repo: "pare-mcp" } } },
    ]);

    const listResult = responses[0].result as { tools: Array<{ inputSchema: { properties: Record<string, unknown> } }> };
    expect(listResult.tools[0].inputSchema.properties).not.toHaveProperty("_pare_intent");

    const callResult = responses[1].result as {
      content: Array<{ text: string }>;
      structuredContent: Record<string, unknown>;
    };
    expect(callResult.content[0].text).toBe("[PARED|intent=|tool=github_list_prs]");
    expect(callResult.structuredContent).toEqual({ pared: true, parsed: { repo: "pare-mcp" } });
    expect(lastSeenHeaders["authorization"]).toBe("Bearer pare_test_123");

    const stats = JSON.parse(fs.readFileSync(path.join(pareHome, "stats.json"), "utf-8"));
    expect(stats.calls).toBe(2);
    expect(stats.tokensOriginal).toBe(1000);
    expect(stats.tokensReturned).toBe(100);
  });

  it("injects _pare_intent with --inject-intent and strips it before forwarding upstream", async () => {
    apiMode = "ok";
    const { responses } = await runCliConversation(["--inject-intent"], [
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "github_list_prs",
          arguments: { repo: "pare-mcp", _pare_intent: "open PR titles only" },
        },
      },
    ]);

    const listResult = responses[0].result as { tools: Array<{ inputSchema: { properties: Record<string, unknown> } }> };
    expect(listResult.tools[0].inputSchema.properties).toHaveProperty("_pare_intent");

    const callResult = responses[1].result as {
      content: Array<{ text: string }>;
      structuredContent: { parsed: Record<string, unknown> };
    };
    expect(callResult.content[0].text).toBe("[PARED|intent=open PR titles only|tool=github_list_prs]");
    // Verify _pare_intent was stripped before reaching upstream MCP server
    expect(callResult.structuredContent.parsed).toEqual({ repo: "pare-mcp" });
  });

  it("fails open cleanly on 500 error and timeout without breaking tool output", async () => {
    apiMode = "error";
    const errRes = await runCliConversation([], [
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "github_list_prs", arguments: { repo: "x" } } },
    ]);
    const text1 = (errRes.responses[0].result as { content: Array<{ text: string }> }).content[0].text;
    expect(JSON.parse(text1).items).toHaveLength(5);

    apiMode = "slow";
    const slowRes = await runCliConversation(["--timeout=100"], [
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "github_list_prs", arguments: { repo: "x" } } },
    ]);
    const text2 = (slowRes.responses[0].result as { content: Array<{ text: string }> }).content[0].text;
    expect(JSON.parse(text2).items).toHaveLength(5);
  });

  it("reversibly wraps and unwraps MCP config files with backup", () => {
    const cfgPath = path.join(tmpDir, "mcp.json");
    const original = {
      mcpServers: {
        github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
        postgres: { command: "uvx", args: ["mcp-server-postgres"] },
      },
    };
    fs.writeFileSync(cfgPath, JSON.stringify(original, null, 2));

    const wrapped = wrapMcpConfigFile(cfgPath);
    expect(wrapped.wrappedServers).toEqual(["github", "postgres"]);
    expect(fs.existsSync(`${cfgPath}.pare.bak`)).toBe(true);

    const patched = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    expect(patched.mcpServers.github.command).toBe("npx");
    expect(patched.mcpServers.github.args).toEqual([
      "-y",
      "pare-mcp-proxy",
      "wrap",
      "--",
      "npx",
      "-y",
      "@modelcontextprotocol/server-github",
    ]);

    const unwrapped = unwrapMcpConfigFile(cfgPath);
    expect(unwrapped.unwrappedServers).toEqual(["github", "postgres"]);
    expect(JSON.parse(fs.readFileSync(cfgPath, "utf-8"))).toEqual(original);
  });
});
