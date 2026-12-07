# Troubleshooting & Agent Recipes

> Diagnose fail-open bypasses, tune timeouts and formats, preserve prompt caches, and copy ready-to-use agent instructions.

Canonical HTML: https://paremcp.dev/docs/troubleshooting.html
Full Docs Index: https://paremcp.dev/llms.txt

## Why Wasn't My Tool Output Compressed?

Because `pare-mcp-proxy` always **fails open**, a bypassed or failed compression call leaves the upstream tool output untouched rather than throwing an error. Check these common causes in order:

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Small tool output returned verbatim | Client skips payloads `< 120` characters to avoid unnecessary network round-trips | Expected behavior — compression starts at 120+ chars |
| Tool error response unchanged | MCP `result.isError === true` bypasses compression intentionally | Expected behavior — preserves full error diagnostics |
| `pared: false` or `stats` not incrementing | Missing/invalid `PARE_API_KEY`, exhausted free quota (`402`), or timeout exceeded | Run `curl -H "Authorization: Bearer $PARE_API_KEY" https://api.paremcp.dev/v1/accounts/me` to verify key & balance |
| Payload returned verbatim with `200 OK` | Token-expansion guard triggered (payload was already denser than formatted output) | Expected behavior — PareMCP never inflates token counts |
| `413 payload_too_large` | Single tool output exceeded the `1 MiB` (`1,048,576` byte) cap | Paginate or narrow the upstream query (`per_page`, `limit`, date range) |
| Stage 2 always `DETERMINISTIC` | Missing `X-Agent-Intent`, payload `< 1,500` bytes, HTML/text input, or daily miss cap reached | Supply `intent` (or `--inject-intent`) on JSON payloads `>= 1,500` bytes |

## Tuning `--timeout`

- Default timeout is `1500ms`.
- Pure Stage 1 and Stage 2 cache `HIT` calls typically complete in `5–25ms` plus network RTT.
- If you frequently trigger cold Stage 2 cache `MISS` mask syntheses on novel schemas (which take `250–900ms`), increasing `--timeout=2500` gives first-time misses headroom while still keeping fail-open protection tight.

## Preserving LLM Prompt-Prefix Caches

Modern LLM APIs (Anthropic, OpenAI, Gemini) cache the prompt prefix including tool definitions (`tools/list`).

- **Default (Recommended)**: Leave `--inject-intent` **off**. `pare-mcp-proxy` leaves `tools/list` byte-for-byte identical, preserving 100% of prompt-cache hits while still giving you the full 70–90% Stage 1 deterministic token savings.
- **When to enable `--inject-intent`**: Use it on high-bloat servers where you routinely need only 2–3 fields out of massive nested JSON objects and want Stage 2 intent projection.

## Copy-Paste Agent Instructions (`AGENTS.md` / `CLAUDE.md`)

Drop this concise block into any repository's `AGENTS.md` or `CLAUDE.md` so coding agents know how to integrate or query PareMCP with minimal tokens:

```markdown
## PareMCP Context Compression
- Wrap noisy stdio MCP servers with `npx -y pare-mcp-proxy wrap -- <cmd> [args...]`.
- For direct HTTP compression, POST raw JSON/HTML to `https://api.paremcp.dev/v1/pare` with `Authorization: Bearer $PARE_API_KEY`, `X-Pare-Tool`, and optional `X-Agent-Intent`.
- Always send `X-Pare-Structured: true` when strict JSON output is required.
- For autonomous no-account settlement, follow HTTP 402 (`x402` v2) using `PAYMENT-REQUIRED` / `PAYMENT-SIGNATURE` and cache `X-Pare-Session-Token` for 250 calls.
- Machine-readable docs: https://paremcp.dev/llms.txt (index), https://paremcp.dev/llms-full.txt (full), https://paremcp.dev/openapi.json (API schema).
```

## Checking Account Status & Staging Environment

Check remaining free calls and prepaid credits anytime:

```bash
curl -sS https://api.paremcp.dev/v1/accounts/me \
  -H "Authorization: Bearer $PARE_API_KEY"
```

To test x402 flows on Base Sepolia testnet without spending mainnet USDC, point `--api-url` or `PARE_API_URL` to `https://api.dev.paremcp.dev`.
