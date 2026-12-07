# pare-mcp (Python)

Lightweight, zero-dependency Python MCP wrapper (`uvx pare-mcp`) and `@pare_tool` middleware decorator for LangGraph, CrewAI, and PydanticAI, powered by [paremcp.dev](https://paremcp.dev).

## Quickstart

```bash
uvx pare-mcp wrap -- uvx mcp-server-postgres postgresql://...
```

```python
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    ...
```
