# Security & Zero-Retention

> Architectural security review guide covering local credential isolation, zero payload retention, anonymized key-tree caching, and telemetry boundaries.

Canonical HTML: https://paremcp.dev/docs/security-privacy.html
Full Docs Index: https://paremcp.dev/llms.txt

PareMCP is built to pass production security and InfoSec reviews without requiring teams to hand over upstream API tokens or store sensitive tool payloads in a third-party SaaS.

## 1. Local Credential Boundary

Upstream MCP servers always execute **inside your own environment** (developer laptop, CI runner, VPC, or container):

```text
[AI Agent / IDE]
      | stdio (local)
      v
[pare-mcp-proxy]  --(local stdio)-->  [Upstream MCP Server] --(your secrets)--> [GitHub / Jira / DB]
      |
      | HTTPS POST /v1/pare (raw tool response payload ONLY; no upstream tokens)
      v
[api.paremcp.dev] (ephemeral Lambda memory in us-east-1; 0 bytes retained)
```

- GitHub PATs, Jira API tokens, Stripe keys, Slack tokens, and Postgres connection strings **never leave your host**.
- The open-source wrappers (`packages/mcp-ts` and `packages/mcp-py`) are ~100–150 lines with zero runtime dependencies so security teams can audit every outbound `fetch` / `urlopen` call in minutes.

## 2. Zero Payload Retention

- Incoming payloads on `POST /v1/pare` are parsed, pruned, and serialized exclusively in volatile RAM inside ephemeral AWS Lambda execution environments in `us-east-1`.
- Raw payload contents, string values, and upstream secrets are **never logged to CloudWatch, never written to DynamoDB or S3, and never used for model training**.

## 3. Anonymized Stage 2 Schema Extraction

When Stage 2 runs on a cache miss, PareMCP extracts a strict **key-type tree** (`<= 4,096` bytes, max depth 6, max 40 keys/object, max 3 sampled array elements):

- **Zero values**: Every primitive value is replaced with its type label (`"str"`, `"int"`, `"float"`, `"bool"`, `"null"`).
- **Dynamic/PII key collapsing**: Any object key matching a UUID, email address, numeric ID, 16+ char hex ID, HTTP(S) URL, length `> 64`, or non-identifier characters is replaced with `<dynamic_key>` before hashing or synthesis.
- **Short TTL**: Only the resulting structural hash and deterministic JMESPath expression are cached in DynamoDB with a 7-day TTL.

Example transformation before Stage 2 ever sees a schema:

```json
// Raw payload in memory (NEVER stored or sent to LLM):
{
  "users_by_email": {
    "alice@acme.com": { "id": 9182, "token": "sk_secret_123", "role": "admin" }
  }
}

// Anonymized structural key-tree:
{
  "users_by_email": {
    "<dynamic_key>": { "id": "int", "token": "str", "role": "str" }
  }
}
```

## 4. Telemetry & Credential Storage

Operational logs emit **only** whitelisted numeric and structural counters:
- `request_id`, one-way hashed `account_hash`, anonymized `shape_hash`, `source_signature`, `payload_kind`, `format_used`, `cache_status`, `tokens_original`, `tokens_returned`, `saved_pct`, `latency_ms`, and `recovered_malformed_json`.
- API keys are stored exclusively as one-way **SHA-256 hashes** (`pare_live_...` is shown once at signup and cannot be recovered).
- Payment cards are handled solely by Stripe; x402 settlements verify signed EIP-3009 authorizations without storing user private keys.

## 5. Self-Audit Checklist

1. Inspect [`packages/mcp-ts/src/proxy.ts`](https://github.com/paremcp/pare-mcp/blob/main/packages/mcp-ts/src/proxy.ts) and [`sdk.ts`](https://github.com/paremcp/pare-mcp/blob/main/packages/mcp-ts/src/sdk.ts) to confirm zero third-party packages and exact outbound headers.
2. Verify `tools/list` passthrough by omitting `--inject-intent`.
3. Review our legal [Zero-Retention Privacy Policy](/privacy.html) and [Terms of Service](/terms.html).
