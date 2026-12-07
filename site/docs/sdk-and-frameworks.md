# SDKs & Agent Frameworks

> Embed PareMCP directly into TypeScript, Python, LangGraph, CrewAI, and PydanticAI tool pipelines with zero runtime dependencies.

Canonical HTML: https://paremcp.dev/docs/sdk-and-frameworks.html
Full Docs Index: https://paremcp.dev/llms.txt

If your agent calls REST APIs, databases, or custom Python/TypeScript functions directly (outside stdio MCP), import the zero-dependency client SDKs from `pare-mcp-proxy`.

## TypeScript / Node.js SDK

Install `pare-mcp-proxy` (Node `>= 20`, ESM, zero runtime dependencies):

```bash
npm install pare-mcp-proxy
```

### `parePayload(payload, options?)`

```ts
import { parePayload } from "pare-mcp-proxy";

const rawJson = await fetchGithubPullRequests("paremcp/pare-mcp");

const result = await parePayload(rawJson, {
  tool: "github:list_pull_requests",
  intent: "open PR numbers, titles, authors, and html_url",
  format: "compact",
  timeoutMs: 1500,
});

console.log(result.text); // Compressed payload (or original rawJson on fail-open)
if (result.pared && result.stats) {
  console.log(
    `Saved ${result.stats.savedPct}% (${result.stats.tokensOriginal} -> ${result.stats.tokensReturned} tokens)`
  );
}
```

#### `PareOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | `process.env.PARE_API_KEY` | Bearer key (`pare_live_...` or `pare_x402_...`) |
| `apiUrl` | `string` | `process.env.PARE_API_URL` or `https://api.paremcp.dev` | API base URL |
| `paymentSignature` | `string` | `process.env.PARE_PAYMENT_SIGNATURE` | Optional x402 v2 payment proof |
| `tool` | `string` | — | Source tool identifier (`X-Pare-Tool`) for schema cache scoping |
| `intent` | `string` | — | Natural-language field focus hint (`X-Agent-Intent`) |
| `format` | `"compact" \| "json" \| "markdown"` | Server auto-adaptive | Desired output format (`X-Pare-Format`) |
| `structured` | `boolean` | `false` | Forces strictly valid JSON (`X-Pare-Structured: true`) |
| `contentType` | `string` | `"application/json"` | Request `Content-Type` (`text/html`, `text/plain`, etc.) |
| `timeoutMs` | `number` | `1500` | Fail-open abort timeout in milliseconds |

#### `PareResponse`

```ts
export interface PareResponse {
  text: string;           // Pared output, or untouched original payload on fail-open
  pared: boolean;         // true if compressed by API; false if bypassed or failed open
  stats?: {
    tokensOriginal: number;
    tokensReturned: number;
    savedPct: number;
    estSavingsUsd: number;
    cacheStatus: string;  // "DETERMINISTIC" | "HIT" | "MISS"
    latencyMs: number;
  };
}
```

### Programmatic Stdio Proxy

You can also embed the stdio proxy inside custom Node MCP harnesses using `runStdioProxy`:

```ts
import { runStdioProxy } from "pare-mcp-proxy";

const exitCode = await runStdioProxy({
  command: "npx",
  args: ["-y", "@modelcontextprotocol/server-github"],
  apiKey: process.env.PARE_API_KEY,
  format: "compact",
  injectIntent: false,
  timeoutMs: 1500,
});
```

---

## Python SDK (`pare-mcp-proxy`)

Install via `pip` or `uv` (Python `>= 3.11`, stdlib-only, zero runtime dependencies):

```bash
pip install pare-mcp-proxy
# or
uv add pare-mcp-proxy
```

### `@pare_tool` Decorator (Sync & Async)

`@pare_tool` works transparently on both synchronous and `async def` functions that return `str`, `dict`, or `list`:

```python
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    return github_client.get_pulls(repo, state="open")

@pare_tool(intent="issue keys, summaries, and statuses", fmt="compact")
async def search_jira_sprint(jql: str) -> dict:
    return await jira_client.search(jql)
```

### `pare_payload(...)` Direct Function

```python
from pare_mcp import pare_payload

slim = pare_payload(
    raw_dict_or_str,
    tool="stripe:list_charges",
    intent="charge ids, amounts, currencies, and failure_message",
    fmt="json",
    structured=True,
    timeout_seconds=1.5,
)
```

---

## Framework Recipes

### LangGraph / LangChain

Place `@pare_tool` **under** `@tool` so LangChain inspects the tool signature while PareMCP slims the return value:

```python
from langchain_core.tools import tool
from pare_mcp import pare_tool

@tool
@pare_tool(intent="issue id, title, state, and assignee login")
def list_github_issues(owner: str, repo: str) -> list[dict]:
    """Fetch open GitHub issues for a repository."""
    return fetch_issues_from_github(owner, repo)
```

### CrewAI

```python
from crewai.tools import tool
from pare_mcp import pare_tool

@tool("Search Confluence Pages")
@pare_tool(intent="page ids, titles, space keys, and webui links")
def search_confluence(query: str) -> dict:
    """Search internal engineering docs in Confluence."""
    return confluence_api.search(query)
```

### PydanticAI

```python
from pydantic_ai import Agent
from pare_mcp import pare_tool

agent = Agent("anthropic:claude-sonnet-4-0")

@agent.tool_plain
@pare_tool(intent="sentry issue id, title, count, and culprit")
async def get_recent_sentry_errors(project: str) -> list[dict]:
    return await sentry_client.list_issues(project)
```

> [!TIP]
> When your framework expects a parsed Python `dict` or `list` rather than a compact string (for example, a Pydantic return schema), call `pare_payload(..., structured=True)` and `json.loads()` the output — falling back to the raw object if parsing fails.
