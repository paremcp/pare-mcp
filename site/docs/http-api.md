# HTTP API Reference

> Complete wire specification for api.paremcp.dev — endpoints, headers, JSON envelope mode, telemetry headers, billing routes, and error codes.

Canonical HTML: https://paremcp.dev/docs/http-api.html
Full Docs Index: https://paremcp.dev/llms.txt

PareMCP exposes a stateless HTTPS API in AWS `us-east-1`. A machine-readable OpenAPI 3.1 schema is published at [`/openapi.json`](/openapi.json).

- **Production Base URL**: `https://api.paremcp.dev`
- **Development / Sandbox Base URL**: `https://api.dev.paremcp.dev` (Base Sepolia testnet for x402)

## Authentication

Pass credentials on authenticated endpoints via one of two mechanisms:

1. **Developer API Key** (2,500 free calls/month, then $0.0002/call from prepaid balance):
   ```http
   Authorization: Bearer pare_live_...
   ```
2. **Autonomous Agent x402 v2**:
   - First call: `PAYMENT-SIGNATURE: <base64-x402-payload>` (settles $0.05 USDC for 250 calls)
   - Subsequent 249 calls: `Authorization: Bearer pare_x402_...` (from `X-Pare-Session-Token`)

See [Autonomous Agents (x402)](https://paremcp.dev/docs/x402-autonomous.md) for the full 402 flow.

---

## `POST /v1/pare`

Compress a raw JSON, HTML, or plain-text payload in memory with zero retention.

### Request Headers

| Header | Required | Values / Format | Description |
| --- | :---: | --- | --- |
| `Authorization` | Conditional | `Bearer pare_live_...` or `Bearer pare_x402_...` | Required unless settling via `PAYMENT-SIGNATURE` |
| `PAYMENT-SIGNATURE` | Conditional | Base64 x402 v2 payload | Settles a 250-call bundle inline and consumes call #1 |
| `Content-Type` | Recommended | `application/json`, `text/html`, `text/plain`, or `application/vnd.pare.envelope+json` | Guides payload detection (sniffs JSON/HTML automatically if omitted) |
| `X-Pare-Tool` | Optional | e.g. `github:list_pull_requests` | Scopes Stage 2 schema cache keys per tool |
| `X-Agent-Intent` | Optional | Free-text field hint (alias: `X-Pare-Intent`) | Protects mentioned keys in Stage 1 and enables Stage 2 field projection |
| `X-Pare-Format` | Optional | `compact` (default), `json`, `markdown` | Output serialization format |
| `X-Pare-Structured` | Optional | `true` / `1` / `yes` | Forces strictly valid JSON output (`application/json`), overriding `X-Pare-Format` |

### Request Body Modes

#### Mode 1: Raw Payload Body (Default — Fastest)
Send the raw JSON, HTML, or text directly as the HTTP body:

```bash
curl -sS https://api.paremcp.dev/v1/pare \
  -H "Authorization: Bearer pare_live_..." \
  -H "Content-Type: application/json" \
  -H "X-Pare-Tool: jira:search_issues" \
  -H "X-Agent-Intent: issue key, summary, status name, and assignee displayName" \
  --data-binary @jira_response.json
```

#### Mode 2: Pare JSON Envelope (`application/vnd.pare.envelope+json`)
Useful for HTTP clients or low-code workflows that prefer passing metadata in the JSON body instead of custom headers:

```bash
curl -sS https://api.paremcp.dev/v1/pare \
  -H "Authorization: Bearer pare_live_..." \
  -H "Content-Type: application/vnd.pare.envelope+json" \
  -d '{
    "payload": {"issues": [{"key": "ENG-101", "self": "https://..."}]},
    "tool": "jira:search_issues",
    "intent": "key and summary",
    "format": "json",
    "structured": true,
    "content_type": "application/json"
  }'
```

Explicit HTTP headers take precedence over envelope fields when both are supplied.

### Response (`200 OK`)

- **Body**: The compressed payload (`text/plain; charset=utf-8` for `compact`/`markdown`, `application/json` for `json`).
- **Token-Expansion Guard**: For non-`json` formats, if the formatted output would ever exceed the original token count, PareMCP returns the original text unchanged so compression never makes context larger.

#### Response Headers

| Header | Example | Description |
| --- | --- | --- |
| `X-Pare-Tokens-Original` | `17527` | Original `cl100k_base` token count |
| `X-Pare-Tokens-Returned` | `1697` | Returned `cl100k_base` token count |
| `X-Pare-Saved-Pct` | `90.3%` | Percentage of tokens removed |
| `X-Pare-Est-Savings-USD` | `$0.047490` | Estimated downstream LLM input savings (reference $3.00 / 1M tokens) |
| `X-Pare-Cache-Status` | `DETERMINISTIC` \| `HIT` \| `MISS` | Pipeline path executed (`HIT`/`MISS` for Stage 2 JMESPath cache) |
| `X-Pare-Latency-Ms` | `6.42` | Server-side processing latency in milliseconds |
| `X-Pare-Format-Used` | `compact` \| `json` \| `markdown` | Final output format emitted |
| `X-Pare-Request-Id` | `a1b2c3d4e5f6` | Ephemeral request trace ID |
| `X-Pare-Session-Token` | `pare_x402_...` | Returned when minting a new x402 session inline |
| `X-Pare-Session-Calls-Remaining` | `249` | Remaining calls on an active x402 micro-session |
| `PAYMENT-RESPONSE` | Base64 JSON | Standard x402 v2 on-chain settlement receipt |

---

## `GET /v1/health`

Unauthenticated health probe returning service version, environment, and AWS region.

```json
{
  "status": "ok",
  "service": "pare-engine",
  "version": "0.1.0",
  "env": "prod",
  "region": "us-east-1"
}
```

---

## `POST /v1/accounts/signup`

Issue a free developer API key (2,500 calls/month). One account per canonical email address.

**Request:**
```json
{ "email": "dev@example.com" }
```

**Responses:**
- `201 Created`: `{ "account_id", "api_key", "free_monthly_calls", "note" }`
- `400 Bad Request`: `{"error": "invalid_email", "message": "..."}`
- `409 Conflict`: `{"error": "account_exists", "message": "..."}`

---

## `GET /v1/accounts/me`

Inspect live free-tier usage and prepaid credit balance for the bearer API key.

**Headers**: `Authorization: Bearer pare_live_...`

**Response (`200 OK`):**
```json
{
  "account_id": "acct_8f3a1c2d9e4b7a10",
  "free_calls_used": 412,
  "free_monthly_calls": 2500,
  "free_calls_remaining": 2088,
  "credit_balance_usd": 5.0,
  "paid_calls_remaining": 25000
}
```

---

## `POST /v1/billing/checkout`

Create a one-time Stripe Checkout Session to top up non-expiring prepaid credits ($0.0002/call).

**Headers**: `Authorization: Bearer pare_live_...`

**Request:**
```json
{ "pack": "5" }
```

Supported `pack` values: `"5"` (25,000 calls), `"25"` (125,000 calls), `"100"` (500,000 calls).

**Response (`200 OK`):**
```json
{
  "session_id": "cs_live_...",
  "checkout_url": "https://checkout.stripe.com/c/pay/...",
  "amount_cents": 500
}
```

---

## `POST /v1/billing/x402-session`

Explicitly mint a 250-call x402 micro-session bearer token without sending a payload yet.

- Without `PAYMENT-SIGNATURE`: returns `402 Payment Required` with the `PAYMENT-REQUIRED` header and JSON challenge body.
- With valid `PAYMENT-SIGNATURE`: settles $0.05 USDC and returns `200 OK` with `PAYMENT-RESPONSE` header and:

```json
{
  "session_id": "x402_...",
  "token": "pare_x402_...",
  "calls_remaining": 250,
  "expires_at": 1796774400,
  "transaction": "0x...",
  "network": "eip155:8453",
  "payer": "0x..."
}
```

---

## Limits & Error Codes

- **Max Payload Size**: `1,048,576` bytes (1 MiB), enforced before parsing or billing deduction.
- **Stage 2 Schema Tree Cap**: `4,096` bytes (anonymized key-tree only).
- **Stage 2 Minimum Payload**: `1,500` bytes (smaller payloads complete in Stage 1 deterministically).

| Status | `error` Code | Cause | Recommended Client Behavior |
| --- | --- | --- | --- |
| `400` | `empty_payload`, `invalid_envelope`, `invalid_email`, `invalid_pack`, `invalid_json` | Malformed request | Fix request formatting (or fail open in proxy) |
| `401` | `unauthorized` | Invalid API key | Re-check `PARE_API_KEY`; proxies fail open |
| `402` | `payment_required` | Unauthenticated (with x402 enabled), quota exhausted, or expired x402 session | Inspect `PAYMENT-REQUIRED` header to pay via x402, top up credits, or fail open |
| `404` | `not_found` | Unknown route or method | Check base URL and `/v1/...` path |
| `409` | `account_exists` | Email already registered | Use existing API key |
| `413` | `payload_too_large` | Body exceeds 1 MiB cap | Chunk/paginate upstream query; proxies fail open |
| `502` | `stripe_error` | Upstream Stripe API failure on checkout creation | Retry with backoff |
| `503` | `x402_not_configured`, `billing_not_configured` | Billing integration disabled in target environment | Use API key or check environment |
