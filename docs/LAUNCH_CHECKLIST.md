# PareMCP Launch & Distribution Checklist

## 1. Package Publishing (npm org `@pare-mcp` + PyPI `pare-mcp`)

```bash
# TypeScript CLI (unscoped pare-mcp or pare-mcp-proxy)
cd packages/mcp-ts
npm run build && npm test
npm publish --access public

# Python CLI + @pare_tool decorator
cd packages/mcp-py
uv build
uv publish
```

## 2. Ecosystem & Directory Listings

- [ ] **Official MCP Registry**: Publish using [`server.json`](../server.json) via `mcp-publisher publish`.
- [ ] **Smithery**: Submit `github.com/paremcp/pare-mcp` with `npx -y pare-mcp-proxy wrap -- ...`.
- [ ] **Glama & mcp.so**: Submit repository URL + link to `benchmarks/RESULTS.md`.
- [ ] **x402scan / MPP Directory**: Register `https://api.paremcp.dev/v1/pare` and `/v1/billing/x402-session` (\$0.05 bundle = 250 calls @ \$0.0002/call).

## 3. Record 15-Second Terminal Demo GIF

```bash
# Using asciinema + agg (or vhs)
python benchmarks/demo_terminal.py
```

Shows a 25-PR GitHub MCP response dropping from **17,527 → 1,697 tokens (90.3% saved)** in ~13ms with zero LLM cost.

## 4. Launch Post Copy (Show HN / Reddit / X)

### Show HN Title
> Show HN: PareMCP – Drop-in proxy that cuts MCP tool output tokens by 70–90% in <15ms

### Show HN / r/ClaudeAI / r/mcp Body
> Every time Claude Code or Cursor calls a GitHub, Jira, Confluence, or Playwright MCP server, the tool dumps 10k–20k tokens of verbose JSON metadata (`node_id`, `_links`, `avatar_url`, repeated keys, HTML boilerplate) into context.
>
> We built **PareMCP** (`paremcp.dev`), a paper-thin open-source MCP wrapper (`npx -y pare-mcp-proxy wrap -- ...`) backed by a zero-retention serverless compression engine:
>
> - **90.3% saved** on GitHub PR lists (`17,527 → 1,697` tokens, 13ms)
> - **86.8% saved** on Jira search (`10,141 → 1,335` tokens, 9ms)
> - **90.4% saved** on Playwright HTML snapshots (`2,929 → 281` tokens, 8.7ms)
> - **70.8% average reduction** across 15 top MCP servers with 100% key facts intact (reproducible benchmark suite in the repo)
>
> Key design choices for developers:
> 1. **Your credentials stay local**: `pare-mcp` runs upstream MCP servers on your machine and only forwards raw tool responses to `/v1/pare`.
> 2. **Zero-retention**: payloads are processed in memory and never logged or stored; Stage 2 caches only anonymized JSON key-path trees.
> 3. **Fail-open**: if the API ever times out or returns an error, `pare-mcp` transparently returns the original payload untouched.
> 4. **Pricing**: 2,500 free calls/mo, then \$0.0002/call prepaid credits (or x402 micro-session bundles for autonomous agents).
>
> Live playground (no signup): https://paremcp.dev
> Open-source wrapper + 15-server benchmarks: https://github.com/paremcp/pare-mcp
