/**
 * PareMCP interactive browser playground, ROI calculator, 15-server benchmarks,
 * and quickstart tabs (zero external JS dependencies).
 */

const NOISE_KEYS = new Set([
  "_links", "_expandable", "node_id", "etag", "gravatar_id", "avatar_url",
  "avatarUrls", "iconUrl", "followers_url", "following_url", "gists_url",
  "starred_url", "subscriptions_url", "organizations_url", "repos_url",
  "events_url", "received_events_url", "site_admin", "commits_url",
  "review_comments_url", "review_comment_url", "comments_url", "statuses_url",
  "issue_url", "diff_url", "patch_url", "timeline_url", "expand", "accountType", "self"
]);

const BENCHMARKS = [
  { server: "GitHub", tool: "list_pull_requests", orig: 17527, pared: 1697, saved: 90.3, ms: 13.11 },
  { server: "Playwright", tool: "browser_snapshot", orig: 2929, pared: 281, saved: 90.4, ms: 8.75 },
  { server: "Confluence", tool: "search_pages", orig: 6733, pared: 792, saved: 88.2, ms: 6.14 },
  { server: "Jira", tool: "search_issues", orig: 10141, pared: 1335, saved: 86.8, ms: 9.10 },
  { server: "Stripe", tool: "list_charges", orig: 6523, pared: 1897, saved: 70.9, ms: 6.82 },
  { server: "Linear", tool: "list_issues", orig: 5574, pared: 1780, saved: 68.1, ms: 6.24 },
  { server: "Slack", tool: "conversations_history", orig: 4174, pared: 1436, saved: 65.6, ms: 4.61 },
  { server: "Supabase", tool: "select_rows", orig: 4307, pared: 1490, saved: 65.4, ms: 4.70 },
  { server: "PostgreSQL", tool: "query_table", orig: 5167, pared: 1930, saved: 62.6, ms: 5.59 },
  { server: "Cloudflare", tool: "list_dns_records", orig: 4713, pared: 2003, saved: 57.5, ms: 5.31 },
  { server: "Notion", tool: "search_pages", orig: 5805, pared: 2656, saved: 54.2, ms: 6.62 },
  { server: "Sentry", tool: "list_issues", orig: 6002, pared: 2901, saved: 51.7, ms: 7.14 },
  { server: "Brave Search", tool: "web_search", orig: 4062, pared: 2039, saved: 49.8, ms: 4.84 },
  { server: "Exa", tool: "search_and_contents", orig: 2897, pared: 1633, saved: 43.6, ms: 3.50 },
  { server: "Datadog", tool: "search_logs", orig: 5088, pared: 2877, saved: 43.5, ms: 6.18 }
];

const QUICKSTART_SNIPPETS = {
  mcp: `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": [
        "-y", "pare-mcp-proxy", "wrap", "--",
        "npx", "-y", "@modelcontextprotocol/server-github"
      ],
      "env": {
        "PARE_API_KEY": "pare_live_...",
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_..."
      }
    }
  }
}

# Or auto-wrap your existing Claude Code / Cursor / Windsurf configs:
# npx -y pare-mcp-proxy login pare_live_...
# npx -y pare-mcp-proxy init
# npx -y pare-mcp-proxy stats`,
  python: `# Wrap any stdio MCP server with uvx:
# uvx pare-mcp-proxy wrap -- uvx mcp-server-postgres postgresql://...

# Or decorate LangGraph / CrewAI / PydanticAI tools in 1 line:
from pare_mcp import pare_tool

@pare_tool(intent="return open PR numbers, titles, and authors")
def list_open_prs(repo: str) -> list[dict]:
    return github_client.get_pulls(repo, state="open")`,
  http: `# Direct stateless payload compression (zero retention):
curl -sS https://api.paremcp.dev/v1/pare \\
  -H "Authorization: Bearer pare_live_..." \\
  -H "Content-Type: application/json" \\
  -H "X-Pare-Tool: github:list_pull_requests" \\
  -H "X-Agent-Intent: open PR numbers, titles, and authors" \\
  --data-binary @bloated_response.json

# Autonomous agents (HTTP 402 / x402 micro-session bundle):
# POST https://api.paremcp.dev/v1/billing/x402-session
# Header: PAYMENT-SIGNATURE: <x402-payment-proof>
# -> Returns HMAC bearer token valid for 250 calls ($0.05 = $0.0002/call)`
};

