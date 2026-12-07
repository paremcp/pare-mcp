# AGENTS.md — `paremcp/pare-mcp`

Guide for AI coding agents and human contributors working in the public **PareMCP** client monorepo (`pare-mcp-proxy`, benchmarks, and `paremcp.dev` site).

## Mission & Repository Boundary

`pare-mcp` is the **MIT-licensed public client and distribution layer** for [paremcp.dev](https://paremcp.dev).

- **All compression intelligence lives in the private cloud API** (`https://api.paremcp.dev/v1/pare`).
- **Do NOT add local JSON/HTML pruning logic, tokenizers, or LLM SDKs into `packages/mcp-ts` or `packages/mcp-py`.** Both wrappers must remain paper-thin, auditable proxies (~100–150 lines core).
- The browser playground in `site/app.js` is the **only** place with a lightweight client-side Stage 1 mirror (for zero-signup interactive demos on `paremcp.dev`).

## Repository Map

| Path | Purpose | Published Target |
| --- | --- | --- |
| `packages/mcp-ts/` | Primary TypeScript stdio MCP proxy, CLI (`wrap`, `init`, `unwrap`, `login`, `stats`), and thin SDK | npm: `pare-mcp-proxy` |
| `packages/mcp-py/` | Lightweight Python stdio MCP proxy (`uvx pare-mcp-proxy`) and `@pare_tool` decorator | PyPI: `pare-mcp-proxy` |
| `benchmarks/` | Reproducible top-15 MCP server compression fixtures, runner (`run_benchmarks.py`), `RESULTS.md`, and terminal demo script | Open-source proof |
| `site/` | Static landing site, generated docs (`site/docs/`, `llms.txt`, `llms-full.txt`, `openapi.json`), live playground, Privacy Policy, and Terms of Service | `https://paremcp.dev` (S3 + CloudFront) |
| `docs/pages/` | Modular Markdown source of truth for all public `paremcp.dev` documentation | Compiled into `site/docs/` & `llms*.txt` |
| `docs/openapi.json` | OpenAPI 3.1 specification for `api.paremcp.dev` public endpoints | Compiled into `site/openapi.json` |
| `scripts/build-docs.mjs` | Zero-dependency Node 22 docs compiler (`--check` enforced in CI) | Build tooling |
| `server.json` | Official MCP Registry manifest (`dev.paremcp/pare-mcp-proxy`) | Official MCP Registry |
| `docs/LAUNCH_CHECKLIST.md` | Release & directory submission runbook | Internal/docs |

## Non-Negotiable Invariants

Any change or PR **must preserve** these invariants:

1. **Zero runtime dependencies in both client packages**:
   - `packages/mcp-ts/package.json` must have **no** `dependencies` (uses Node >= 20 built-ins: `fetch`, `child_process`, `readline`, `fs`, `os`, `path`) so `npx -y pare-mcp-proxy` cold-starts in `< 150ms`.
   - `packages/mcp-py/pyproject.toml` must keep `dependencies = []` (Python >= 3.11 stdlib only) so `uvx pare-mcp-proxy` installs in milliseconds.
2. **Fail-open reliability**:
   - On any API timeout (default `1500ms`), network failure, `402`, `429`, or `5xx`, the proxy and `@pare_tool` decorator **must return the original untouched tool output**. Pare must never break an agent's workflow.
3. **Local credential boundary**:
   - Upstream MCP servers always execute locally. Never forward upstream credentials, auth tokens, or local environment variables to `api.paremcp.dev` — only forward raw tool response payloads and explicit `X-Pare-*` / `X-Agent-Intent` headers.
4. **Prompt-cache safety**:
   - `tools/list` responses must pass through **unmodified by default** so provider prompt-prefix caches remain intact.
   - Only inject `_pare_intent` into tool input schemas when `--inject-intent` is explicitly passed, and **always strip `_pare_intent`** from `tools/call` arguments before forwarding upstream.
5. **Structured output safety**:
   - Whenever MCP `structuredContent` is present, send `X-Pare-Structured: true` so the backend returns strictly valid JSON, and fail open to original `structuredContent` if `JSON.parse()` fails.
6. **Package name & version parity**:
   - npm (`packages/mcp-ts/package.json`), PyPI (`packages/mcp-py/pyproject.toml`, `packages/mcp-py/pare_mcp/__init__.py`), and `server.json` must stay synchronized on package name **`pare-mcp-proxy`** and semver version.
7. **Documentation Hygiene (Required on Major Changes)**:
   - This repo is the **sole source of truth for all public documentation** on `paremcp.dev` (HTML docs, raw `.md` twins, `/llms.txt`, `/llms-full.txt`, and `/openapi.json`).
   - Any major change to CLI commands/flags, SDK signatures, proxy behavior, benchmarks, or documented public HTTP contracts **must** update the corresponding source file(s) in `docs/pages/` (and `docs/openapi.json` if API-facing), then run `node scripts/build-docs.mjs` so generated files under `site/` stay in sync.
   - Never edit generated files in `site/docs/*.html`, `site/docs/*.md`, `site/llms*.txt`, or `site/openapi.json` by hand — edit `docs/pages/*.md`, `docs/openapi.json`, or `scripts/build-docs.mjs` and rebuild.

## HTTP Contract with `api.paremcp.dev`

- **Endpoint**: `POST https://api.paremcp.dev/v1/pare`
- **Request headers**:
  - `Authorization: Bearer <PARE_API_KEY>` (or `PAYMENT-SIGNATURE: <x402-proof>`)
  - `Content-Type: application/json` (or `text/html` / `text/plain`)
  - `X-Pare-Tool: <mcp-tool-name>`
  - `X-Agent-Intent: <optional-intent>`
  - `X-Pare-Format: compact | json | markdown`
  - `X-Pare-Structured: true` (forces strictly valid JSON output)
- **Response headers** (parsed by `pare-mcp-proxy` for local `stats`):
  - `X-Pare-Tokens-Original`, `X-Pare-Tokens-Returned`, `X-Pare-Saved-Pct`, `X-Pare-Est-Savings-USD`, `X-Pare-Cache-Status`, `X-Pare-Latency-Ms`, `X-Pare-Format-Used`

## Local Development & Verification Commands

Run all relevant checks before committing or opening a PR:

```bash
# 1. TypeScript package (packages/mcp-ts)
cd packages/mcp-ts
npm install
npm run typecheck
npm run build
npm test
npm pack --dry-run

# 2. Python package (packages/mcp-py)
cd packages/mcp-py
uv venv .venv && uv pip install --python .venv/bin/python -e ".[dev]"
.venv/bin/ruff check pare_mcp tests
.venv/bin/pytest
uv build

# 3. Docs build, freshness check & static site syntax check
node scripts/build-docs.mjs
node scripts/build-docs.mjs --check
node --check site/app.js
node --check site/docs.js

# 4. Reproducible 15-server benchmarks (against live API)
python3 benchmarks/run_benchmarks.py --api-url=https://api.paremcp.dev
```

## CI & Publishing

- **CI** (`.github/workflows/ci.yml`): Runs TypeScript typecheck/build/vitest, Python ruff/pytest, and `node scripts/build-docs.mjs --check` + JS syntax checks on every push and PR.
- **Publishing** (`.github/workflows/publish.yml`): Triggered on `v*` git tags. Uses **zero-token OIDC Trusted Publishing** for both npm (`npm publish --provenance --access public`) and PyPI (`pypa/gh-action-pypi-publish`).
- **Release checklist**: Bump version in `packages/mcp-ts/package.json`, `packages/mcp-py/pyproject.toml`, `packages/mcp-py/pare_mcp/__init__.py`, and `server.json`, merge to `main`, then push tag `vX.Y.Z`.
- **Site updates**: Changes under `site/` are synced to `https://paremcp.dev` via `sync-site.yml` in `paremcp/pare-engine`.
