import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAPI, renderClient, renderMarkdown, renderOpenAPI } from "../../core/packages/ui/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const srcDir = path.join(root, "src");
const distDir = path.join(root, "dist");

fs.mkdirSync(distDir, { recursive: true });

const apiSrc = fs.readFileSync(path.join(srcDir, "api.oniya.md"), "utf8");
fs.writeFileSync(path.join(distDir, "api.js"), renderAPI(apiSrc));
fs.writeFileSync(path.join(distDir, "client.js"), renderClient(apiSrc));
fs.writeFileSync(path.join(distDir, "openapi.json"), renderOpenAPI(apiSrc));

const indexSrc = fs.readFileSync(path.join(srcDir, "index.oniya.md"), "utf8");
const rendered = renderMarkdown(indexSrc);

// Make compiled grids responsive (1 col on mobile, 2/3 cols on md+)
const responsiveHtml = rendered.html
  .replaceAll('class="on-grid-3 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-3 on-gap-4"')
  .replaceAll('class="on-grid-2 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-2 on-gap-4"');

const interactiveBoards = `
<section class="on-card on-stack on-gap-4" style="margin-top:1.5rem">
  <div class="on-between on-wrap on-gap-2">
    <h2 class="on-card-title" style="margin:0">Roadmap &amp; Votes</h2>
    <div class="on-row on-gap-2 on-wrap">
      <button id="filter-all" class="on-btn" data-size="sm" data-variant="primary" type="button">All</button>
      <button id="filter-planned" class="on-btn" data-size="sm" data-variant="ghost" type="button">Planned</button>
      <button id="filter-shipped" class="on-btn" data-size="sm" data-variant="ghost" type="button">Shipped</button>
      <button id="seed-btn" class="on-btn" data-size="sm" type="button">Seed Demo Data</button>
    </div>
  </div>
  <div id="items-list" class="on-stack on-gap-2"><p class="on-muted on-text-sm">Loading roadmap...</p></div>
</section>

<details class="on-collapse" style="margin-top:1.5rem" open>
  <summary>Recent Changelog</summary>
  <div class="on-collapse-body">
    <div id="changelog-list" class="on-stack on-gap-2"><p class="on-muted on-text-sm">Loading changelog...</p></div>
  </div>
</details>
`;

const appScript = `
<script type="module">
  import localApi from "./api.js";
  import { createClient } from "./client.js";

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { type: "module" }).catch(() => {});
  }

  // Always route /api/* through localApi in-page so it works immediately and reliably
  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.startsWith("/api/") || url.startsWith(location.origin + "/api/")) {
      return localApi.fetch(new Request(new URL(url, location.origin), init));
    }
    return origFetch(input, init);
  };

  const api = createClient();
  let currentFilter = "";
  const listEl = document.getElementById("items-list");
  const changelogEl = document.getElementById("changelog-list");

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function setActiveFilterBtn(id) {
    for (const btnId of ["filter-all", "filter-planned", "filter-shipped"]) {
      const btn = document.getElementById(btnId);
      if (btn) btn.dataset.variant = btnId === id ? "primary" : "ghost";
    }
  }

  async function renderItems() {
    const q = currentFilter ? "?status=" + encodeURIComponent(currentFilter) : "";
    const items = await api.request("GET", "/api/items" + q).catch(() => []);
    if (!items.length) {
      listEl.innerHTML = '<p class="on-muted on-text-sm">No items yet. Submit one above or click "Seed Demo Data".</p>';
      return;
    }
    listEl.innerHTML = items.map((it) => \`
      <div class="on-card on-between on-wrap on-gap-2" style="padding:0.75rem 1rem">
        <div class="on-row on-gap-2 on-wrap">
          <strong>\${escapeHtml(it.title)}</strong>
          <span class="on-badge">\${escapeHtml(it.category || "Feature")}</span>
          <span class="on-badge" data-variant="\${it.status === "shipped" ? "success" : "accent"}">\${escapeHtml(it.status || "planned")}</span>
        </div>
        <div class="on-row on-gap-2">
          <button class="on-btn" data-size="sm" data-upvote="\${it.id}" data-votes="\${it.votes || 0}" type="button">▲ \${it.votes || 0}</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="\${it.id}" data-status="\${it.status || "planned"}" type="button">\${it.status === "shipped" ? "Reopen" : "Mark Shipped"}</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-delete="\${it.id}" type="button" aria-label="Delete">✕</button>
        </div>
      </div>
    \`).join("");
  }

  async function renderChangelog() {
    const logs = await api.getChangelog().catch(() => []);
    changelogEl.innerHTML = logs.map((c) => \`
      <div class="on-between on-wrap on-gap-2" style="padding:0.5rem 0;border-bottom:1px solid var(--on-border)">
        <div class="on-row on-gap-2 on-wrap"><span class="on-badge" data-variant="success">\${escapeHtml(c.version)}</span> <strong>\${escapeHtml(c.title)}</strong></div>
        <span class="on-text-xs on-muted">\${escapeHtml(c.date)}</span>
      </div>
    \`).join("");
  }

  document.querySelector('form[action="/api/items"]')?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    const category = String(fd.get("category") || "Feature").trim();
    if (!title) return;
    await api.createItems({ title, category, status: "planned", votes: 1 });
    e.target.reset();
    await renderItems();
  });

  listEl?.addEventListener("click", async (e) => {
    const up = e.target.closest("[data-upvote]");
    if (up) {
      await api.updateItemsById(up.dataset.upvote, { votes: Number(up.dataset.votes || 0) + 1 });
      return renderItems();
    }
    const tog = e.target.closest("[data-toggle]");
    if (tog) {
      const next = tog.dataset.status === "shipped" ? "planned" : "shipped";
      await api.updateItemsById(tog.dataset.toggle, { status: next });
      return renderItems();
    }
    const del = e.target.closest("[data-delete]");
    if (del) {
      await api.deleteItemsById(del.dataset.delete);
      return renderItems();
    }
  });

  document.getElementById("filter-all")?.addEventListener("click", () => { currentFilter = ""; setActiveFilterBtn("filter-all"); renderItems(); });
  document.getElementById("filter-planned")?.addEventListener("click", () => { currentFilter = "planned"; setActiveFilterBtn("filter-planned"); renderItems(); });
  document.getElementById("filter-shipped")?.addEventListener("click", () => { currentFilter = "shipped"; setActiveFilterBtn("filter-shipped"); renderItems(); });
  document.getElementById("seed-btn")?.addEventListener("click", async () => {
    await api.createItems({ title: "Offline-first Mobile PWA Sync", category: "Feature", status: "shipped", votes: 14 });
    await api.createItems({ title: "Typed client.js SDK from Markdown", category: "DX", status: "planned", votes: 9 });
    await renderItems();
  });

  renderItems();
  renderChangelog();
</script>
`;

