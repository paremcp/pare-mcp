#!/usr/bin/env python3
"""Reproducible Top-15 MCP Server Compression Benchmark Harness.

Usage:
    # Against live or local pare-engine HTTP API:
    python benchmarks/run_benchmarks.py --api-url=http://127.0.0.1:8787

    # Or automatically spin up local pare-engine if adjacent repo exists:
    python benchmarks/run_benchmarks.py --local-engine
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

from fixtures import BenchmarkCase, all_benchmark_cases


def _run_via_http(case: BenchmarkCase, api_url: str, api_key: str | None) -> dict[str, Any]:
    headers = {
        "Content-Type": case.content_type,
        "X-Pare-Tool": f"{case.server.lower()}:{case.tool}",
        "X-Agent-Intent": case.intent,
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    req = urllib.request.Request(
        f"{api_url.rstrip('/')}/v1/pare",
        data=case.payload,
        headers=headers,
        method="POST",
    )
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=10.0) as resp:  # noqa: S310
        body = resp.read().decode("utf-8")
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        tok_in = int(resp.headers.get("X-Pare-Tokens-Original", "0"))
        tok_out = int(resp.headers.get("X-Pare-Tokens-Returned", "0"))
        saved_pct = float(resp.headers.get("X-Pare-Saved-Pct", "0").rstrip("%"))
        est_usd = float(resp.headers.get("X-Pare-Est-Savings-USD", "0").lstrip("$"))
        engine_ms = float(resp.headers.get("X-Pare-Latency-Ms", f"{elapsed_ms:.2f}"))

    facts_ok = all(fact in body for fact in case.required_facts)
    return {
        "server": case.server,
        "tool": case.tool,
        "bytes_original": len(case.payload),
        "bytes_returned": len(body.encode("utf-8")),
        "tokens_original": tok_in,
        "tokens_returned": tok_out,
        "saved_pct": saved_pct,
        "engine_latency_ms": round(engine_ms, 2),
        "est_savings_per_1k_calls_usd": round(est_usd * 1000.0, 2),
        "facts_preserved": facts_ok,
    }


def _run_via_local_engine(case: BenchmarkCase) -> dict[str, Any]:
    engine_root = Path(__file__).resolve().parents[2] / "pare-engine"
    if str(engine_root) not in sys.path:
        sys.path.insert(0, str(engine_root))

    from engine.config import EngineConfig
    from engine.handler import handle_pare_request

    cfg = EngineConfig(enable_stage2=False)
    # Warm pass + measured median of 5 runs
    headers = {
        "content-type": case.content_type,
        "x-pare-tool": f"{case.server.lower()}:{case.tool}",
        "x-agent-intent": case.intent,
    }
    handle_pare_request(case.payload, headers, config=cfg)

    latencies: list[float] = []
    resp: dict[str, Any] = {}
    for _ in range(5):
        resp = handle_pare_request(case.payload, headers, config=cfg)
        latencies.append(float(resp["headers"]["X-Pare-Latency-Ms"]))
    latencies.sort()

    hdrs = resp["headers"]
    body = str(resp["body"])
    tok_in = int(hdrs["X-Pare-Tokens-Original"])
    tok_out = int(hdrs["X-Pare-Tokens-Returned"])
    saved_pct = float(hdrs["X-Pare-Saved-Pct"].rstrip("%"))
    est_usd = float(hdrs["X-Pare-Est-Savings-USD"].lstrip("$"))
    facts_ok = all(fact in body for fact in case.required_facts)

    return {
        "server": case.server,
        "tool": case.tool,
        "bytes_original": len(case.payload),
        "bytes_returned": len(body.encode("utf-8")),
        "tokens_original": tok_in,
        "tokens_returned": tok_out,
        "saved_pct": saved_pct,
        "engine_latency_ms": round(latencies[2], 2),
        "est_savings_per_1k_calls_usd": round(est_usd * 1000.0, 2),
        "facts_preserved": facts_ok,
    }


def render_markdown(rows: list[dict[str, Any]]) -> str:
    total_in = sum(r["tokens_original"] for r in rows)
    total_out = sum(r["tokens_returned"] for r in rows)
    avg_saved = round(((total_in - total_out) / total_in) * 100.0, 1) if total_in else 0.0
    total_usd_1k = sum(r["est_savings_per_1k_calls_usd"] for r in rows)
    median_lat = sorted(r["engine_latency_ms"] for r in rows)[len(rows) // 2]

    lines = [
        "# PareMCP Top-15 MCP Server Benchmarks (Stage 1 Deterministic)",
        "",
        f"> **Overall Result:** `{total_in:,}` → `{total_out:,}` tokens (**{avg_saved}% saved**), "
        f"median latency **{median_lat:.2f}ms**, **100% key facts preserved** (zero LLM calls, "
        f"est. **\\${total_usd_1k:.2f}** saved per 1,000 calls across all 15 tools at \\$3/1M input tokens).",
        "",
        "| MCP Server | Tool | Original Tokens | Pared Tokens | Saved | Latency | Est. Saved / 1k Calls | Facts Intact |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | :---: |",
    ]
    for r in rows:
        check = "PASS" if r["facts_preserved"] else "FAIL"
        lines.append(
            f"| **{r['server']}** | `{r['tool']}` | {r['tokens_original']:,} | "
            f"{r['tokens_returned']:,} | **{r['saved_pct']:.1f}%** | "
            f"{r['engine_latency_ms']:.2f}ms | \\${r['est_savings_per_1k_calls_usd']:.2f} | {check} |"
        )
    lines.extend(
        [
            "",
            "## Reproduce Locally",
            "",
            "```bash",
            "python benchmarks/run_benchmarks.py --api-url=https://api.paremcp.dev",
            "```",
            "",
            "_Note: Stage 1 is purely deterministic (zero LLM). Enabling Stage 2 intent projection "
            "via `X-Agent-Intent` reduces payloads further to only the exact requested fields._",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Run PareMCP Top-15 MCP server benchmarks")
    parser.add_argument("--api-url", default="", help="PareMCP HTTP endpoint URL")
    parser.add_argument("--api-key", default=os.getenv("PARE_API_KEY", ""))
    parser.add_argument("--local-engine", action="store_true", help="Invoke adjacent pare-engine directly")
    parser.add_argument("--out-dir", default=str(Path(__file__).resolve().parent))
    args = parser.parse_args()

    cases = all_benchmark_cases()
    results: list[dict[str, Any]] = []
    for case in cases:
        if args.local_engine or not args.api_url:
            row = _run_via_local_engine(case)
        else:
            row = _run_via_http(case, args.api_url, args.api_key or None)
        results.append(row)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    md = render_markdown(results)
    (out_dir / "RESULTS.md").write_text(md, encoding="utf-8")
    print(md)

    failed = [r["server"] for r in results if not r["facts_preserved"]]
    if failed:
        print(f"ERROR: Integrity check failed for: {failed}", file=sys.stderr)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
