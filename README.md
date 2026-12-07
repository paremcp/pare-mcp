# pare-mcp

> Cut MCP & agent tool-output token bloat by **70–90%** in **< 25ms** — drop-in, zero-retention, fail-open.

Powered by [paremcp.dev](https://paremcp.dev).

![PareMCP 15-second terminal demo: 17,527 raw MCP tokens compressed to 1,697 (Stage 1) and 408 (Stage 2 cache HIT)](docs/demo.gif)

## 30-Second Quickstart (Claude Code, Cursor, Windsurf, Claude Desktop)

Wrap any existing stdio MCP server in one line with zero local dependencies:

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

Or auto-wrap your existing IDE configs (creates a `.pare.bak` backup and is 100% reversible):

```bash
npx -y pare-mcp-proxy login pare_live_...
npx -y pare-mcp-proxy init
npx -y pare-mcp-proxy stats      # See cumulative tokens & LLM dollars saved
npx -y pare-mcp-proxy unwrap     # Clean rollback anytime
```

## Why Developers Keep It Turned On

- **Your credentials stay local**: `pare-mcp-proxy` executes your upstream MCP servers on your machine and forwards *only* the raw tool output to `api.paremcp.dev/v1/pare`.
- **Zero-retention by architecture**: Payloads are compressed in memory and never logged or stored. Stage 2 caches only anonymized JSON key-path schemas.
- **Fail-open guarantee**: Strict 1.5s default timeout (configurable via `--timeout`). If `api.paremcp.dev` is ever slow, unreachable, or out of credits, `pare-mcp-proxy` transparently returns the original untouched tool output so agent runs never break.
- **Auto-adaptive output**: Emits ultra-compact header-once tabular text for LLM `text` blocks and strictly valid pruned JSON for `structuredContent` (or pass `--format=json|compact|markdown`).
- **Prompt-cache friendly**: Leaves upstream `tools/list` schemas untouched by default; pass `--inject-intent` to let models supply an optional `_pare_intent` hint (stripped before reaching upstream MCP servers).

## Python (`uvx pare-mcp-proxy` & `@pare_tool`)

```bash
uvx pare-mcp-proxy wrap -- uvx mcp-server-postgres postgresql://...
```

For **LangGraph, CrewAI, and PydanticAI**:

```python
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    ...
```

## Benchmarks (Top 15 MCP Servers)

Pure Stage 1 deterministic pruning (zero LLM calls, **100% key facts preserved**, **6.18ms median latency**):

| MCP Server | Original Tokens | Pared Tokens | Saved |
| --- | ---: | ---: | ---: |
| **Playwright** (`browser_snapshot`) | 2,929 | 281 | **90.4%** |
| **GitHub** (`list_pull_requests`) | 17,527 | 1,697 | **90.3%** |
| **Confluence** (`search_pages`) | 6,733 | 792 | **88.2%** |
| **Jira** (`search_issues`) | 10,141 | 1,335 | **86.8%** |
| **Stripe** (`list_charges`) | 6,523 | 1,897 | **70.9%** |
| **All 15 Servers Combined** | **91,642** | **26,747** | **70.8%** |

See the full reproducible table in [`benchmarks/RESULTS.md`](benchmarks/RESULTS.md).

## Documentation & Agent Discovery

- **Human Docs**: [paremcp.dev/docs](https://paremcp.dev/docs/index.html) (source Markdown in [`docs/pages/`](docs/pages))
- **Agent Index (`llms.txt`)**: [paremcp.dev/llms.txt](https://paremcp.dev/llms.txt) and [paremcp.dev/llms-full.txt](https://paremcp.dev/llms-full.txt)
- **OpenAPI 3.1 Spec**: [paremcp.dev/openapi.json](https://paremcp.dev/openapi.json)

## Packages & Assets

- [`packages/mcp-ts`](packages/mcp-ts) — Primary TypeScript CLI (`npx -y pare-mcp-proxy`) and SDK (zero runtime dependencies, `< 150ms` cold start).
- [`packages/mcp-py`](packages/mcp-py) — Lightweight Python CLI (`uvx pare-mcp-proxy`) and `@pare_tool` decorator (stdlib-only, zero runtime dependencies).
- [`docs/pages/`](docs/pages) — Modular Markdown documentation compiled via `node scripts/build-docs.mjs` into HTML, raw `.md`, `/llms.txt`, `/llms-full.txt`, and `/openapi.json`.
- [`benchmarks/`](benchmarks) — Reproducible 15-server MCP benchmark harness + terminal demo script.
- [`site/`](site) — Static landing page, docs hub, live interactive browser playground, Zero-Retention Privacy Policy, and Terms of Service for `paremcp.dev`.
- [`server.json`](server.json) — Official MCP Registry manifest.

## License

MIT