const htmlDoc = `<!doctype html>
<html lang="en" data-on-theme="light" data-on-preset="minimal">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${rendered.title}</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-themes.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-icons-line.css" />
  <style>
    body { font-family: "DM Sans", var(--on-font, system-ui, sans-serif); }
    .app-header { position: sticky; top: 0; z-index: 40; border-bottom: 1px solid var(--on-border); background: color-mix(in oklch, var(--on-bg) 88%, transparent); backdrop-filter: blur(12px); }
    .app-inner { max-width: 72rem; margin: 0 auto; padding: 0.75rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
    .app-main { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
  </style>
  <script>try{var t=localStorage.getItem("on-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-on-theme",t);}catch(e){}</script>
</head>
<body>
  <header class="app-header">
    <div class="app-inner">
      <div class="on-row on-gap-2">
        <i class="on-icon on-icon-sparkles" style="--on-icon-size:1.15rem" aria-hidden="true"></i>
        <strong>ShipLog</strong>
        <span class="on-badge" data-variant="accent">Oniya v0.5.3</span>
      </div>
      <div class="on-row on-gap-2 on-wrap">
        <a class="on-btn" data-variant="ghost" data-size="sm" href="./openapi.json" target="_blank">OpenAPI 3.1</a>
        <button class="on-btn" data-size="sm" data-on-theme-toggle type="button">Theme</button>
      </div>
    </div>
  </header>
  <main class="app-main">
    <div class="on-stack on-gap-4">
      ${responsiveHtml}
    </div>
    ${interactiveBoards}
  </main>
  <script src="https://oniya-labs.github.io/core/assets/oniya.js" defer></script>
  ${appScript}
</body>
</html>
`;

const swJS = `import localApi from "./api.js";

const CACHE = "shiplog-pwa-v3";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./api.js", "./client.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(localApi.fetch(event.request));
    return;
  }
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
`;

const manifest = {
  name: "ShipLog",
  short_name: "ShipLog",
  start_url: "./index.html",
  display: "standalone",
  theme_color: "#0f172a",
  background_color: "#ffffff",
};

fs.writeFileSync(path.join(distDir, "index.html"), htmlDoc);
fs.writeFileSync(path.join(distDir, "sw.js"), swJS);
fs.writeFileSync(path.join(distDir, "manifest.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");

console.log("Built ShipLog into dist/: index.html, api.js, client.js, openapi.json, sw.js, manifest.webmanifest");