function makePreset(name) {
  if (name === "github") {
    return JSON.stringify(
      Array.from({ length: 12 }, (_, idx) => {
        const i = idx + 1;
        return {
          url: `https://api.github.com/repos/paremcp/pare-engine/pulls/${i}`,
          id: 2100000 + i,
          node_id: `PR_kwDOPare000${i}`,
          html_url: `https://github.com/paremcp/pare-engine/pull/${i}`,
          diff_url: `https://github.com/paremcp/pare-engine/pull/${i}.diff`,
          patch_url: `https://github.com/paremcp/pare-engine/pull/${i}.patch`,
          commits_url: `https://api.github.com/repos/paremcp/pare-engine/pulls/${i}/commits`,
          review_comments_url: `https://api.github.com/repos/paremcp/pare-engine/pulls/${i}/comments`,
          comments_url: `https://api.github.com/repos/paremcp/pare-engine/issues/${i}/comments`,
          statuses_url: `https://api.github.com/repos/paremcp/pare-engine/statuses/sha${i}`,
          number: i,
          state: i % 3 ? "open" : "closed",
          title: `Optimize stage-1 tabular packing #${i}`,
          draft: false,
          milestone: null,
          assignees: [],
          labels: [],
          body: "",
          user: {
            login: `contributor${i % 4}`,
            id: 900 + (i % 4),
            node_id: `MDQ6VXNlcjkw${i % 4}`,
            avatar_url: `https://avatars.githubusercontent.com/u/${900 + i}?v=4`,
            gravatar_id: "",
            followers_url: `https://api.github.com/users/contributor${i % 4}/followers`,
            following_url: `https://api.github.com/users/contributor${i % 4}/following`,
            repos_url: `https://api.github.com/users/contributor${i % 4}/repos`,
            site_admin: false
          },
          _links: {
            self: { href: `https://api.github.com/repos/paremcp/pare-engine/pulls/${i}` },
            html: { href: `https://github.com/paremcp/pare-engine/pull/${i}` }
          }
        };
      }),
      null,
      2
    );
  }
  if (name === "jira") {
    return JSON.stringify(
      {
        expand: "schema,names",
        startAt: 0,
        total: 10,
        issues: Array.from({ length: 10 }, (_, idx) => {
          const i = idx + 1;
          return {
            expand: "operations,versionedRepresentations,changelog",
            id: `1020${i}`,
            self: `https://acme.atlassian.net/rest/api/3/issue/1020${i}`,
            key: `ENG-${100 + i}`,
            fields: {
              summary: `Fix webhook retry storm #${i}`,
              status: {
                self: "https://acme.atlassian.net/rest/api/3/status/3",
                iconUrl: "https://acme.atlassian.net/images/icons/inprogress.png",
                name: i % 2 ? "In Progress" : "To Do"
              },
              assignee: {
                self: "https://acme.atlassian.net/rest/api/3/user?id=123",
                avatarUrls: { "48x48": "https://avatar.atlassian.com/48.png", "24x24": "https://avatar.atlassian.com/24.png" },
                displayName: `Engineer ${i % 4}`,
                accountType: "atlassian"
              },
              labels: [],
              resolution: null
            }
          };
        })
      },
      null,
      2
    );
  }
  if (name === "confluence") {
    return JSON.stringify(
      {
        start: 0,
        limit: 10,
        _links: { base: "https://acme.atlassian.net/wiki", context: "/wiki" },
        results: Array.from({ length: 10 }, (_, idx) => {
          const i = idx + 1;
          return {
            id: `8840${i}`,
            type: "page",
            status: "current",
            title: `ADR #${i}: Zero-Retention Edge Metering`,
            space: { key: "ENG" },
            version: { number: (i % 4) + 1 },
            _expandable: {
              container: "/rest/api/space/ENG",
              children: `/rest/api/content/8840${i}/child`,
              restrictions: `/rest/api/content/8840${i}/restriction`,
              history: `/rest/api/content/8840${i}/history`
            },
            _links: {
              webui: `/spaces/ENG/pages/8840${i}`,
              self: `https://acme.atlassian.net/wiki/rest/api/content/8840${i}`
            }
          };
        })
      },
      null,
      2
    );
  }
  if (name === "playwright") {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <title>PareMCP Architecture</title>
  <style>.nav { display: flex; } .promo { background: red; padding: 20px; }</style>
  <script>window.__TRACK__ = { ids: [1,2,3,4,5,6,7,8,9,10] }; console.log("analytics");</script>
</head>
<body>
  <header><nav><a href="/">Home</a> <a href="/docs">Docs</a> <a href="/blog">Blog</a> <a href="/pricing">Pricing</a></nav></header>
  <aside>Subscribe to our weekly spam newsletter for 50% off!</aside>
  <main>
    <h1>PareMCP Edge Compression</h1>
    <p>PareMCP strips verbose JSON metadata and HTML boilerplate before tool responses enter your LLM context window.</p>
    <h2>Key Properties</h2>
    <ul>
      <li>Stage 1 deterministic pruning in under 6ms</li>
      <li>Zero payload retention — processed strictly in memory</li>
      <li>Fail-open guarantee with 1.5s timeout</li>
    </ul>
  </main>
  <footer>Copyright 2026 PareMCP. Cookie settings. Legal boilerplate.</footer>
</body>
</html>`;
  }
  return JSON.stringify(
    {
      object: "list",
      url: "/v1/charges",
      has_more: false,
      data: Array.from({ length: 12 }, (_, idx) => {
        const i = idx + 1;
        return {
          id: `ch_3QPare00${i}`,
          amount: 500 * ((i % 3) + 1),
          currency: "usd",
          customer: `cus_Pare${i % 5}`,
          description: `PareMCP credit pack #${i}`,
          paid: true,
          status: "succeeded",
          application: null,
          failure_code: null,
          failure_message: null,
          fraud_details: {},
          metadata: {},
          receipt_email: null,
          shipping: null
        };
      })
    },
    null,
    2
  );
}

