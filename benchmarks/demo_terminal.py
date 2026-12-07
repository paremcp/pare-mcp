#!/usr/bin/env python3
"""15-second terminal demo script for recording Show HN / Reddit / X GIFs."""

from __future__ import annotations

import sys
import time
from pathlib import Path

from fixtures import all_benchmark_cases

BOLD = "\033[1m"
DIM = "\033[2m"
GREEN = "\033[32m"
AMBER = "\033[33m"
RESET = "\033[0m"


def main() -> None:
    engine_root = Path(__file__).resolve().parents[2] / "pare-engine"
    sys.path.insert(0, str(engine_root))
    from engine.config import EngineConfig
    from engine.handler import handle_pare_request

    case = all_benchmark_cases()[0]  # GitHub list_pull_requests
    cfg = EngineConfig(enable_stage2=False)
    # Warm up tiktoken/orjson once to reflect warm Lambda invocation latency
    handle_pare_request(b'{"ok":true}', {"content-type": "application/json"}, config=cfg)

    print(f"\n{BOLD}$ npx -y pare-mcp-proxy wrap -- npx -y @modelcontextprotocol/server-github{RESET}")
    time.sleep(0.4)
    print(f"{DIM}→ tools/call github:list_pull_requests (25 open PRs){RESET}\n")
    time.sleep(0.3)

    resp = handle_pare_request(
        case.payload,
        {"content-type": case.content_type, "x-pare-tool": "github:list_pull_requests"},
        config=cfg,
    )
    h = resp["headers"]

    print(f"{AMBER}BEFORE (raw MCP JSON):{RESET}  {int(h['X-Pare-Tokens-Original']):>6,} tokens  ({len(case.payload):,} bytes)")
    print(f"{GREEN}AFTER  (pare-mcp):{RESET}      {int(h['X-Pare-Tokens-Returned']):>6,} tokens  ({len(resp['body'].encode()):,} bytes)")
    print(f"{BOLD}{GREEN}SAVED:{RESET}                  {BOLD}{h['X-Pare-Saved-Pct']}{RESET} in {h['X-Pare-Latency-Ms']}ms  (est. {h['X-Pare-Est-Savings-USD']}/call)\n")

    print(f"{DIM}Sample pared output sent to LLM:{RESET}")
    for line in resp["body"].splitlines()[:5]:
        print(f"  {line[:105]}")
    print()


if __name__ == "__main__":
    main()
