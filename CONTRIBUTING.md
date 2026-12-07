# Contributing to `pare-mcp`

Contributions from humans and AI-assisted workflows are welcome!

Please read [`AGENTS.md`](AGENTS.md) first for architecture boundaries, invariants, and test commands.

## Quick Rules

1. Keep `packages/mcp-ts` and `packages/mcp-py` **zero-runtime-dependency** and **paper-thin** (no local compression engines).
2. Never compromise **fail-open** behavior, **local credential isolation**, or **prompt-cache-safe default `tools/list` pass-through**.
3. Run the relevant test and lint suites before opening a PR:
   - TypeScript: `cd packages/mcp-ts && npm run typecheck && npm run build && npm test`
   - Python: `cd packages/mcp-py && .venv/bin/ruff check pare_mcp tests && .venv/bin/pytest`
   - Site: `node --check site/app.js`
4. Keep PRs focused, include tests for behavior changes, and avoid committing build artifacts (`dist/`, `node_modules/`, `.venv/`).
