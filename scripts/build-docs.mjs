#!/usr/bin/env node
/**
 * Zero-dependency PareMCP documentation builder.
 *
 * Reads modular Markdown pages from docs/pages/*.md and docs/openapi.json,
 * and emits:
 *   - site/docs/index.html        (Editorial documentation hub)
 *   - site/docs/<slug>.html       (Individual rendered doc pages)
 *   - site/docs/<slug>.md         (Clean raw Markdown twin for AI agents)
 *   - site/docs/search-index.json (Client-side Cmd+K search index)
 *   - site/llms.txt               (llmstxt.org compact index for AI agents)
 *   - site/llms-full.txt          (Single-shot concatenated Markdown docs)
 *   - site/openapi.json           (OpenAPI 3.1 API specification)
 *   - site/robots.txt             (Crawler & agent discovery rules)
 *   - site/sitemap.xml            (XML sitemap)
 *
 * Usage:
 *   node scripts/build-docs.mjs          # Build/overwrite generated files
 *   node scripts/build-docs.mjs --check  # Verify generated files are up to date (CI)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PAGES_DIR = path.join(ROOT, "docs", "pages");
const OPENAPI_SRC = path.join(ROOT, "docs", "openapi.json");
const SITE_DIR = path.join(ROOT, "site");
const DOCS_OUT_DIR = path.join(SITE_DIR, "docs");
const SITE_ORIGIN = "https://paremcp.dev";

const CHECK_MODE = process.argv.includes("--check");

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseFrontmatter(raw, filename) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error(`Missing YAML frontmatter in ${filename}`);
  }
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon === -1) continue;
    const key = trimmed.slice(0, colon).trim();
    const val = trimmed.slice(colon + 1).trim();
    meta[key] = val;
  }
  for (const req of ["title", "description", "section", "slug", "order"]) {
    if (!meta[req]) {
      throw new Error(`Missing required frontmatter field '${req}' in ${filename}`);
    }
  }
  return {
    title: meta.title,
    description: meta.description,
    section: meta.section,
    slug: meta.slug,
    order: Number.parseInt(meta.order, 10),
    body: match[2].trim(),
  };
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i += 1;
    } else if (trimmed[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseInline(text) {
  const codePlaceholders = [];
  const withPlaceholders = text.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  let html = escapeHtml(withPlaceholders);

  // Links: [label](href)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const external = /^https?:\/\//.test(href) && !href.startsWith(SITE_ORIGIN);
    const attrs = external ? ' target="_blank" rel="noopener"' : "";
    return `<a href="${href}"${attrs}>${label}</a>`;
  });

  // Bold & italic
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");

  // Restore code spans
  html = html.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codePlaceholders[Number(idx)]);
  return html;
}

function renderMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  const headings = [];
  const seenIds = new Map();

  function uniqueId(rawText) {
    const base = slugify(rawText) || "section";
    const count = seenIds.get(base) || 0;
    seenIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  }

  function renderCodeBlock(lang, codeLines) {
    const label = lang ? lang : "text";
    return [
      `<div class="doc-code-wrap">`,
      `  <div class="doc-code-head">`,
      `    <span class="doc-code-lang">${escapeHtml(label)}</span>`,
      `    <button class="btn-copy" type="button" data-copy-code>Copy</button>`,
      `  </div>`,
      `  <pre><code class="lang-${escapeHtml(label)}">${escapeHtml(codeLines.join("\n"))}</code></pre>`,
      `</div>`,
    ].join("\n");
  }

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = line.match(/^```([A-Za-z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1];
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(renderCodeBlock(lang, codeLines));
      continue;
    }

    // Horizontal rule
    if (/^---+\s*$/.test(line.trim())) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    // Headings (H2..H4)
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2].trim();
      const plainText = rawText.replace(/`([^`]+)`/g, "$1");
      const id = uniqueId(rawText);
      if (level === 2 || level === 3) {
        headings.push({ level, id, text: plainText });
      }
      const anchor =
        level <= 3
          ? `<a class="heading-anchor" href="#${id}" aria-label="Link to ${escapeHtml(plainText)}">#</a>`
          : "";
      out.push(`<h${level} id="${id}">${parseInline(rawText)}${anchor}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote / GitHub Callout
    if (line.trimStart().startsWith(">")) {
      const bqLines = [];
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        bqLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const calloutMatch = bqLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING)\]\s*$/i);
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase();
        const bodyHtml = bqLines
          .slice(1)
          .join("\n")
          .split(/\n{2,}/)
          .map((p) => `<p>${parseInline(p.trim())}</p>`)
          .join("");
        out.push(
          `<aside class="doc-callout doc-callout-${kind}"><div class="doc-callout-title">${escapeHtml(kind)}</div>${bodyHtml}</aside>`
        );
      } else {
        out.push(`<blockquote><p>${parseInline(bqLines.join(" "))}</p></blockquote>`);
      }
      continue;
    }

    // Markdown table
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s:|\-]+\|\s*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      const alignments = splitTableRow(lines[i + 1]).map((sep) => {
        const s = sep.trim();
        if (s.startsWith(":") && s.endsWith(":")) return "center";
        if (s.endsWith(":")) return "right";
        return "left";
      });
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = headers
        .map(
          (h, idx) =>
            `<th style="text-align:${alignments[idx] || "left"}">${parseInline(h)}</th>`
        )
        .join("");
      const tbody = rows
        .map(
          (r) =>
            `<tr>${r
              .map(
                (cell, idx) =>
                  `<td style="text-align:${alignments[idx] || "left"}">${parseInline(cell)}</td>`
              )
              .join("")}</tr>`
        )
        .join("");
      out.push(
        `<div class="doc-table-wrap"><table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`
      );
      continue;
    }

    // Lists (unordered or ordered, supporting nested sub-items and indented fenced code blocks)
    const ulMatch = line.match(/^-\s+(.+)$/);
    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (ulMatch || olMatch) {
      const isOrdered = Boolean(olMatch);
      const tag = isOrdered ? "ol" : "ul";
      const items = [];
      const itemRegex = isOrdered ? /^\d+\.\s+(.+)$/ : /^-\s+(.+)$/;

      while (i < lines.length) {
        const curMatch = lines[i].match(itemRegex);
        if (!curMatch) break;
        const itemParts = [parseInline(curMatch[1].trim())];
        i += 1;

        const nestedBullets = [];
        while (i < lines.length) {
          if (!lines[i].trim()) {
            i += 1;
            break;
          }
          // Indented fenced code block inside list item
          const indentedFence = lines[i].match(/^\s{2,}```([A-Za-z0-9_+-]*)\s*$/);
          if (indentedFence) {
            const lang = indentedFence[1];
            const indentLen = lines[i].indexOf("```");
            const codeLines = [];
            i += 1;
            while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
              codeLines.push(lines[i].slice(Math.min(indentLen, lines[i].search(/\S|$/))));
              i += 1;
            }
            i += 1;
            itemParts.push(renderCodeBlock(lang, codeLines));
            continue;
          }
          // Nested bullet
          const subBullet = lines[i].match(/^\s{2,}-\s+(.+)$/);
          if (subBullet) {
            nestedBullets.push(`<li>${parseInline(subBullet[1].trim())}</li>`);
            i += 1;
            continue;
          }
          // Continuation line indented inside item
          if (/^\s{2,}\S/.test(lines[i])) {
            itemParts[0] += ` ${parseInline(lines[i].trim())}`;
            i += 1;
            continue;
          }
          break;
        }

        if (nestedBullets.length > 0) {
          itemParts.push(`<ul>${nestedBullets.join("")}</ul>`);
        }
        items.push(`<li>${itemParts.join("")}</li>`);
      }

      out.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{2,4}\s/.test(lines[i]) &&
      !/^---+\s*$/.test(lines[i].trim()) &&
      !lines[i].trimStart().startsWith(">") &&
      !/^(-\s+|\d+\.\s+)/.test(lines[i]) &&
      !(lines[i].trim().startsWith("|") && i + 1 < lines.length && /^\s*\|[\s:|\-]+\|\s*$/.test(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${parseInline(paraLines.join(" "))}</p>`);
  }

  return { html: out.join("\n"), headings };
}

function stripMarkdownForSearch(md) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_|~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

function convertInternalLinksToMd(md) {
  return md.replace(/\]\(\/docs\/([a-z0-9-]+)\.html\)/g, `](${SITE_ORIGIN}/docs/$1.md)`);
}

function groupPagesBySection(pages) {
  const groups = [];
  const byName = new Map();
  for (const page of pages) {
    if (!byName.has(page.section)) {
      const g = { name: page.section, pages: [] };
      byName.set(page.section, g);
      groups.push(g);
    }
    byName.get(page.section).pages.push(page);
  }
  return groups;
}

function renderSidebar(groups, activeSlug) {
  const sectionsHtml = groups
    .map(
      (g) => `
      <div class="sidebar-group">
        <div class="sidebar-group-title">${escapeHtml(g.name)}</div>
        <ul class="sidebar-list">
          ${g.pages
            .map(
              (p) =>
                `<li><a class="sidebar-link${p.slug === activeSlug ? " active" : ""}" href="/docs/${p.slug}.html">${escapeHtml(p.title)}</a></li>`
            )
            .join("\n          ")}
        </ul>
      </div>`
    )
    .join("\n");

  return `
    <aside class="docs-sidebar" id="docs-sidebar" aria-label="Documentation sections">
      <div class="sidebar-group">
        <ul class="sidebar-list">
          <li><a class="sidebar-link${activeSlug === "index" ? " active" : ""}" href="/docs/index.html">Documentation Home</a></li>
        </ul>
      </div>
      ${sectionsHtml}
      <div class="sidebar-agent-box">
        <div class="sidebar-agent-title">For AI Agents</div>
        <div class="sidebar-agent-links">
          <a href="/llms.txt"><span>/llms.txt</span><span class="badge">INDEX</span></a>
          <a href="/llms-full.txt"><span>/llms-full.txt</span><span class="badge">FULL</span></a>
          <a href="/openapi.json"><span>/openapi.json</span><span class="badge">SPEC</span></a>
        </div>
      </div>
    </aside>`;
}

function renderShell({ title, description, canonicalPath, mdAlternatePath, bodyHtml, sidebarHtml, tocHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — PareMCP Docs</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${SITE_ORIGIN}${canonicalPath}" />
  <link rel="alternate" type="text/plain" title="LLMs.txt" href="/llms.txt" />
  ${mdAlternatePath ? `<link rel="alternate" type="text/markdown" title="Raw Markdown" href="${mdAlternatePath}" />` : ""}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
  <link rel="stylesheet" href="/docs.css" />
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <div class="header-actions">
        <button class="mobile-menu-btn" id="mobile-menu-btn" type="button" aria-expanded="false" aria-controls="docs-sidebar">Menu</button>
        <a class="brand" href="/">
          <span class="brand-mark">P/</span>
          <span>PareMCP</span>
        </a>
      </div>
      <nav class="nav-links" aria-label="Primary navigation">
        <a href="/#playground">Playground</a>
        <a href="/#benchmarks">Benchmarks</a>
        <a class="active" href="/docs/index.html">Docs</a>
        <a href="/#pricing">Pricing</a>
        <button class="search-trigger" type="button" data-open-search aria-label="Search documentation">
          <span class="search-label">Search docs</span>
          <span class="search-kbd">⌘K</span>
        </button>
        <a class="nav-cta" href="https://github.com/paremcp/pare-mcp" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </div>
  </header>

  <div class="docs-shell">
    ${sidebarHtml}
    <main class="docs-main">
      ${bodyHtml}
    </main>
    ${tocHtml}
  </div>

  <footer class="site-footer">
    <div class="container footer-inner">
      <span>&copy; 2026 PareMCP &middot; Docs generated cleanly in HTML &amp; Markdown for humans and autonomous agents.</span>
      <div class="footer-links">
        <a href="/llms.txt">llms.txt</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/privacy.html">Zero-Retention</a>
        <a href="/terms.html">Terms</a>
        <a href="https://github.com/paremcp/pare-mcp/tree/main/docs/pages" target="_blank" rel="noopener">Edit Docs on GitHub</a>
      </div>
    </div>
  </footer>

  <div class="search-backdrop" id="search-backdrop" aria-hidden="true" role="dialog" aria-modal="true" aria-label="Search documentation">
    <div class="search-modal">
      <div class="search-input-row">
        <span class="search-kbd">/</span>
        <input class="search-input" id="search-input" type="search" placeholder="Search CLI flags, HTTP headers, x402, LangGraph..." autocomplete="off" />
        <span class="search-kbd">ESC</span>
      </div>
      <div class="search-results" id="search-results"></div>
      <div class="search-foot">
        <span>↑↓ Navigate &middot; ↵ Open</span>
        <span>Agent index: /llms.txt</span>
      </div>
    </div>
  </div>

  <script src="/docs.js"></script>
</body>
</html>
`;
}

function renderDocPage(page, pages, groups, idx) {
  const prev = idx > 0 ? pages[idx - 1] : null;
  const next = idx < pages.length - 1 ? pages[idx + 1] : null;

  const paginationHtml = `
    <nav class="docs-pagination" aria-label="Page navigation">
      ${
        prev
          ? `<a class="page-nav-card prev" href="/docs/${prev.slug}.html"><span class="page-nav-dir">&larr; Previous</span><span class="page-nav-title">${escapeHtml(prev.title)}</span></a>`
          : `<div></div>`
      }
      ${
        next
          ? `<a class="page-nav-card next" href="/docs/${next.slug}.html"><span class="page-nav-dir">Next &rarr;</span><span class="page-nav-title">${escapeHtml(next.title)}</span></a>`
          : `<div></div>`
      }
    </nav>`;

  const bodyHtml = `
    <div class="docs-breadcrumb-bar">
      <div class="docs-breadcrumb">
        <a href="/docs/index.html">Docs</a>
        <span>/</span>
        <span>${escapeHtml(page.section)}</span>
        <span>/</span>
        <span class="current">${escapeHtml(page.title)}</span>
      </div>
      <div class="agent-page-actions">
        <button class="doc-action-btn" id="copy-markdown-btn" type="button" data-md-url="/docs/${page.slug}.md">Copy Markdown</button>
        <a class="doc-action-btn" href="/docs/${page.slug}.md">Raw .md</a>
      </div>
    </div>
    <article class="docs-article">
      <header class="docs-article-header">
        <h1>${escapeHtml(page.title)}</h1>
        <p class="docs-article-lead">${escapeHtml(page.description)}</p>
      </header>
      <div class="docs-content">
        ${page.rendered.html}
      </div>
    </article>
    ${paginationHtml}`;

  const tocHtml =
    page.rendered.headings.length > 0
      ? `<aside class="docs-toc" aria-label="On this page">
          <div class="toc-title">On This Page</div>
          <ul class="toc-list">
            ${page.rendered.headings
              .map(
                (h) =>
                  `<li class="toc-item level-${h.level}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`
              )
              .join("\n            ")}
          </ul>
        </aside>`
      : `<aside class="docs-toc"></aside>`;

  return renderShell({
    title: page.title,
    description: page.description,
    canonicalPath: `/docs/${page.slug}.html`,
    mdAlternatePath: `/docs/${page.slug}.md`,
    bodyHtml,
    sidebarHtml: renderSidebar(groups, page.slug),
    tocHtml,
  });
}

function renderDocsIndex(pages, groups) {
  const cardsHtml = pages
    .map(
      (p) => `
      <a class="doc-index-card" href="/docs/${p.slug}.html">
        <div>
          <div class="doc-index-section">${escapeHtml(p.section)}</div>
          <h2>${escapeHtml(p.title)}</h2>
          <p>${escapeHtml(p.description)}</p>
        </div>
        <div class="doc-index-foot">
          <span>/docs/${p.slug}.md</span>
          <span class="open">Read &rarr;</span>
        </div>
      </a>`
    )
    .join("\n");

  const bodyHtml = `
    <section class="docs-hub-hero">
      <p class="hero-eyebrow">Documentation &middot; Humans &amp; Autonomous Agents</p>
      <h1>PareMCP Technical Documentation</h1>
      <p>
        Drop-in MCP stdio proxies, zero-dependency TypeScript &amp; Python SDKs, stateless HTTP wire specification,
        and autonomous HTTP 402 (x402 v2) billing — every page is also served as raw Markdown for token-efficient agent ingestion.
      </p>
      <div class="hub-agent-strip">
        <strong>AGENT SHORTCUTS:</strong>
        <a href="/llms.txt">/llms.txt</a>
        <a href="/llms-full.txt">/llms-full.txt</a>
        <a href="/openapi.json">/openapi.json</a>
      </div>
    </section>
    <section class="docs-card-grid" aria-label="Documentation topics">
      ${cardsHtml}
    </section>`;

  return renderShell({
    title: "Documentation",
    description:
      "Technical documentation for PareMCP: CLI & stdio proxy, TypeScript & Python SDKs, HTTP API reference, HTTP 402 (x402 v2) autonomous billing, compression architecture, and zero-retention security.",
    canonicalPath: "/docs/index.html",
    mdAlternatePath: "/llms.txt",
    bodyHtml,
    sidebarHtml: renderSidebar(groups, "index"),
    tocHtml: `<aside class="docs-toc"></aside>`,
  });
}

function buildRawMarkdown(page) {
  const rewrittenBody = convertInternalLinksToMd(page.body);
  return [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `Canonical HTML: ${SITE_ORIGIN}/docs/${page.slug}.html`,
    `Full Docs Index: ${SITE_ORIGIN}/llms.txt`,
    "",
    rewrittenBody,
    "",
  ].join("\n");
}

function buildLlmsTxt(pages, groups) {
  const lines = [
    "# PareMCP",
    "",
    "> Cut MCP & AI agent tool-output token bloat by 70–90% in <25ms. Drop-in open-source stdio proxy (`pare-mcp-proxy` on npm & PyPI), zero-retention serverless compression API (`https://api.paremcp.dev/v1/pare`), and zero-account HTTP 402 (x402 v2) autonomous billing.",
    "",
    "## Quickstart Command",
    "",
    "```bash",
    "npx -y pare-mcp-proxy wrap -- npx -y @modelcontextprotocol/server-github",
    "```",
    "",
    "## Machine-Readable Endpoints",
    "",
    `- [Complete Docs (Single File)](${SITE_ORIGIN}/llms-full.txt): All documentation pages concatenated as clean Markdown`,
    `- [OpenAPI 3.1 Specification](${SITE_ORIGIN}/openapi.json): Complete schema for https://api.paremcp.dev`,
    `- [Zero-Retention Privacy Policy](${SITE_ORIGIN}/privacy.html): In-memory processing & anonymized schema caching guarantees`,
    "",
  ];

  for (const g of groups) {
    lines.push(`## ${g.name}`, "");
    for (const p of g.pages) {
      lines.push(`- [${p.title}](${SITE_ORIGIN}/docs/${p.slug}.md): ${p.description}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function buildLlmsFullTxt(pages) {
  const header = [
    "# PareMCP — Complete Technical Documentation",
    "",
    `> Source index: ${SITE_ORIGIN}/llms.txt`,
    `> OpenAPI spec: ${SITE_ORIGIN}/openapi.json`,
    `> Production API: https://api.paremcp.dev`,
    "",
  ].join("\n");

  const sections = pages.map((p) => buildRawMarkdown(p)).join("\n---\n\n");
  return `${header}---\n\n${sections}`;
}

function buildRobotsTxt() {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    `# AI Agents: see ${SITE_ORIGIN}/llms.txt and ${SITE_ORIGIN}/llms-full.txt`,
    "",
  ].join("\n");
}

function buildSitemapXml(pages) {
  const urls = [
    `${SITE_ORIGIN}/`,
    `${SITE_ORIGIN}/docs/index.html`,
    ...pages.map((p) => `${SITE_ORIGIN}/docs/${p.slug}.html`),
    `${SITE_ORIGIN}/privacy.html`,
    `${SITE_ORIGIN}/terms.html`,
  ];
  const entries = urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function main() {
  const files = fs
    .readdirSync(PAGES_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  const pages = files
    .map((f) => {
      const raw = fs.readFileSync(path.join(PAGES_DIR, f), "utf-8");
      const parsed = parseFrontmatter(raw, f);
      return {
        ...parsed,
        rendered: renderMarkdown(parsed.body),
      };
    })
    .sort((a, b) => a.order - b.order);

  const groups = groupPagesBySection(pages);
  const openapiRaw = fs.readFileSync(OPENAPI_SRC, "utf-8");
  // Validate OpenAPI JSON syntax on every build
  const openapiFormatted = JSON.stringify(JSON.parse(openapiRaw), null, 2) + "\n";

  const outputs = new Map();
  outputs.set(path.join(DOCS_OUT_DIR, "index.html"), renderDocsIndex(pages, groups));

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    outputs.set(path.join(DOCS_OUT_DIR, `${p.slug}.html`), renderDocPage(p, pages, groups, i));
    outputs.set(path.join(DOCS_OUT_DIR, `${p.slug}.md`), buildRawMarkdown(p));
  }

  const searchIndex = pages.map((p) => ({
    title: p.title,
    slug: p.slug,
    section: p.section,
    description: p.description,
    headings: p.rendered.headings,
    text: stripMarkdownForSearch(p.body),
  }));
  outputs.set(
    path.join(DOCS_OUT_DIR, "search-index.json"),
    JSON.stringify(searchIndex, null, 2) + "\n"
  );

  outputs.set(path.join(SITE_DIR, "llms.txt"), buildLlmsTxt(pages, groups));
  outputs.set(path.join(SITE_DIR, "llms-full.txt"), buildLlmsFullTxt(pages));
  outputs.set(path.join(SITE_DIR, "openapi.json"), openapiFormatted);
  outputs.set(path.join(SITE_DIR, "robots.txt"), buildRobotsTxt());
  outputs.set(path.join(SITE_DIR, "sitemap.xml"), buildSitemapXml(pages));

  // Detect stale generated files inside site/docs/
  const expectedDocsFiles = new Set(
    Array.from(outputs.keys())
      .filter((p) => path.dirname(p) === DOCS_OUT_DIR)
      .map((p) => path.basename(p))
  );

  if (CHECK_MODE) {
    const diffs = [];
    for (const [target, expected] of outputs.entries()) {
      if (!fs.existsSync(target)) {
        diffs.push(`MISSING: ${path.relative(ROOT, target)}`);
        continue;
      }
      const actual = fs.readFileSync(target, "utf-8");
      if (actual !== expected) {
        diffs.push(`OUT OF DATE: ${path.relative(ROOT, target)}`);
      }
    }
    if (fs.existsSync(DOCS_OUT_DIR)) {
      for (const existing of fs.readdirSync(DOCS_OUT_DIR)) {
        if (!expectedDocsFiles.has(existing)) {
          diffs.push(`STALE: ${path.relative(ROOT, path.join(DOCS_OUT_DIR, existing))}`);
        }
      }
    }
    if (diffs.length > 0) {
      process.stderr.write(
        `Docs build check failed (${diffs.length} issue(s)):\n` +
          diffs.map((d) => `  - ${d}`).join("\n") +
          "\nRun: node scripts/build-docs.mjs\n"
      );
      process.exit(1);
    }
    process.stdout.write(`Docs build check passed (${outputs.size} generated files in sync).\n`);
    return;
  }

  fs.mkdirSync(DOCS_OUT_DIR, { recursive: true });
  for (const existing of fs.readdirSync(DOCS_OUT_DIR)) {
    if (!expectedDocsFiles.has(existing)) {
      fs.unlinkSync(path.join(DOCS_OUT_DIR, existing));
    }
  }
  for (const [target, content] of outputs.entries()) {
    fs.writeFileSync(target, content, "utf-8");
  }
  process.stdout.write(
    `Built ${pages.length} doc pages -> ${outputs.size} files in site/ (HTML, .md, llms.txt, llms-full.txt, openapi.json).\n`
  );
}

main();
