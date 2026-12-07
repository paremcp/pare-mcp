"""Realistic bloated tool-output fixtures representing the top 15 MCP servers.

Each fixture includes:
  - server: MCP server name
  - tool: representative MCP tool name
  - content_type: application/json or text/html
  - payload: realistic raw response bytes (matching actual API schemas & metadata bloat)
  - required_facts: key identifiers/values that MUST survive compression intact (accuracy check)
"""

from __future__ import annotations

import json
from dataclasses import dataclass


@dataclass(frozen=True)
class BenchmarkCase:
    server: str
    tool: str
    content_type: str
    payload: bytes
    required_facts: tuple[str, ...]
    intent: str


def _github_prs() -> BenchmarkCase:
    items = [
        {
            "url": f"https://api.github.com/repos/paremcp/pare-engine/pulls/{i}",
            "id": 2100000 + i,
            "node_id": f"PR_kwDOPare000{i}",
            "html_url": f"https://github.com/paremcp/pare-engine/pull/{i}",
            "diff_url": f"https://github.com/paremcp/pare-engine/pull/{i}.diff",
            "patch_url": f"https://github.com/paremcp/pare-engine/pull/{i}.patch",
            "issue_url": f"https://api.github.com/repos/paremcp/pare-engine/issues/{i}",
            "commits_url": f"https://api.github.com/repos/paremcp/pare-engine/pulls/{i}/commits",
            "review_comments_url": f"https://api.github.com/repos/paremcp/pare-engine/pulls/{i}/comments",
            "comments_url": f"https://api.github.com/repos/paremcp/pare-engine/issues/{i}/comments",
            "statuses_url": f"https://api.github.com/repos/paremcp/pare-engine/statuses/sha{i}",
            "number": i,
            "state": "open" if i % 3 else "closed",
            "locked": False,
            "title": f"Optimize stage-1 tabular packing #{i}",
            "draft": False,
            "milestone": None,
            "assignee": None,
            "assignees": [],
            "requested_reviewers": [],
            "labels": [],
            "body": "",
            "user": {
                "login": f"contributor{i % 6}",
                "id": 900 + (i % 6),
                "node_id": f"MDQ6VXNlcjkw{i % 6}",
                "avatar_url": f"https://avatars.githubusercontent.com/u/{900 + i}?v=4",
                "gravatar_id": "",
                "followers_url": f"https://api.github.com/users/contributor{i % 6}/followers",
                "following_url": f"https://api.github.com/users/contributor{i % 6}/following",
                "gists_url": f"https://api.github.com/users/contributor{i % 6}/gists",
                "starred_url": f"https://api.github.com/users/contributor{i % 6}/starred",
                "subscriptions_url": f"https://api.github.com/users/contributor{i % 6}/subscriptions",
                "organizations_url": f"https://api.github.com/users/contributor{i % 6}/orgs",
                "repos_url": f"https://api.github.com/users/contributor{i % 6}/repos",
                "events_url": f"https://api.github.com/users/contributor{i % 6}/events",
                "received_events_url": f"https://api.github.com/users/contributor{i % 6}/received_events",
                "type": "User",
                "site_admin": False,
            },
            "_links": {
                "self": {"href": f"https://api.github.com/repos/paremcp/pare-engine/pulls/{i}"},
                "html": {"href": f"https://github.com/paremcp/pare-engine/pull/{i}"},
                "issue": {"href": f"https://api.github.com/repos/paremcp/pare-engine/issues/{i}"},
                "comments": {"href": f"https://api.github.com/repos/paremcp/pare-engine/issues/{i}/comments"},
            },
        }
        for i in range(1, 26)
    ]
    return BenchmarkCase(
        server="GitHub",
        tool="list_pull_requests",
        content_type="application/json",
        payload=json.dumps(items, indent=2).encode(),
        required_facts=("Optimize stage-1 tabular packing #1", "Optimize stage-1 tabular packing #25", "contributor1"),
        intent="open pull request numbers, titles, and authors",
    )


