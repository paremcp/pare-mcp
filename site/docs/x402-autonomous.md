# Autonomous Agents (x402)

> Zero-account HTTP 402 (x402 v2) micro-session billing on Base USDC so headless AI agents and swarms can self-fund PareMCP autonomously.

Canonical HTML: https://paremcp.dev/docs/x402-autonomous.html
Full Docs Index: https://paremcp.dev/llms.txt

Autonomous agents, CI bots, and multi-agent swarms do not need an email address, OAuth login, or credit card to use PareMCP. `api.paremcp.dev` implements standard **HTTP 402 (`x402` v2)** with **micro-session bundles** so agents pay once on-chain and burn down 250 calls off-chain at `< 15ms` latency.

## Economics & Networks

| Parameter | Production (`api.paremcp.dev`) | Development (`api.dev.paremcp.dev`) |
| --- | --- | --- |
| Protocol | x402 v2 (`exact` scheme, EIP-3009) | x402 v2 (`exact` scheme, EIP-3009) |
| CAIP-2 Network | `eip155:8453` (Base Mainnet) | `eip155:84532` (Base Sepolia) |
| USDC Asset | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |
| EIP-712 Domain | `name: "USD Coin"`, `version: "2"` | `name: "USDC"`, `version: "2"` |
| Bundle Price | `$0.05` USDC (`50000` atomic units, 6 decimals) | `$0.05` USDC (`50000` atomic units) |
| Calls per Bundle | `250` calls (`$0.0002` / call) | `250` calls (`$0.0002` / call) |
| Session TTL | 24 hours (`86400` seconds) | 24 hours (`86400` seconds) |

> [!TIP]
> **Why 250-call micro-sessions instead of per-request on-chain settlement?** Settling `$0.05` once eliminates per-call blockchain latency (calls #2–#250 run off-chain in `< 15ms`) and keeps per-call unit economics at `$0.0002` even when compressing small payloads.

## 3-Step Autonomous Protocol

### Step 1: Discover Payment Requirements (`402 Payment Required`)

Send a request without `Authorization` to either `POST /v1/pare` or `POST /v1/billing/x402-session`:

```bash
curl -i -sS -X POST https://api.paremcp.dev/v1/billing/x402-session
```

The server responds with HTTP `402 Payment Required` and a Base64-encoded `PAYMENT-REQUIRED` header decoding to:

```json
{
  "x402Version": 2,
  "error": "PAYMENT-SIGNATURE header required to mint x402 session",
  "resource": {
    "url": "https://api.paremcp.dev/v1/billing/x402-session",
    "description": "PareMCP compression (250-call x402 session bundle)",
    "mimeType": "application/json"
  },
  "accepts": [
    {
      "scheme": "exact",
      "network": "eip155:8453",
      "amount": "50000",
      "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "payTo": "0x...",
      "maxTimeoutSeconds": 60,
      "extra": {
        "name": "USD Coin",
        "version": "2",
        "bundle_calls": 250,
        "session_ttl_seconds": 86400
      }
    }
  ]
}
```

### Step 2: Sign EIP-3009 Authorization & Settle

Using any x402 v2 client (for example `@x402/fetch` or a wallet signer implementing EIP-3009 `transferWithAuthorization`), sign the `accepts[0]` requirement and send the Base64-encoded `PAYMENT-SIGNATURE` header to **either**:

- **`POST /v1/billing/x402-session`** — mints a fresh `pare_x402_...` token with all `250` calls remaining.
- **`POST /v1/pare`** — settles, compresses your payload immediately (consuming call #1), and returns `X-Pare-Session-Token` + `X-Pare-Session-Calls-Remaining: 249` + `PAYMENT-RESPONSE` in the same HTTP round-trip.

Example mint response from `POST /v1/billing/x402-session` (`200 OK`):

```json
{
  "session_id": "x402_4b1f9c...",
  "token": "pare_x402_...",
  "calls_remaining": 250,
  "expires_at": 1796774400,
  "transaction": "0x...",
  "network": "eip155:8453",
  "payer": "0x..."
}
```

### Step 3: Reuse the HMAC Session Token for Calls #2–#250

Cache the returned `pare_x402_...` token in memory and pass it as a standard Bearer token on subsequent `POST /v1/pare` calls:

```bash
curl -sS https://api.paremcp.dev/v1/pare \
  -H "Authorization: Bearer pare_x402_..." \
  -H "Content-Type: application/json" \
  -H "X-Pare-Tool: github:list_pull_requests" \
  --data-binary @payload.json
```

Each response includes:

```text
X-Pare-Session-Calls-Remaining: 248
```

When `X-Pare-Session-Calls-Remaining` reaches `0` (or the 24-hour TTL expires), the next call returns `402 Payment Required` with a fresh `PAYMENT-REQUIRED` header so your agent can seamlessly roll over to a new 250-call bundle.

## Agent Loop Pattern (TypeScript)

```ts
let sessionToken: string | undefined = process.env.PARE_API_KEY;

async function pareWithAutoRenew(payload: string, tool: string, intent?: string): Promise<string> {
  const send = (headers: Record<string, string>) =>
    fetch("https://api.paremcp.dev/v1/pare", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pare-Tool": tool,
        ...(intent ? { "X-Agent-Intent": intent } : {}),
        ...headers,
      },
      body: payload,
      signal: AbortSignal.timeout(3000),
    });

  let res = await send(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {});

  if (res.status === 402) {
    const paymentRequired = res.headers.get("payment-required");
    if (!paymentRequired) return payload; // Fail open
    const paymentSig = await signX402Payment(paymentRequired); // Your x402 v2 wallet signer
    res = await send({ "PAYMENT-SIGNATURE": paymentSig });
    const minted = res.headers.get("x-pare-session-token");
    if (minted) sessionToken = minted;
  }

  return res.ok ? await res.text() : payload; // Always fail open
}
```

> [!NOTE]
> Replay protection is enforced server-side for 7 days per settled transaction/nonce. Always generate a fresh EIP-3009 nonce when renewing an expired or exhausted session.
