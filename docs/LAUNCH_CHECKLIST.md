# PareMCP Launch & Distribution Checklist

## 1. Package Publishing (`pare-mcp-proxy` on npm + PyPI via OIDC)

- [x] **npm**: [`pare-mcp-proxy`](https://www.npmjs.com/package/pare-mcp-proxy) (zero-token OIDC Trusted Publishing via `.github/workflows/publish.yml`)
- [x] **PyPI**: [`pare-mcp-proxy`](https://pypi.org/project/pare-mcp-proxy/) (zero-token OIDC Trusted Publishing via `.github/workflows/publish.yml`)

Release a new version:

```bash
# Bump version in packages/mcp-ts/package.json, packages/mcp-py/pyproject.toml,
# packages/mcp-py/pare_mcp/__init__.py, and server.json, merge to main, then:
git tag -a vX.Y.Z -m "Release vX.Y.Z" && git push origin vX.Y.Z
```

## 2. Ecosystem & Directory Listings

- [x] **Official MCP Registry**: [`dev.paremcp/pare-mcp-proxy`](https://registry.modelcontextprotocol.io/v0.1/servers?search=dev.paremcp/pare-mcp-proxy) (auto-propagates to GitHub MCP Registry & Glama; HTTP domain proof at `https://paremcp.dev/.well-known/mcp-registry-auth`).
- [x] **Glama**: Submitted `https://github.com/paremcp/pare-mcp`.
- [ ] **Smithery**: Submit `https://github.com/paremcp/pare-mcp` (pre-configured via [`smithery.yaml`](../smithery.yaml)) — backlogged.
- [ ] **x402scan / MPP Directory**: Register `https://api.paremcp.dev/v1/pare` and `/v1/billing/x402-session` (\$0.05 bundle = 250 calls @ \$0.0002/call) once CDP facilitator credentials are live.

## 3. 15-Second Terminal Demo GIF

- [x] Generated [`docs/demo.gif`](demo.gif) (78 KB, 15.0s, 960×560, embedded in `README.md` and hosted at `https://paremcp.dev/demo.gif`).

Regenerate anytime:

```bash
python3 benchmarks/generate_demo_gif.py --out docs/demo.gif
```

Shows a 25-PR GitHub MCP response dropping from **17,527 → 1,697 tokens (90.3% saved, Stage 1, 13ms)** and **→ 408 tokens (97.7% saved, Stage 2 cache HIT, 18ms)**.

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
