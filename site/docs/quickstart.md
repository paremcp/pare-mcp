# Quickstart

> Cut MCP tool output tokens by 70-90% in under 30 seconds with Claude Code, Cursor, Windsurf, Python, or direct HTTP.

Canonical HTML: https://paremcp.dev/docs/quickstart.html
Full Docs Index: https://paremcp.dev/llms.txt

PareMCP sits between your AI agent and bloated upstream tools (GitHub, Jira, Confluence, Playwright, Stripe, Slack, Postgres) and strips 70–90% of redundant metadata in ~6ms before it enters your LLM context window.

> [!IMPORTANT]
> **Credentials stay strictly local.** `pare-mcp-proxy` spawns your upstream MCP servers on your machine and forwards *only* raw tool response payloads to `https://api.paremcp.dev/v1/pare`. Payloads are pruned in volatile memory with zero retention.

## 1. Get a Free API Key (2,500 Calls/Month)

You can issue a free API key immediately from the homepage at [paremcp.dev/#billing](https://paremcp.dev/#billing), or programmatically with a single `curl` call:

```bash
curl -sS -X POST https://api.paremcp.dev/v1/accounts/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"you@company.dev"}'
```

Response (`201 Created`):

```json
{
  "account_id": "acct_8f3a1c2d9e4b7a10",
  "api_key": "pare_live_...",
  "free_monthly_calls": 2500,
  "note": "Save this API key now — PareMCP stores only a one-way SHA-256 hash."
}
```

> [!TIP]
> **Autonomous agent with no account?** Skip signup entirely and settle $0.05 USDC on Base via [HTTP 402 (x402 v2)](https://paremcp.dev/docs/x402-autonomous.md) to mint an instant 250-call bearer token.

## 2. Auto-Wrap Claude Code, Cursor, Windsurf, or Claude Desktop

Save your API key once and let `pare-mcp-proxy` wrap your existing stdio MCP configs automatically. It writes a `.pare.bak` backup before modifying any file and is 100% reversible:

```bash
npx -y pare-mcp-proxy login pare_live_...
npx -y pare-mcp-proxy init
```

Restart your IDE or agent host, run a few MCP tool calls, and inspect your cumulative savings:

```bash
npx -y pare-mcp-proxy stats
```

To roll back cleanly at any time:

```bash
npx -y pare-mcp-proxy unwrap
```

## 3. Manual MCP Server Wrapping

Prefer to edit your MCP config file directly (or wrap a single server)? Prefix any stdio MCP command with `npx -y pare-mcp-proxy wrap --`:

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": [
        "-y",
        "pare-mcp-proxy",
        "wrap",
        "--",
        "npx",
        "-y",
        "@modelcontextprotocol/server-github"
      ],
      "env": {
        "PARE_API_KEY": "pare_live_...",
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_..."
      }
    }
  }
}
```

### Python (`uvx`) MCP Proxy

For Python-native environments (`>= 3.11`, zero dependencies):

```bash
PARE_API_KEY=pare_live_... uvx pare-mcp-proxy wrap -- uvx mcp-server-postgres postgresql://...
```

## 4. Direct HTTP Verification

Confirm the compression API end-to-end and inspect the `X-Pare-*` telemetry headers:

```bash
curl -i -sS https://api.paremcp.dev/v1/pare \
  -H "Authorization: Bearer pare_live_..." \
  -H "Content-Type: application/json" \
  -H "X-Pare-Tool: github:list_pull_requests" \
  -H "X-Agent-Intent: open PR numbers, titles, and authors" \
  -d '[{"number":42,"title":"Fix auth retry","state":"open","node_id":"PR_kwDO123","avatar_url":"https://avatars.githubusercontent.com/u/1","followers_url":"https://api.github.com/users/a/followers","user":{"login":"alice","site_admin":false,"gravatar_id":""},"_links":{"self":{"href":"https://api.github.com/pulls/42"}}}]'
```

Look for these response headers:

```text
X-Pare-Tokens-Original: 112
X-Pare-Tokens-Returned: 24
X-Pare-Saved-Pct: 78.6%
X-Pare-Est-Savings-USD: $0.000264
X-Pare-Cache-Status: DETERMINISTIC
X-Pare-Latency-Ms: 4.18
X-Pare-Format-Used: compact
```

## Next Steps

- Power-user CLI flags, config paths, and fail-open behavior: [CLI & Stdio Proxy](https://paremcp.dev/docs/cli-and-proxy.md)
- LangGraph, CrewAI, PydanticAI, and Node/TS SDKs: [SDKs & Agent Frameworks](https://paremcp.dev/docs/sdk-and-frameworks.md)
- Complete HTTP endpoints, headers, and error codes: [HTTP API Reference](https://paremcp.dev/docs/http-api.md)
- Zero-account autonomous billing: [Autonomous Agents (x402)](https://paremcp.dev/docs/x402-autonomous.md)
