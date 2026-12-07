# Compression Engine

> How PareMCP's two-stage deterministic pruner and schema-cached field projector achieve 70-90% token cuts in under 25ms.

Canonical HTML: https://paremcp.dev/docs/compression-engine.html
Full Docs Index: https://paremcp.dev/llms.txt

PareMCP uses a **two-stage architecture** engineered to deliver high compression ratios at single-digit millisecond latency without ever putting customer data inside an LLM prompt.

## Stage 1: Deterministic Structural Pruner (~6ms Median)

Every request first passes through Stage 1 — pure deterministic code with zero LLM calls:

1. **JSON Noise-Key Pruning**: Strips universal API boilerplate keys (`_links`, `_expandable`, `node_id`, `etag`, `gravatar_id`, `avatar_url`, `avatarUrls`, `iconUrl`, `followers_url`, `following_url`, `gists_url`, `statuses_url`, `commits_url`, `site_admin`, `accountType`, `self`, etc.).
2. **Intent-Aware Key Protection**: Any field name mentioned in `X-Agent-Intent` (for example, `diff_url` or `avatar_url`) is **automatically exempted** from default noise pruning so requested fields are never dropped.
3. **Null & Empty Elision**: Drops `null` fields, empty strings `""`, empty arrays `[]`, and empty objects `{}` recursively while preserving meaningful `0` and `false` values where relevant.
4. **Nested-Envelope Tabular Key-Hoisting**: Detects repeated homogeneous arrays (even inside envelopes like Jira's `issues[]`, Confluence's `results[]`, or Stripe's `data[]`) and hoists repeated keys into a single header row in `compact` format.
5. **Malformed-JSON Recovery**: Handles truncated or lightly malformed JSON tool responses gracefully instead of crashing.
6. **HTML-to-Markdown Distillation**: Strips `<script>`, `<style>`, `<svg>`, navigation chrome, and boilerplate attributes from HTML payloads (such as Playwright snapshots) and emits dense Markdown.

### Output Formats (`X-Pare-Format`)

| Format | Best For | Example Behavior |
| --- | --- | --- |
| `compact` (default) | LLM text blocks (`content[].text`) | Header-once tabular rows for arrays of objects; minimal punctuation; highest token reduction |
| `json` | Programmatic consumers & MCP `structuredContent` | Strictly valid minified pruned JSON (`Content-Type: application/json`) |
| `markdown` | Human-readable reports & HTML snapshots | Clean Markdown tables and headings |

> [!IMPORTANT]
> Setting `X-Pare-Structured: true` always forces `json` output regardless of `X-Pare-Format`. Both `pare-mcp-proxy` clients set this automatically whenever an MCP tool returns `structuredContent`.

---

## Stage 2: Anonymized Schema Cache & Intent Projection

When **all** of the following hold on a JSON payload:
- `X-Agent-Intent` is provided,
- Payload size is at least `1,500` bytes, and
- The anonymized key-tree fits within `4,096` bytes,

PareMCP computes a deterministic cache key from `(X-Pare-Tool, anonymized_shape_hash, normalized_intent)` and checks its global JMESPath mask cache:

| `X-Pare-Cache-Status` | What Happened | Typical Latency |
| --- | --- | --- |
| `DETERMINISTIC` | Stage 1 only (no intent, payload `< 1,500` bytes, HTML/text, or quota/timeout fallback) | `4–12 ms` |
| `HIT` | Cached JMESPath projection mask applied directly in memory (zero LLM calls) | `5–15 ms` |
| `MISS` | Cache miss: only the **anonymized key-type tree** (zero raw values) is sent to synthesize a reusable JMESPath mask, validated for size reduction, cached for 7 days, and applied | `250–900 ms` (first call only) |

### Safety Guardrails on Stage 2
- **Daily Synthesis Caps**: `25` cache-miss syntheses/day on the free tier and `500`/day on paid credit accounts (cache `HIT`s are unlimited).
- **Strict Validation**: Synthesized masks are compiled, tested in memory, and **rejected** if invalid or if they fail to shrink the payload.
- **Graceful Fallback**: If synthesis times out (`1.5s` server budget) or daily miss quota is reached, the request still succeeds `200 OK` with Stage 1 deterministic output.
- **Token-Expansion Guard**: For `compact` and `markdown` outputs, if the formatted result ever exceeds the original `cl100k_base` token count, PareMCP returns the original payload untouched.

## Reproducing the 15-Server Benchmarks

All published benchmark numbers (70.8% average token reduction, 6.18ms median latency across 15 popular MCP servers) are open source in [`benchmarks/`](https://github.com/paremcp/pare-mcp/tree/main/benchmarks):

```bash
python3 benchmarks/run_benchmarks.py --api-url=https://api.paremcp.dev
```
