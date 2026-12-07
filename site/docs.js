/**
 * PareMCP Documentation Interactive Helpers (zero external dependencies)
 * - Copy code block buttons
 * - Copy full page as raw Markdown (.md)
 * - Instant Cmd+K / '/' search palette backed by /docs/search-index.json
 * - Right-hand TOC scroll-spy
 * - Mobile sidebar toggle
 */

(function initPareDocs() {
  // 1. Copy buttons on code blocks
  document.querySelectorAll("[data-copy-code]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const wrap = btn.closest(".doc-code-wrap");
      const code = wrap ? wrap.querySelector("pre code") : null;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code.textContent || "");
        const prev = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = prev || "Copy";
        }, 1600);
      } catch {
        btn.textContent = "Failed";
      }
    });
  });

  // 2. Copy page as Markdown button
  const copyMdBtn = document.getElementById("copy-markdown-btn");
  if (copyMdBtn) {
    copyMdBtn.addEventListener("click", async () => {
      const mdUrl = copyMdBtn.getAttribute("data-md-url");
      if (!mdUrl) return;
      const origLabel = copyMdBtn.textContent;
      try {
        const res = await fetch(mdUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const mdText = await res.text();
        await navigator.clipboard.writeText(mdText);
        copyMdBtn.textContent = "Copied .md";
        copyMdBtn.classList.add("copied");
        setTimeout(() => {
          copyMdBtn.textContent = origLabel || "Copy Markdown";
          copyMdBtn.classList.remove("copied");
        }, 1800);
      } catch {
        copyMdBtn.textContent = "Open .md";
        window.location.href = mdUrl;
      }
    });
  }

  // 3. Mobile sidebar toggle
  const menuBtn = document.getElementById("mobile-menu-btn");
  const sidebar = document.getElementById("docs-sidebar");
  if (menuBtn && sidebar) {
    menuBtn.addEventListener("click", () => {
      const open = sidebar.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(open));
    });
  }

  // 4. Right-hand TOC scroll-spy (deterministic position tracking)
  const tocLinks = Array.from(document.querySelectorAll(".toc-item a"));
  if (tocLinks.length > 0) {
    const headingEls = tocLinks
      .map((a) => document.getElementById((a.getAttribute("href") || "").slice(1)))
      .filter(Boolean);

    const setActive = (id) => {
      tocLinks.forEach((a) => {
        a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
      });
    };

    const updateActiveHeading = () => {
      if (headingEls.length === 0) return;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (atBottom) {
        setActive(headingEls[headingEls.length - 1].id);
        return;
      }
      let current = headingEls[0];
      for (const el of headingEls) {
        if (el.getBoundingClientRect().top <= 116) {
          current = el;
        } else {
          break;
        }
      }
      setActive(current.id);
    };

    let ticking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          updateActiveHeading();
          ticking = false;
        });
      },
      { passive: true }
    );
    updateActiveHeading();
  }

  // 5. Instant Cmd+K / '/' Search Modal
  const backdrop = document.getElementById("search-backdrop");
  const input = document.getElementById("search-input");
  const resultsEl = document.getElementById("search-results");
  const triggers = document.querySelectorAll("[data-open-search]");

  if (!backdrop || !input || !resultsEl) return;

  let indexCache = null;
  let selectedIdx = 0;
  let currentMatches = [];

  async function loadSearchIndex() {
    if (indexCache) return indexCache;
    try {
      const res = await fetch("/docs/search-index.json");
      if (res.ok) {
        indexCache = await res.json();
        return indexCache;
      }
    } catch {
      // Ignore fetch errors in file:// mode
    }
    return [];
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderResults(query) {
    if (!indexCache) return;
    const q = query.trim().toLowerCase();
    const matches = [];

    for (const page of indexCache) {
      const hay = `${page.title} ${page.section} ${page.description} ${page.text || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        matches.push({
          title: page.title,
          section: page.section,
          description: page.description,
          href: `/docs/${page.slug}.html`,
        });
      }
      if (q && Array.isArray(page.headings)) {
        for (const h of page.headings) {
          if (h.text.toLowerCase().includes(q)) {
            matches.push({
              title: `${page.title} — ${h.text}`,
              section: page.section,
              description: `Jump to #${h.id}`,
              href: `/docs/${page.slug}.html#${h.id}`,
            });
          }
        }
      }
    }

    currentMatches = matches.slice(0, 12);
    selectedIdx = 0;

    if (currentMatches.length === 0) {
      resultsEl.innerHTML = `<div class="search-empty">No matching docs for &ldquo;${escapeHtml(query)}&rdquo;.</div>`;
      return;
    }

    resultsEl.innerHTML = currentMatches
      .map(
        (m, idx) =>
          `<a class="search-item${idx === 0 ? " selected" : ""}" href="${escapeHtml(m.href)}" data-idx="${idx}">
            <div class="search-item-head">
              <span class="search-item-title">${escapeHtml(m.title)}</span>
              <span class="search-item-section">${escapeHtml(m.section)}</span>
            </div>
            <span class="search-item-desc">${escapeHtml(m.description)}</span>
          </a>`
      )
      .join("");
  }

  function updateSelection(nextIdx) {
    if (currentMatches.length === 0) return;
    selectedIdx = (nextIdx + currentMatches.length) % currentMatches.length;
    resultsEl.querySelectorAll(".search-item").forEach((el, idx) => {
      el.classList.toggle("selected", idx === selectedIdx);
      if (idx === selectedIdx) el.scrollIntoView({ block: "nearest" });
    });
  }

  async function openSearch() {
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    await loadSearchIndex();
    renderResults(input.value);
    input.focus();
    input.select();
  }

  function closeSearch() {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  }

  triggers.forEach((btn) => btn.addEventListener("click", openSearch));
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeSearch();
  });

  input.addEventListener("input", () => renderResults(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      updateSelection(selectedIdx + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      updateSelection(selectedIdx - 1);
    } else if (e.key === "Enter" && currentMatches[selectedIdx]) {
      e.preventDefault();
      window.location.href = currentMatches[selectedIdx].href;
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearch();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (backdrop.classList.contains("open")) closeSearch();
      else openSearch();
      return;
    }
    if (
      e.key === "/" &&
      !backdrop.classList.contains("open") &&
      document.activeElement &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
    ) {
      e.preventDefault();
      openSearch();
    } else if (e.key === "Escape" && backdrop.classList.contains("open")) {
      closeSearch();
    }
  });
})();
