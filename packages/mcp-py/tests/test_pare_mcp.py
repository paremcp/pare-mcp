"""Tests for Python @pare_tool decorator and lightweight stdio MCP wrapper."""

from __future__ import annotations

import asyncio
import json
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from pare_mcp import pare_tool


def _start_stub_pare_api() -> tuple[ThreadingHTTPServer, str]:
    class _Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8")
            if self.headers.get("X-Pare-Structured") == "true":
                body = json.dumps({"pared": True, "len": len(raw)}).encode("utf-8")
            else:
                intent = self.headers.get("X-Agent-Intent", "")
                tool = self.headers.get("X-Pare-Tool", "")
                body = f"[PY-PARED|tool={tool}|intent={intent}]".encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}"


def test_pare_tool_sync_and_async_decorators() -> None:
    server, url = _start_stub_pare_api()
    try:

        @pare_tool(intent="only PR titles", api_url=url)
        def fetch_github_prs() -> list[dict]:
            return [{"number": i, "title": f"PR {i}", "noise": "x" * 80} for i in range(5)]

        @pare_tool(intent="async titles", api_url=url)
        async def async_fetch_prs() -> list[dict]:
            return [{"number": i, "title": f"Async PR {i}", "noise": "x" * 80} for i in range(5)]

        assert fetch_github_prs() == "[PY-PARED|tool=fetch_github_prs|intent=only PR titles]"
        assert asyncio.run(async_fetch_prs()) == (
            "[PY-PARED|tool=async_fetch_prs|intent=async titles]"
        )
    finally:
        server.shutdown()


def test_pare_tool_fails_open_when_api_unreachable() -> None:
    @pare_tool(api_url="http://127.0.0.1:1", timeout_seconds=0.1)
    def fetch_data() -> str:
        return "x" * 200

    assert fetch_data() == "x" * 200


def test_python_stdio_proxy_strips_intent_and_pares_output(tmp_path) -> None:
    server, url = _start_stub_pare_api()
    mock_mcp = tmp_path / "mock_mcp.py"
    mock_mcp.write_text(
        "import json, sys\n"
        "for line in sys.stdin:\n"
        "  msg = json.loads(line)\n"
        "  if msg.get('method') == 'tools/call':\n"
        "    args = msg['params'].get('arguments', {})\n"
        "    out = json.dumps({'args': args, 'pad': 'x' * 200})\n"
        "    res = {'content': [{'type': 'text', 'text': out}]}\n"
        "    print(json.dumps({'jsonrpc': '2.0', 'id': msg['id'], 'result': res}), flush=True)\n"
    )
    try:
        proc = subprocess.run(
            [
                sys.executable,
                "-m",
                "pare_mcp.cli",
                "wrap",
                f"--api-url={url}",
                "--",
                sys.executable,
                str(mock_mcp),
            ],
            input=json.dumps(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {
                        "name": "jira_search",
                        "arguments": {"q": "open", "_pare_intent": "ticket keys"},
                    },
                }
            )
            + "\n",
            capture_output=True,
            text=True,
            check=True,
        )
        resp = json.loads(proc.stdout.strip())
        assert (
            resp["result"]["content"][0]["text"]
            == "[PY-PARED|tool=jira_search|intent=ticket keys]"
        )
    finally:
        server.shutdown()
