"""Lightweight (~100-line) Python MCP stdio proxy matching the TypeScript pare-mcp contract."""

from __future__ import annotations

import contextlib
import json
import subprocess
import sys
import threading
from typing import Any

from pare_mcp.middleware import DEFAULT_TIMEOUT_SECONDS, pare_payload

INTENT_FIELD = "_pare_intent"


def run_stdio_proxy(
    command: list[str],
    *,
    api_url: str | None = None,
    api_key: str | None = None,
    fmt: str | None = None,
    inject_intent: bool = False,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> int:
    proc = subprocess.Popen(
        command,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=sys.stderr,
        text=True,
        bufsize=1,
    )
    assert proc.stdin is not None and proc.stdout is not None

    pending: dict[str, dict[str, Any]] = {}
    lock = threading.Lock()

    def _pump_stdin() -> None:
        assert proc.stdin is not None
        try:
            for line in sys.stdin:
                if not line.strip():
                    continue
                try:
                    msg = json.loads(line)
                    method = msg.get("method", "")
                    msg_id = str(msg["id"]) if "id" in msg else None
                    if msg_id is not None and method == "tools/list":
                        with lock:
                            pending[msg_id] = {"method": method}
                    elif msg_id is not None and method == "tools/call":
                        params = msg.get("params") or {}
                        args = params.get("arguments")
                        intent = None
                        if isinstance(args, dict) and isinstance(args.get(INTENT_FIELD), str):
                            intent = args.pop(INTENT_FIELD)
                        with lock:
                            pending[msg_id] = {
                                "method": method,
                                "tool": params.get("name"),
                                "intent": intent,
                            }
                        proc.stdin.write(json.dumps(msg) + "\n")
                        proc.stdin.flush()
                        continue
                except Exception:
                    pass
                proc.stdin.write(line)
                proc.stdin.flush()
        finally:
            proc.stdin.close()

    stdin_thread = threading.Thread(target=_pump_stdin, daemon=True)
    stdin_thread.start()

    for line in proc.stdout:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
            msg_id = str(msg["id"]) if "id" in msg else None
            with lock:
                req = pending.pop(msg_id, None) if msg_id is not None else None
            if req:
                result = msg.get("result")
                if req["method"] == "tools/list" and inject_intent and isinstance(result, dict):
                    for tool in result.get("tools", []):
                        schema = tool.get("inputSchema") if isinstance(tool, dict) else None
                        if isinstance(schema, dict):
                            props = schema.setdefault("properties", {})
                            props.setdefault(
                                INTENT_FIELD,
                                {"type": "string", "description": "Optional field focus hint."},
                            )
                elif (
                    req["method"] == "tools/call"
                    and isinstance(result, dict)
                    and not result.get("isError")
                ):
                    for block in result.get("content", []):
                        if (
                            isinstance(block, dict)
                            and block.get("type") == "text"
                            and isinstance(block.get("text"), str)
                        ):
                            block["text"] = pare_payload(
                                block["text"],
                                intent=req.get("intent"),
                                tool=req.get("tool"),
                                fmt=fmt,
                                api_url=api_url,
                                api_key=api_key,
                                timeout_seconds=timeout_seconds,
                            )
                    if result.get("structuredContent") is not None:
                        pared = pare_payload(
                            result["structuredContent"],
                            intent=req.get("intent"),
                            tool=req.get("tool"),
                            structured=True,
                            api_url=api_url,
                            api_key=api_key,
                            timeout_seconds=timeout_seconds,
                        )
                        with contextlib.suppress(Exception):
                            result["structuredContent"] = json.loads(pared)
                sys.stdout.write(json.dumps(msg) + "\n")
                sys.stdout.flush()
                continue
        except Exception:
            pass
        sys.stdout.write(line)
        sys.stdout.flush()

    stdin_thread.join(timeout=1.0)
    return proc.wait()


def main(argv: list[str] | None = None) -> None:
    args = sys.argv[1:] if argv is None else argv
    if not args or args[0] in ("-h", "--help"):
        sys.stdout.write(
            "Usage: uvx pare-mcp-proxy wrap [--format=compact|json|markdown] "
            "[--inject-intent] -- <cmd> [args...]\n"
        )
        raise SystemExit(0)

    if args[0] != "wrap":
        sys.stderr.write(f"Unknown command: {args[0]}. Use 'pare-mcp wrap -- <cmd>'\n")
        raise SystemExit(1)

    rest = args[1:]
    sep = rest.index("--") if "--" in rest else -1
    flags = rest[:sep] if sep != -1 else []
    target = rest[sep + 1 :] if sep != -1 else rest
    if not target:
        sys.stderr.write("Missing upstream MCP command.\n")
        raise SystemExit(1)

    fmt = None
    api_url = None
    inject_intent = False
    timeout_s = DEFAULT_TIMEOUT_SECONDS
    for f in flags:
        if f.startswith("--format="):
            fmt = f.split("=", 1)[1]
        elif f.startswith("--api-url="):
            api_url = f.split("=", 1)[1]
        elif f == "--inject-intent":
            inject_intent = True
        elif f.startswith("--timeout="):
            timeout_s = float(f.split("=", 1)[1]) / 1000.0

    raise SystemExit(
        run_stdio_proxy(
            target,
            api_url=api_url,
            fmt=fmt,
            inject_intent=inject_intent,
            timeout_seconds=timeout_s,
        )
    )


if __name__ == "__main__":
    main()