def _jira_search() -> BenchmarkCase:
    data = {
        "expand": "schema,names",
        "startAt": 0,
        "maxResults": 25,
        "total": 25,
        "issues": [
            {
                "expand": "operations,versionedRepresentations,editmeta,changelog",
                "id": f"102{i:02d}",
                "self": f"https://acme.atlassian.net/rest/api/3/issue/102{i:02d}",
                "key": f"ENG-{100 + i}",
                "fields": {
                    "summary": f"Fix checkout webhook retry storm #{i}",
                    "status": {
                        "self": "https://acme.atlassian.net/rest/api/3/status/3",
                        "description": "",
                        "iconUrl": "https://acme.atlassian.net/images/icons/statuses/inprogress.png",
                        "name": "In Progress" if i % 2 else "To Do",
                        "id": "3",
                    },
                    "priority": {
                        "self": "https://acme.atlassian.net/rest/api/3/priority/2",
                        "iconUrl": "https://acme.atlassian.net/images/icons/priorities/high.svg",
                        "name": "High" if i % 4 == 0 else "Medium",
                        "id": "2",
                    },
                    "assignee": {
                        "self": "https://acme.atlassian.net/rest/api/3/user?accountId=123",
                        "accountId": f"5b10ac8d82e05b22cc7d4ef{i % 5}",
                        "avatarUrls": {
                            "48x48": "https://avatar-management.services.atlassian.com/48.png",
                            "24x24": "https://avatar-management.services.atlassian.com/24.png",
                            "16x16": "https://avatar-management.services.atlassian.com/16.png",
                            "32x32": "https://avatar-management.services.atlassian.com/32.png",
                        },
                        "displayName": f"Engineer {i % 5}",
                        "active": True,
                        "accountType": "atlassian",
                    },
                    "labels": [],
                    "resolution": None,
                    "customfield_10019": None,
                    "customfield_10020": None,
                },
            }
            for i in range(1, 26)
        ],
    }
    return BenchmarkCase(
        server="Jira",
        tool="search_issues",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("ENG-101", "ENG-125", "Fix checkout webhook retry storm #1", "In Progress"),
        intent="issue keys, summaries, statuses, and assignees",
    )


def _linear_issues() -> BenchmarkCase:
    data = {
        "nodes": [
            {
                "id": f"lin-uuid-{i:04d}-99aa-bbcc",
                "identifier": f"PAR-{i}",
                "title": f"Add streaming SSE transport test #{i}",
                "priority": (i % 4) + 1,
                "state": {"id": "st-1", "name": "Started" if i % 2 else "Backlog", "type": "started"},
                "assignee": {"id": f"usr-{i % 4}", "name": f"Alex {i % 4}", "avatarUrl": None},
                "estimate": None,
                "archivedAt": None,
                "canceledAt": None,
                "completedAt": None,
                "snoozedUntilAt": None,
                "labels": {"nodes": []},
                "url": f"https://linear.app/paremcp/issue/PAR-{i}",
            }
            for i in range(1, 31)
        ]
    }
    return BenchmarkCase(
        server="Linear",
        tool="list_issues",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("PAR-1", "PAR-30", "Add streaming SSE transport test #1", "Started"),
        intent="issue identifiers, titles, state, and assignee",
    )


def _notion_search() -> BenchmarkCase:
    data = {
        "object": "list",
        "results": [
            {
                "object": "page",
                "id": f"a1b2c3d4-0000-4000-8000-{i:012d}",
                "created_time": "2026-10-01T10:00:00.000Z",
                "last_edited_time": f"2026-11-{(i % 28) + 1:02d}T15:30:00.000Z",
                "created_by": {"object": "user", "id": "u-1"},
                "last_edited_by": {"object": "user", "id": "u-2"},
                "cover": None,
                "icon": None,
                "parent": {"type": "database_id", "database_id": "db-9999"},
                "archived": False,
                "in_trash": False,
                "url": f"https://www.notion.so/Runbook-{i}",
                "public_url": None,
                "title": f"Production Incident Runbook #{i}",
                "status": "Verified" if i % 2 else "Draft",
            }
            for i in range(1, 26)
        ],
        "next_cursor": None,
        "has_more": False,
    }
    return BenchmarkCase(
        server="Notion",
        tool="search_pages",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("Production Incident Runbook #1", "Production Incident Runbook #25", "Verified"),
        intent="page titles, statuses, and URLs",
    )