// Faithful browser mirror of Stage 1 deterministic pruner
function estimateTokens(str) {
  if (!str) return 0;
  return Math.max(1, Math.ceil(str.length / 3.8));
}

function intentWords(intent) {
  return new Set((intent || "").toLowerCase().match(/[a-z0-9_]+/g) || []);
}

function shouldDropKey(key, words) {
  if (!NOISE_KEYS.has(key)) return false;
  if (words.size === 0) return true;
  const lower = key.toLowerCase();
  if (words.has(lower)) return false;
  return !lower.split("_").some((p) => p.length >= 3 && words.has(p));
}

function pruneValue(val, words) {
  if (Array.isArray(val)) {
    return val
      .map((x) => pruneValue(x, words))
      .filter((x) => x !== null && x !== undefined && x !== "" && !(Array.isArray(x) && x.length === 0) && !(typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 0));
  }
  if (val && typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (shouldDropKey(k, words)) continue;
      const pv = pruneValue(v, words);
      if (pv === null || pv === undefined || pv === "" || (Array.isArray(pv) && pv.length === 0) || (typeof pv === "object" && !Array.isArray(pv) && Object.keys(pv).length === 0)) {
        continue;
      }
      out[k] = pv;
    }
    return out;
  }
  return typeof val === "string" ? val.trim() : val;
}

function flattenRow(obj, prefix = "", depth = 0) {
  const flat = {};
  for (const [k, v] of Object.entries(obj)) {
    const col = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v) && depth < 2 && Object.keys(v).length <= 8) {
      Object.assign(flat, flattenRow(v, col, depth + 1));
    } else {
      flat[col] = v;
    }
  }
  return flat;
}

