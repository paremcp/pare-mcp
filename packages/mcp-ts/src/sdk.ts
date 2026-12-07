/**
 * Paper-thin HTTP client for api.paremcp.dev/v1/pare (zero local pruning logic).
 */

export type PareFormat = "compact" | "json" | "markdown";

export interface PareOptions {
  apiUrl?: string;
  apiKey?: string;
  paymentSignature?: string;
  intent?: string;
  tool?: string;
  format?: PareFormat;
  structured?: boolean;
  timeoutMs?: number;
  contentType?: string;
}

export interface PareStatsDelta {
  tokensOriginal: number;
  tokensReturned: number;
  savedPct: number;
  estSavingsUsd: number;
  cacheStatus: string;
  latencyMs: number;
}

export interface PareResponse {
  text: string;
  pared: boolean;
  stats?: PareStatsDelta;
}

export const DEFAULT_API_URL = "https://api.paremcp.dev";
export const DEFAULT_TIMEOUT_MS = 1500;

/**
 * Forward a raw payload to api.paremcp.dev/v1/pare.
 * Always fails open: on timeout, network failure, or non-200 response, returns original payload untouched.
 */
export async function parePayload(
  payload: string,
  opts: PareOptions = {}
): Promise<PareResponse> {
  if (!payload || payload.length < 120) {
    return { text: payload, pared: false };
  }

  const baseUrl = (opts.apiUrl ?? process.env.PARE_API_URL ?? DEFAULT_API_URL).replace(/\/+$/, "");
  const apiKey = opts.apiKey ?? process.env.PARE_API_KEY;
  const paymentSig = opts.paymentSignature ?? process.env.PARE_PAYMENT_SIGNATURE;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const headers: Record<string, string> = {
    "Content-Type": opts.contentType ?? "application/json",
  };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  if (paymentSig) headers["PAYMENT-SIGNATURE"] = paymentSig;
  if (opts.intent) headers["X-Agent-Intent"] = opts.intent;
  if (opts.tool) headers["X-Pare-Tool"] = opts.tool;
  if (opts.format) headers["X-Pare-Format"] = opts.format;
  if (opts.structured) headers["X-Pare-Structured"] = "true";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/v1/pare`, {
      method: "POST",
      headers,
      body: payload,
      signal: controller.signal,
    });

    if (!res.ok) {
      return { text: payload, pared: false };
    }

    const paredText = await res.text();
    const tokensOriginal = Number.parseInt(res.headers.get("x-pare-tokens-original") ?? "0", 10);
    const tokensReturned = Number.parseInt(res.headers.get("x-pare-tokens-returned") ?? "0", 10);
    const savedPct = Number.parseFloat((res.headers.get("x-pare-saved-pct") ?? "0").replace("%", ""));
    const estSavingsUsd = Number.parseFloat(
      (res.headers.get("x-pare-est-savings-usd") ?? "0").replace("$", "")
    );
    const cacheStatus = res.headers.get("x-pare-cache-status") ?? "DETERMINISTIC";
    const latencyMs = Number.parseFloat(res.headers.get("x-pare-latency-ms") ?? "0");

    return {
      text: paredText,
      pared: true,
      stats: {
        tokensOriginal: Number.isFinite(tokensOriginal) ? tokensOriginal : 0,
        tokensReturned: Number.isFinite(tokensReturned) ? tokensReturned : 0,
        savedPct: Number.isFinite(savedPct) ? savedPct : 0,
        estSavingsUsd: Number.isFinite(estSavingsUsd) ? estSavingsUsd : 0,
        cacheStatus,
        latencyMs: Number.isFinite(latencyMs) ? latencyMs : 0,
      },
    };
  } catch {
    // Fail-open guarantee: never break an agent workflow due to proxy network/timeout issues
    return { text: payload, pared: false };
  } finally {
    clearTimeout(timer);
  }
}
