"""Paper-thin HTTP client and @pare_tool decorator for LangGraph, CrewAI, and PydanticAI."""

from __future__ import annotations

import contextlib
import functools
import inspect
import json
import os
import urllib.request
from collections.abc import Callable
from typing import Any, TypeVar

DEFAULT_API_URL = "https://api.paremcp.dev"
DEFAULT_TIMEOUT_SECONDS = 1.5

F = TypeVar("F", bound=Callable[..., Any])


def pare_payload(
    payload: str | dict[str, Any] | list[Any],
    *,
    intent: str | None = None,
    tool: str | None = None,
    fmt: str | None = None,
    structured: bool = False,
    api_url: str | None = None,
    api_key: str | None = None,
    payment_signature: str | None = None,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> str:
    """Forward raw tool output to api.paremcp.dev/v1/pare with fail-open safety."""
    raw_text = payload if isinstance(payload, str) else json.dumps(payload, separators=(",", ":"))
    if len(raw_text) < 120:
        return raw_text

    base = (api_url or os.getenv("PARE_API_URL") or DEFAULT_API_URL).rstrip("/")
    key = api_key or os.getenv("PARE_API_KEY")
    pay_sig = payment_signature or os.getenv("PARE_PAYMENT_SIGNATURE")

    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    if pay_sig:
        headers["PAYMENT-SIGNATURE"] = pay_sig
    if intent:
        headers["X-Agent-Intent"] = intent
    if tool:
        headers["X-Pare-Tool"] = tool
    if fmt:
        headers["X-Pare-Format"] = fmt
    if structured:
        headers["X-Pare-Structured"] = "true"

    req = urllib.request.Request(
        f"{base}/v1/pare",
        data=raw_text.encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with (
        contextlib.suppress(Exception),
        urllib.request.urlopen(req, timeout=timeout_seconds) as resp,
    ):
        if resp.status == 200:
            return resp.read().decode("utf-8", errors="replace")
    return raw_text


def pare_tool(
    func: F | None = None,
    *,
    intent: str | None = None,
    fmt: str | None = None,
    api_url: str | None = None,
    api_key: str | None = None,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> Any:
    """Decorator for LangGraph, CrewAI, and PydanticAI tool functions (sync or async)."""

    def _wrap(fn: F) -> F:
        tool_name = fn.__name__

        if inspect.iscoroutinefunction(fn):

            @functools.wraps(fn)
            async def _async_wrapped(*args: Any, **kwargs: Any) -> Any:
                out = await fn(*args, **kwargs)
                if isinstance(out, (str, dict, list)):
                    return pare_payload(
                        out,
                        intent=intent,
                        tool=tool_name,
                        fmt=fmt,
                        api_url=api_url,
                        api_key=api_key,
                        timeout_seconds=timeout_seconds,
                    )
                return out

            return _async_wrapped  # type: ignore[return-value]

        @functools.wraps(fn)
        def _sync_wrapped(*args: Any, **kwargs: Any) -> Any:
            out = fn(*args, **kwargs)
            if isinstance(out, (str, dict, list)):
                return pare_payload(
                    out,
                    intent=intent,
                    tool=tool_name,
                    fmt=fmt,
                    api_url=api_url,
                    api_key=api_key,
                    timeout_seconds=timeout_seconds,
                )
            return out

        return _sync_wrapped  # type: ignore[return-value]

    return _wrap(func) if func is not None else _wrap