function formatCell(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.replace(/\r?\n/g, "\\n").replace(/\|/g, "\\|");
  if (typeof v === "object") return JSON.stringify(v).replace(/\|/g, "\\|");
  return String(v);
}

function tabularCandidate(arr) {
  if (!Array.isArray(arr) || arr.length < 2 || !arr.every((x) => x && typeof x === "object" && !Array.isArray(x))) {
    return null;
  }
  const rows = arr.map((x) => flattenRow(x));
  const cols = [];
  let filled = 0;
  for (const r of rows) {
    for (const k of Object.keys(r)) {
      if (!cols.includes(k)) cols.push(k);
      filled += 1;
    }
  }
  if (cols.length === 0 || cols.length > 30) return null;
  if (filled / (rows.length * cols.length) < 0.5) return null;
  return { cols, rows };
}

function renderTable(tab, fmt, label = "") {
  if (fmt === "markdown") {
    const lines = [];
    if (label) lines.push(`### ${label} (${tab.rows.length})`);
    lines.push(`| ${tab.cols.join(" | ")} |`);
    lines.push(`| ${tab.cols.map(() => "---").join(" | ")} |`);
    for (const r of tab.rows) {
      lines.push(`| ${tab.cols.map((c) => formatCell(r[c])).join(" | ")} |`);
    }
    return lines.join("\n");
  }
  const prefix = label ? `${label} ` : "";
  const lines = [`[${prefix}${tab.rows.length} items | ${tab.cols.join(",")}]`];
  for (const r of tab.rows) {
    lines.push(tab.cols.map((c) => formatCell(r[c])).join(" | "));
  }
  return lines.join("\n");
}

function pareInBrowser(raw, fmt, intent) {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      const pruned = pruneValue(parsed, intentWords(intent));
      if (fmt === "json") return JSON.stringify(pruned);
      if (Array.isArray(pruned)) {
        const tab = tabularCandidate(pruned);
        return tab ? renderTable(tab, fmt) : JSON.stringify(pruned);
      }
      if (pruned && typeof pruned === "object") {
        const sections = [];
        const scalars = [];
        const rem = {};
        for (const [k, v] of Object.entries(pruned)) {
          const tab = tabularCandidate(v);
          if (tab) {
            sections.push(renderTable(tab, fmt, k));
          } else if (v && typeof v === "object" && !Array.isArray(v)) {
            let hoisted = false;
            const subRem = {};
            for (const [sk, sv] of Object.entries(v)) {
              const stab = tabularCandidate(sv);
              if (stab) {
                sections.push(renderTable(stab, fmt, `${k}.${sk}`));
                hoisted = true;
              } else {
                subRem[sk] = sv;
              }
            }
            if (hoisted) {
              if (Object.keys(subRem).length > 0) rem[k] = subRem;
            } else {
              rem[k] = v;
            }
          } else if (typeof v !== "object") {
            scalars.push(`${k}: ${v}`);
          } else {
            rem[k] = v;
          }
        }
        if (sections.length > 0) {
          const out = [];
          if (scalars.length > 0) out.push(scalars.join(" | "));
          out.push(...sections);
          if (Object.keys(rem).length > 0) out.push(JSON.stringify(rem));
          return out.join("\n");
        }
      }
      return JSON.stringify(pruned);
    } catch {
      // Fall through to HTML/text
    }
  }

  if (/^<(?:!doctype|html|head|body|div|main|article)/i.test(trimmed)) {
    const doc = new DOMParser().parseFromString(trimmed, "text/html");
    doc.querySelectorAll("script,style,noscript,svg,iframe,nav,footer,header,aside").forEach((n) => n.remove());
    const root = doc.querySelector("main") || doc.querySelector("article") || doc.body;
    const lines = [];
    root.querySelectorAll("h1,h2,h3,p,li").forEach((el) => {
      const txt = (el.textContent || "").trim().replace(/\s+/g, " ");
      if (!txt) return;
      if (el.tagName === "H1") lines.push(`# ${txt}\n`);
      else if (el.tagName === "H2") lines.push(`## ${txt}\n`);
      else if (el.tagName === "LI") lines.push(`- ${txt}`);
      else lines.push(`${txt}\n`);
    });
    const md = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    return fmt === "json" ? JSON.stringify({ markdown: md }) : md;
  }

  return trimmed.replace(/\n{3,}/g, "\n\n");
}

