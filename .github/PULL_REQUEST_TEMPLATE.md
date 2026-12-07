## Summary
<!-- Briefly explain what this PR changes and why. -->

## Type of Change
- [ ] TypeScript proxy / CLI (`packages/mcp-ts`)
- [ ] Python proxy / `@pare_tool` (`packages/mcp-py`)
- [ ] Benchmarks (`benchmarks/`)
- [ ] Website / Docs (`site/`, `README.md`, `server.json`)

## Verification Checklist
- [ ] Checked invariants in `AGENTS.md` (zero runtime deps, fail-open safety, local credential boundary, default `tools/list` untouched)
- [ ] TypeScript checks pass (`npm run typecheck && npm run build && npm test`)
- [ ] Python checks pass (`ruff check pare_mcp tests && pytest`)
- [ ] No build artifacts or secrets committed
