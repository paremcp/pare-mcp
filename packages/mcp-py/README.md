# pare-mcp-proxy (Python)

Lightweight, zero-dependency Python MCP proxy (`uvx pare-mcp-proxy`) and `@pare_tool` middleware decorator for LangGraph, CrewAI, and PydanticAI, powered by [paremcp.dev](https://paremcp.dev).

## Quickstart

```bash
uvx pare-mcp-proxy wrap -- uvx mcp-server-postgres postgresql://...
```

```python
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    ...
```

<!-- mcp-name: dev.paremcp/pare-mcp-proxy -->