// UI wiring
let activeFormat = "compact";
let currentAvgTokensSaved = 4500;

const rawInput = document.getElementById("raw-input");
const paredOutput = document.getElementById("pared-output");
const intentInput = document.getElementById("intent-input");

function refreshPlayground() {
  const raw = rawInput.value;
  const pared = pareInBrowser(raw, activeFormat, intentInput.value);
  paredOutput.textContent = pared;

  const tokOrig = estimateTokens(raw);
  const tokPared = estimateTokens(pared);
  const saved = Math.max(0, tokOrig - tokPared);
  const pct = tokOrig > 0 ? ((saved / tokOrig) * 100).toFixed(1) : "0.0";
  const usd1k = ((saved / 1_000_000) * 3.0 * 1000).toFixed(2);

  currentAvgTokensSaved = Math.max(500, saved);
  document.getElementById("stat-orig").textContent = tokOrig.toLocaleString();
  document.getElementById("stat-pared").textContent = tokPared.toLocaleString();
  document.getElementById("stat-pct").textContent = `${pct}%`;
  document.getElementById("stat-usd").textContent = `$${usd1k}`;
  document.getElementById("raw-bytes").textContent = `${new Blob([raw]).size.toLocaleString()} bytes`;
  document.getElementById("pared-bytes").textContent = `${new Blob([pared]).size.toLocaleString()} bytes`;
  refreshCalculator();
}

function refreshCalculator() {
  const dailyCalls = Number(document.getElementById("calls-slider").value);
  const modelRate = Number(document.getElementById("model-select").value);
  document.getElementById("calls-label").textContent = `${dailyCalls.toLocaleString()} / day`;

  const monthlyCalls = dailyCalls * 30;
  const billableCalls = Math.max(0, monthlyCalls - 2500);
  const pareCost = billableCalls * 0.0002;
  const llmSaved = ((monthlyCalls * currentAvgTokensSaved) / 1_000_000) * modelRate;
  const net = Math.max(0, llmSaved - pareCost);
  const roi = pareCost > 0 ? Math.round(llmSaved / pareCost) : 999;

  document.getElementById("calc-net").textContent = `$${Math.round(net).toLocaleString()} / mo`;
  document.getElementById("calc-detail").textContent =
    `Saves ~$${Math.round(llmSaved).toLocaleString()} in LLM input tokens vs. $${pareCost.toFixed(0)} PareMCP cost (${roi}x ROI)`;
}

// Presets
document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    rawInput.value = makePreset(btn.dataset.preset);
    refreshPlayground();
  });
});

// Formats
document.querySelectorAll("[data-format]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-format]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFormat = btn.dataset.format;
    refreshPlayground();
  });
});

rawInput.addEventListener("input", refreshPlayground);
intentInput.addEventListener("input", refreshPlayground);
document.getElementById("calls-slider").addEventListener("input", refreshCalculator);
document.getElementById("model-select").addEventListener("change", refreshCalculator);