def _brave_search() -> BenchmarkCase:
    data = {
        "type": "search",
        "query": {"original": "mcp payload compression", "is_navigational": False, "postal_code": ""},
        "web": {
            "type": "search",
            "results": [
                {
                    "title": f"Scaling MCP Agents: Benchmark Study #{i}",
                    "url": f"https://engineering.example{i}.dev/mcp-tokens",
                    "is_source_local": False,
                    "is_source_both": False,
                    "description": f"Reducing tool output tokens from 18k to 2k improves agent reasoning speed #{i}.",
                    "page_age": "2026-10-12T00:00:00",
                    "language": "en",
                    "family_friendly": True,
                    "type": "search_result",
                    "subtype": "generic",
                    "meta_url": {
                        "scheme": "https",
                        "netloc": f"engineering.example{i}.dev",
                        "hostname": f"engineering.example{i}.dev",
                        "favicon": f"https://imgs.search.brave.com/favicon-{i}.png",
                        "path": "/mcp-tokens",
                    },
                    "thumbnail": None,
                    "extra_snippets": [],
                }
                for i in range(1, 21)
            ],
        },
    }
    return BenchmarkCase(
        server="Brave Search",
        tool="web_search",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("Scaling MCP Agents: Benchmark Study #1", "https://engineering.example20.dev/mcp-tokens"),
        intent="result titles, urls, and descriptions",
    )


