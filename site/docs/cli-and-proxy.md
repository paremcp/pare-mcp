# CLI & Stdio Proxy

> Complete reference for pare-mcp-proxy (Node.js and Python), CLI commands, flags, environment variables, config discovery, and fail-open guarantees.

Canonical HTML: https://paremcp.dev/docs/cli-and-proxy.html
Full Docs Index: https://paremcp.dev/llms.txt

Both `pare-mcp-proxy` clients (npm for Node.js `>= 20` and PyPI for Python `>= 3.11`) are **zero-dependency, ~100–150 line transparent stdio proxies**. They contain zero local pruning logic or tokenizers so `npx -y pare-mcp-proxy` cold-starts in `< 150ms` and `uvx pare-mcp-proxy` installs in milliseconds.

## Commands

| Command | Node (`npx`) | Python (`uvx`) | Description |
| --- | :---: | :---: | --- |
| `wrap [flags] -- <cmd> [args...]` | Yes | Yes | Spawn an upstream stdio MCP server and pare `tools/call` responses |
| `login <api-key> [--api-url=<url>]` | Yes | — | Persist credentials to `~/.paremcp/config.json` (`0600` permissions) |
| `init [--config=<path>] [--server=<name>]` | Yes | — | Auto-wrap stdio MCP servers in discovered IDE configs (with `.pare.bak` backup) |
| `unwrap [--config=<path>]` | Yes | — | Restore original `command` and `args` cleanly from wrapped MCP configs |
| `stats` | Yes | — | Print cumulative pared calls, tokens saved, estimated USD saved, and cache hits |

## `wrap` Flags

Pass flags **before** the `--` separator so they are parsed by `pare-mcp-proxy` rather than forwarded to the upstream MCP server:

```bash
npx -y pare-mcp-proxy wrap \
  --format=compact \
  --timeout=1500 \
  --inject-intent \
  -- npx -y @modelcontextprotocol/server-github
```

| Flag | Values | Default | Behavior |
| --- | --- | --- | --- |
| `--format=<fmt>` | `compact`, `json`, `markdown` | Auto-adaptive (`compact` for text blocks, `json` for `structuredContent`) | Sets `X-Pare-Format` on outbound `/v1/pare` requests |
| `--inject-intent` | boolean flag | `false` | Adds optional `_pare_intent` string property to every tool's `inputSchema` in `tools/list` |
| `--timeout=<ms>` | positive integer (ms) | `1500` | Strict fail-open abort timeout per `/v1/pare` call |
| `--api-url=<url>` | HTTPS/HTTP base URL | `https://api.paremcp.dev` | Override API base URL (e.g., staging `https://api.dev.paremcp.dev` or local dev server) |

> [!NOTE]
> The Python CLI (`uvx pare-mcp-proxy wrap`) accepts the exact same `--format=`, `--inject-intent`, `--timeout=` (in milliseconds), and `--api-url=` flags.

## Environment Variables & Local Files

Precedence order for authentication and endpoint resolution:

1. Explicit CLI flag (`--api-url=...`)
2. Process environment variables
3. Saved config in `$PARE_HOME/config.json` (defaults to `~/.paremcp/config.json`, Node CLI)

| Variable | Purpose | Default |
| --- | --- | --- |
| `PARE_API_KEY` | Bearer API key (`pare_live_...` or `pare_x402_...` session token) | Value from `~/.paremcp/config.json` |
| `PARE_API_URL` | Base URL for PareMCP API | `https://api.paremcp.dev` |
| `PARE_PAYMENT_SIGNATURE` | Base64-encoded x402 v2 `PAYMENT-SIGNATURE` header for headless payment | Unset |
| `PARE_HOME` | Directory storing `config.json` and `stats.json` (Node CLI) | `~/.paremcp` |

### Auto-Discovered IDE Configs (`init` / `unwrap`)

When `--config=<path>` is omitted, `pare-mcp-proxy init` scans these standard MCP config locations:

- `~/.claude.json` (Claude Code)
- `~/.cursor/mcp.json` (Cursor)
- `~/.codeium/windsurf/mcp_config.json` (Windsurf)
- `~/Library/Application Support/Claude/claude_desktop_config.json` (Claude Desktop, macOS)
- `~/.config/Claude/claude_desktop_config.json` (Claude Desktop, Linux)

Filter to specific servers with repeatable `--server=<name>` flags:

```bash
npx -y pare-mcp-proxy init --server=github --server=jira
```

## Protocol & Safety Guarantees

### 1. Strict Fail-Open Contract
If `api.paremcp.dev` times out (`1500ms` default), encounters a network error, or returns any non-`200` status (`401`, `402`, `413`, `429`, `5xx`), `pare-mcp-proxy` returns the **untouched upstream tool output**. Your agent workflow never fails because of compression.

### 2. Short-Payload & Error Bypass
- Payloads shorter than **120 characters** are returned immediately without a network call.
- MCP tool responses with `"isError": true` are passed through unmodified so stack traces and error messages stay intact.

### 3. Prompt-Cache Preservation (`tools/list`)
By default, `pare-mcp-proxy` passes `tools/list` responses through **byte-for-byte unchanged**. Modifying tool schemas invalidates LLM provider prompt-prefix caches, so `_pare_intent` injection is strictly opt-in via `--inject-intent`.

When `--inject-intent` is enabled:
1. `pare-mcp-proxy` appends `_pare_intent` (`type: "string"`) to each tool's `inputSchema.properties`.
2. On `tools/call`, `pare-mcp-proxy` extracts `_pare_intent` into the `X-Agent-Intent` HTTP header and **strips `_pare_intent` from `params.arguments`** before forwarding the JSON-RPC message to the upstream MCP server (so strict upstream schemas never reject unknown parameters).

### 4. MCP `structuredContent` Safety
When an upstream MCP tool returns `result.structuredContent`, the proxy sends `X-Pare-Structured: true`, forcing `api.paremcp.dev` to emit strictly valid JSON. The proxy parses the response with `JSON.parse()` / `json.loads()` and fails open to the original `structuredContent` if parsing ever fails.