// Benchmark table population
const tbody = document.getElementById("benchmark-body");
for (const row of BENCHMARKS) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><strong>${row.server}</strong></td>
    <td><code>${row.tool}</code></td>
    <td class="num">${row.orig.toLocaleString()}</td>
    <td class="num">${row.pared.toLocaleString()}</td>
    <td class="num"><span class="saved-badge">-${row.saved.toFixed(1)}%</span></td>
    <td><span class="bar-track"><span class="bar-fill" style="width:${row.saved}%"></span></span></td>
    <td class="num">${row.ms.toFixed(2)}ms</td>
  `;
  tbody.appendChild(tr);
}

// Quickstart tabs
const qsCode = document.getElementById("quickstart-code");
function setQuickstart(key) {
  qsCode.textContent = QUICKSTART_SNIPPETS[key];
}
document.querySelectorAll("[data-code]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-code]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    setQuickstart(btn.dataset.code);
  });
});

// Copy buttons
function wireCopy(btnId, getText) {
  const btn = document.getElementById(btnId);
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(getText());
      const prev = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = prev; }, 1400);
    } catch {
      btn.textContent = "Copy failed";
    }
  });
}
wireCopy("copy-hero-btn", () => document.getElementById("hero-cmd").textContent);
wireCopy("copy-code-btn", () => qsCode.textContent);

// Initial render
rawInput.value = makePreset("github");
setQuickstart("mcp");
refreshPlayground();

// Live Self-Serve API Key Signup, Balance Check & Stripe Checkout Wiring
const PARE_API_BASE = "https://api.paremcp.dev";

function showFeedback(el, msg, kind) {
  el.textContent = msg;
  el.className = `billing-feedback show ${kind}`;
}

const signupBtn = document.getElementById("signup-btn");
const signupEmail = document.getElementById("signup-email");
const signupFeedback = document.getElementById("signup-feedback");
const billingKey = document.getElementById("billing-key");
const balanceBtn = document.getElementById("balance-btn");
const billingFeedback = document.getElementById("billing-feedback");

if (signupBtn) {
  signupBtn.addEventListener("click", async () => {
    const email = (signupEmail.value || "").trim();
    if (!email) {
      showFeedback(signupFeedback, "Enter your email address first.", "err");
      return;
    }
    signupBtn.disabled = true;
    showFeedback(signupFeedback, "Issuing API key...", "");
    try {
      const res = await fetch(`${PARE_API_BASE}/v1/accounts/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback(signupFeedback, data.message || "Could not issue key.", "err");
      } else {
        billingKey.value = data.api_key;
        showFeedback(
          signupFeedback,
          `API Key (save now!): ${data.api_key}\nRun: npx -y pare-mcp-proxy login ${data.api_key}`,
          "ok"
        );
      }
    } catch {
      showFeedback(signupFeedback, "Network error reaching api.paremcp.dev.", "err");
    } finally {
      signupBtn.disabled = false;
    }
  });
}

if (balanceBtn) {
  balanceBtn.addEventListener("click", async () => {
    const key = (billingKey.value || "").trim();
    if (!key) {
      showFeedback(billingFeedback, "Paste your pare_live_... API key first.", "err");
      return;
    }
    showFeedback(billingFeedback, "Checking balance...", "");
    try {
      const res = await fetch(`${PARE_API_BASE}/v1/accounts/me`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback(billingFeedback, data.message || "Invalid API key.", "err");
      } else {
        showFeedback(
          billingFeedback,
          `Free tier: ${data.free_calls_remaining.toLocaleString()} / ${data.free_monthly_calls.toLocaleString()} left this month | Prepaid: $${Number(data.credit_balance_usd).toFixed(4)} (${data.paid_calls_remaining.toLocaleString()} calls)`,
          "ok"
        );
      }
    } catch {
      showFeedback(billingFeedback, "Network error checking balance.", "err");
    }
  });
}

document.querySelectorAll(".pack-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const key = (billingKey.value || "").trim();
    if (!key) {
      showFeedback(billingFeedback, "Paste your pare_live_... API key first so credits bind to your account.", "err");
      return;
    }
    const pack = btn.dataset.pack;
    showFeedback(billingFeedback, `Creating Stripe Checkout session for $${pack}...`, "");
    try {
      const res = await fetch(`${PARE_API_BASE}/v1/billing/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pack }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkout_url) {
        showFeedback(billingFeedback, data.message || "Stripe checkout not ready yet.", "err");
      } else {
        window.location.href = data.checkout_url;
      }
    } catch {
      showFeedback(billingFeedback, "Network error creating Stripe Checkout session.", "err");
    }
  });
});

if (new URLSearchParams(window.location.search).get("topup") === "success" && billingFeedback) {
  showFeedback(billingFeedback, "Payment received! Credits appear in your balance within seconds.", "ok");
}
