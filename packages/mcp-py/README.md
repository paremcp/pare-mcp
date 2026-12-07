# paremcp-proxy (Python)

Lightweight, zero-dependency Python MCP proxy (`uvx paremcp-proxy`) and `@pare_tool` middleware decorator for LangGraph, CrewAI, and PydanticAI, powered by [paremcp.dev](https://paremcp.dev).

## Quickstart

```bash
uvx paremcp-proxy wrap -- uvx mcp-server-postgres postgresql://...
```

```python
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    ...
```