def _playwright_html() -> BenchmarkCase:
    nav_links = "".join(f'<li><a href="/cat/{i}">Category {i}</a></li>' for i in range(40))
    rows = "".join(
        f"<tr><td>pare-v{i}.0</td><td>{80 + (i % 10)}%</td><td>{4 + (i % 4)}ms</td></tr>"
        for i in range(1, 16)
    )
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>PareMCP Benchmarks & Architecture</title>
  <style>
    body {{ font-family: sans-serif; margin: 0; padding: 0; color: #111; }}
    .nav {{ display: flex; gap: 12px; }}
    {" ".join(f".cls-{i} {{ padding: {i}px; margin: {i}px; }}" for i in range(60))}
  </style>
  <script>
    window.__ANALYTICS__ = {{ session: "abc123", events: [{",".join(str(i) for i in range(120))}] }};
    function trackClick(e) {{ console.log("clicked", e); }}
  </script>
</head>
<body>
  <header><nav><ul>{nav_links}</ul></nav></header>
  <aside><div class="promo">Subscribe to newsletter {"spam " * 60}</div></aside>
  <main>
    <h1>PareMCP Edge Compression Benchmarks</h1>
    <p>PareMCP strips verbose metadata and hoists repeated JSON keys into compact tables in under 5ms.</p>
    <h2>Release Latency Table</h2>
    <table>
      <thead><tr><th>Release</th><th>Tokens Saved</th><th>Stage 1 Latency</th></tr></thead>
      <tbody>{rows}</tbody>
    </table>
  </main>
  <footer><p>Copyright 2026 PareMCP Inc. All rights reserved. {"Legal boilerplate. " * 40}</p></footer>
</body>
</html>"""
    return BenchmarkCase(
        server="Playwright",
        tool="browser_snapshot",
        content_type="text/html",
        payload=html.encode(),
        required_facts=("PareMCP Edge Compression Benchmarks", "pare-v1.0", "pare-v15.0"),
        intent="main benchmark heading and release latency table",
    )


def _postgres_rows() -> BenchmarkCase:
    rows = [
        {
            "order_id": f"ORD-2026-{i:05d}",
            "customer_tier": "enterprise" if i % 4 == 0 else "pro",
            "region": "us-east-1" if i % 2 else "eu-west-1",
            "amount_cents": 2500 + i * 100,
            "currency": "USD",
            "status": "settled",
            "refund_reason": None,
            "dispute_id": None,
            "metadata_notes": "",
            "created_at": f"2026-11-{(i % 28) + 1:02d}T12:00:00Z",
        }
        for i in range(1, 51)
    ]
    return BenchmarkCase(
        server="PostgreSQL",
        tool="query_table",
        content_type="application/json",
        payload=json.dumps({"row_count": len(rows), "rows": rows}, indent=2).encode(),
        required_facts=("ORD-2026-00001", "ORD-2026-00050", "settled"),
        intent="order ids, amounts, and statuses",
    )


def _stripe_charges() -> BenchmarkCase:
    data = {
        "object": "list",
        "url": "/v1/charges",
        "has_more": False,
        "data": [
            {
                "id": f"ch_3QPare{i:06d}",
                "object": "charge",
                "amount": 500 * ((i % 3) + 1),
                "amount_captured": 500 * ((i % 3) + 1),
                "amount_refunded": 0,
                "application": None,
                "application_fee": None,
                "balance_transaction": f"txn_3QPare{i:06d}",
                "captured": True,
                "created": 1760000000 + i * 60,
                "currency": "usd",
                "customer": f"cus_Pare{i % 10}",
                "description": f"PareMCP credit top-up #{i}",
                "disputed": False,
                "failure_code": None,
                "failure_message": None,
                "fraud_details": {},
                "invoice": None,
                "livemode": True,
                "metadata": {},
                "on_behalf_of": None,
                "paid": True,
                "receipt_email": None,
                "receipt_number": None,
                "shipping": None,
                "status": "succeeded",
            }
            for i in range(1, 31)
        ],
    }
    return BenchmarkCase(
        server="Stripe",
        tool="list_charges",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("ch_3QPare000001", "ch_3QPare000030", "succeeded"),
        intent="charge ids, amounts, customers, and status",
    )


def _slack_history() -> BenchmarkCase:
    data = {
        "ok": True,
        "messages": [
            {
                "type": "message",
                "subtype": None,
                "ts": f"176200{i:04d}.001200",
                "user": f"U0{i % 6}PARE",
                "team": "T01PARE",
                "text": f"Deploy #{i} passed smoke checks in us-east-1",
                "blocks": [],
                "attachments": [],
                "reactions": [],
                "edited": None,
                "thread_ts": None,
                "reply_count": 0,
                "is_locked": False,
                "subscribed": False,
            }
            for i in range(1, 36)
        ],
        "has_more": False,
        "pin_count": 0,
        "response_metadata": {"next_cursor": ""},
    }
    return BenchmarkCase(
        server="Slack",
        tool="conversations_history",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("Deploy #1 passed smoke checks in us-east-1", "Deploy #35 passed smoke checks in us-east-1"),
        intent="recent messages and authors",
    )


def _confluence_pages() -> BenchmarkCase:
    data = {
        "results": [
            {
                "id": f"8840{i:02d}",
                "type": "page",
                "status": "current",
                "title": f"Architecture Decision Record #{i}: Serverless Metering",
                "space": {"key": "ENG", "name": "Engineering"},
                "version": {"number": (i % 5) + 1, "minorEdit": False},
                "extensions": {"position": i},
                "_expandable": {
                    "container": "/rest/api/space/ENG",
                    "metadata": "",
                    "operations": "",
                    "children": f"/rest/api/content/8840{i:02d}/child",
                    "restrictions": f"/rest/api/content/8840{i:02d}/restriction",
                    "history": f"/rest/api/content/8840{i:02d}/history",
                    "ancestors": "",
                    "body": "",
                    "descendants": f"/rest/api/content/8840{i:02d}/descendant",
                },
                "_links": {
                    "webui": f"/spaces/ENG/pages/8840{i:02d}",
                    "edit": f"/pages/resumedraft.action?draftId=8840{i:02d}",
                    "tinyui": f"/x/AB{i}",
                    "self": f"https://acme.atlassian.net/wiki/rest/api/content/8840{i:02d}",
                },
            }
            for i in range(1, 26)
        ],
        "start": 0,
        "limit": 25,
        "size": 25,
        "_links": {"base": "https://acme.atlassian.net/wiki", "context": "/wiki"},
    }
    return BenchmarkCase(
        server="Confluence",
        tool="search_pages",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("884001", "884025", "Architecture Decision Record #1: Serverless Metering"),
        intent="page ids, titles, and versions",
    )


def _sentry_issues() -> BenchmarkCase:
    items = [
        {
            "id": f"5500{i:03d}",
            "shortId": f"PARE-{i}",
            "title": f"TimeoutError: Upstream MCP server exceeded 1500ms (#{i})",
            "culprit": f"engine/handler.py in handle_request_{i % 4}",
            "permalink": f"https://sentry.io/organizations/paremcp/issues/5500{i:03d}/",
            "level": "error" if i % 3 else "warning",
            "status": "unresolved",
            "substatus": "ongoing",
            "isPublic": False,
            "isBookmarked": False,
            "isSubscribed": False,
            "hasSeen": False,
            "annotations": [],
            "assignedTo": None,
            "count": str(10 + i * 3),
            "userCount": i,
            "firstSeen": "2026-11-01T00:00:00Z",
            "lastSeen": "2026-12-06T20:00:00Z",
            "project": {"id": "1", "name": "pare-engine", "slug": "pare-engine", "platform": "python"},
        }
        for i in range(1, 26)
    ]
    return BenchmarkCase(
        server="Sentry",
        tool="list_issues",
        content_type="application/json",
        payload=json.dumps(items, indent=2).encode(),
        required_facts=("PARE-1", "PARE-25", "TimeoutError: Upstream MCP server exceeded 1500ms (#1)"),
        intent="unresolved sentry issues, counts, and culprits",
    )


def _datadog_logs() -> BenchmarkCase:
    data = {
        "data": [
            {
                "id": f"AQAAAZPareLog{i:06d}",
                "type": "log",
                "attributes": {
                    "timestamp": f"2026-12-06T22:{i % 60:02d}:00.000Z",
                    "status": "error" if i % 5 == 0 else "info",
                    "service": "pare-engine",
                    "host": f"lambda-arm64-{i % 3}",
                    "message": f"pare_request cache_status=HIT saved_pct=88.{i % 9} latency_ms=4.{i % 9}",
                    "tags": ["env:prod", "region:us-east-1"],
                },
            }
            for i in range(1, 41)
        ],
        "meta": {"elapsed": 14, "status": "done", "warnings": []},
        "links": {"next": None},
    }
    return BenchmarkCase(
        server="Datadog",
        tool="search_logs",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("pare-engine", "pare_request cache_status=HIT", "lambda-arm64-0"),
        intent="log timestamps, statuses, and messages",
    )


def _cloudflare_dns() -> BenchmarkCase:
    data = {
        "success": True,
        "errors": [],
        "messages": [],
        "result": [
            {
                "id": f"cfrec{i:028d}",
                "zone_id": "zone00000000000000000000000001",
                "zone_name": "paremcp.dev",
                "name": f"svc-{i}.paremcp.dev",
                "type": "CNAME" if i % 2 else "A",
                "content": f"d{i}.execute-api.us-east-1.amazonaws.com" if i % 2 else f"198.51.100.{i}",
                "proxiable": True,
                "proxied": True,
                "ttl": 1,
                "locked": False,
                "comment": None,
                "tags": [],
                "meta": {"auto_added": False, "managed_by_apps": False, "managed_by_argo_tunnel": False},
            }
            for i in range(1, 31)
        ],
        "result_info": {"page": 1, "per_page": 100, "count": 30, "total_count": 30},
    }
    return BenchmarkCase(
        server="Cloudflare",
        tool="list_dns_records",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("svc-1.paremcp.dev", "svc-30.paremcp.dev", "CNAME"),
        intent="DNS record names, types, and targets",
    )


def _supabase_rows() -> BenchmarkCase:
    rows = [
        {
            "id": i,
            "org_slug": f"team-{i}",
            "plan": "payg" if i % 3 else "free",
            "monthly_calls": 1000 * i,
            "avg_saved_pct": 81.5,
            "deleted_at": None,
            "suspension_reason": None,
            "custom_domain": "",
            "notes": "",
            "updated_at": "2026-12-06T18:00:00Z",
        }
        for i in range(1, 46)
    ]
    return BenchmarkCase(
        server="Supabase",
        tool="select_rows",
        content_type="application/json",
        payload=json.dumps(rows, indent=2).encode(),
        required_facts=("team-1", "team-45", "payg"),
        intent="org slugs, plans, and monthly calls",
    )


def _exa_search() -> BenchmarkCase:
    data = {
        "requestId": "exa-req-000123456",
        "autopromptString": "MCP server token optimization benchmarks",
        "results": [
            {
                "id": f"https://blog.example{i}.ai/mcp-compression",
                "url": f"https://blog.example{i}.ai/mcp-compression",
                "title": f"Cutting Agent Context Bloat by 85% (#{i})",
                "score": round(0.95 - i * 0.01, 3),
                "publishedDate": "2026-11-15T00:00:00.000Z",
                "author": f"Researcher {i}",
                "image": None,
                "favicon": None,
                "highlights": [],
                "highlightScores": [],
                "summary": f"Tabular key-hoisting eliminates repeated JSON keys across MCP tool calls (#{i}).",
            }
            for i in range(1, 21)
        ],
        "costDollars": {"total": 0.005},
    }
    return BenchmarkCase(
        server="Exa",
        tool="search_and_contents",
        content_type="application/json",
        payload=json.dumps(data, indent=2).encode(),
        required_facts=("Cutting Agent Context Bloat by 85% (#1)", "https://blog.example20.ai/mcp-compression"),
        intent="titles, urls, scores, and summaries",
    )


def all_benchmark_cases() -> list[BenchmarkCase]:
    return [
        _github_prs(),
        _jira_search(),
        _linear_issues(),
        _notion_search(),
        _brave_search(),
        _playwright_html(),
        _postgres_rows(),
        _stripe_charges(),
        _slack_history(),
        _confluence_pages(),
        _sentry_issues(),
        _datadog_logs(),
        _cloudflare_dns(),
        _supabase_rows(),
        _exa_search(),
    ]
