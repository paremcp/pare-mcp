# pare-mcp-proxy

Paper-thin, zero-dependency MCP stdio proxy that cuts tool output tokens by **70–90%** via [paremcp.dev](https://paremcp.dev).

## 30-Second Quickstart (Claude Code, Cursor, Windsurf, Claude Desktop)

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": [
        "-y", "pare-mcp-proxy", "wrap", "--",
        "npx", "-y", "@modelcontextprotocol/server-github"
      ],
      "env": {
        "PARE_API_KEY": "pare_live_...",
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_..."
      }
    }
  }
}
```

Or auto-wrap existing IDE configs (reversible with `.pare.bak`):

```bash
npx -y pare-mcp-proxy login pare_live_...
npx -y pare-mcp-proxy init
npx -y pare-mcp-proxy stats
npx -y pare-mcp-proxy unwrap
```

- **Credentials stay local**: Upstream MCP servers run on your machine; only raw tool output goes to `https://api.paremcp.dev/v1/pare`.
- **Zero retention**: In-memory compression only; never logs or stores raw payload values.
- **Fail-open**: 1.5s default timeout (`--timeout`); transparently returns original output on any network/API error.

Full docs & 15-server benchmarks: [github.com/paremcp/pare-mcp](https://github.com/paremcp/pare-mcp) & [paremcp.dev](https://paremcp.dev).
