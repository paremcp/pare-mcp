# PareMCP Top-15 MCP Server Benchmarks (Stage 1 Deterministic)

> **Overall Result:** `91,642` → `26,747` tokens (**70.8% saved**), median latency **6.18ms**, **100% key facts preserved** (zero LLM calls, est. **\$194.67** saved per 1,000 calls across all 15 tools at \$3/1M input tokens).

| MCP Server | Tool | Original Tokens | Pared Tokens | Saved | Latency | Est. Saved / 1k Calls | Facts Intact |
| --- | --- | ---: | ---: | ---: | ---: | ---: | :---: |
| **GitHub** | `list_pull_requests` | 17,527 | 1,697 | **90.3%** | 13.11ms | \$47.49 | PASS |
| **Jira** | `search_issues` | 10,141 | 1,335 | **86.8%** | 9.10ms | \$26.42 | PASS |
| **Linear** | `list_issues` | 5,574 | 1,780 | **68.1%** | 6.24ms | \$11.38 | PASS |
| **Notion** | `search_pages` | 5,805 | 2,656 | **54.2%** | 6.62ms | \$9.45 | PASS |
| **Brave Search** | `web_search` | 4,062 | 2,039 | **49.8%** | 4.84ms | \$6.07 | PASS |
| **Playwright** | `browser_snapshot` | 2,929 | 281 | **90.4%** | 8.75ms | \$7.94 | PASS |
| **PostgreSQL** | `query_table` | 5,167 | 1,930 | **62.6%** | 5.59ms | \$9.71 | PASS |
| **Stripe** | `list_charges` | 6,523 | 1,897 | **70.9%** | 6.82ms | \$13.88 | PASS |
| **Slack** | `conversations_history` | 4,174 | 1,436 | **65.6%** | 4.61ms | \$8.21 | PASS |
| **Confluence** | `search_pages` | 6,733 | 792 | **88.2%** | 6.14ms | \$17.82 | PASS |
| **Sentry** | `list_issues` | 6,002 | 2,901 | **51.7%** | 7.14ms | \$9.30 | PASS |
| **Datadog** | `search_logs` | 5,088 | 2,877 | **43.5%** | 6.18ms | \$6.63 | PASS |
| **Cloudflare** | `list_dns_records` | 4,713 | 2,003 | **57.5%** | 5.31ms | \$8.13 | PASS |
| **Supabase** | `select_rows` | 4,307 | 1,490 | **65.4%** | 4.70ms | \$8.45 | PASS |
| **Exa** | `search_and_contents` | 2,897 | 1,633 | **43.6%** | 3.50ms | \$3.79 | PASS |

## Reproduce Locally

```bash
python benchmarks/run_benchmarks.py --api-url=https://api.paremcp.dev
```

_Note: Stage 1 is purely deterministic (zero LLM). Enabling Stage 2 intent projection via `X-Agent-Intent` reduces payloads further to only the exact requested fields._
