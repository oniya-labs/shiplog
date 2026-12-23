import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

let ui;
try {
  ui = await import("@oniya-labs/ui");
} catch {
  try {
    ui = await import("../../core/packages/ui/index.mjs");
  } catch {
    console.error('Could not resolve "@oniya-labs/ui". Run "npm install" first.');
    process.exit(1);
  }
}
const { renderAPI, renderClient, renderMarkdown, renderOpenAPI } = ui;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const srcDir = path.join(root, "src");
const pagesDir = path.join(srcDir, "pages");
const distDir = path.join(root, "dist");

fs.mkdirSync(distDir, { recursive: true });

// 1. Compile Markdown API -> api.js, client.js, openapi.json
const apiSrc = fs.readFileSync(path.join(srcDir, "api.oniya.md"), "utf8");
fs.writeFileSync(path.join(distDir, "api.js"), renderAPI(apiSrc));
fs.writeFileSync(path.join(distDir, "client.js"), renderClient(apiSrc));
fs.writeFileSync(path.join(distDir, "openapi.json"), renderOpenAPI(apiSrc));

// 2. Compile .oniya.md pages -> routes.js
const makeResponsive = (html) =>
  html
    .replaceAll('class="on-grid-4 on-gap-4"', 'class="on-grid on-grid-2 on-md-grid-4 on-gap-4"')
    .replaceAll('class="on-grid-3 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-3 on-gap-4"')
    .replaceAll('class="on-grid-2 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-2 on-gap-4"');

const routeEntries = [
  ["/", "roadmap.oniya.md"],
  ["/changelog", "changelog.oniya.md"],
  ["/insights", "insights.oniya.md"],
  ["/api", "api.oniya.md"],
  ["/issue", "issue.oniya.md"],
  ["/release", "release.oniya.md"],
];

const routesObj = {};
for (const [routePath, file] of routeEntries) {
  const md = fs.readFileSync(path.join(pagesDir, file), "utf8");
  const rendered = renderMarkdown(md);
  routesObj[routePath] = {
    title: rendered.title || "ShipLog",
    html: `<div class="on-stack on-gap-4">${makeResponsive(rendered.html)}</div>`,
  };
}

fs.writeFileSync(
  path.join(distDir, "routes.js"),
  `// Compiled from src/pages/*.oniya.md\nexport default ${JSON.stringify(routesObj, null, 2)};\n`
);

// 3. Compile shared Markdown modals + read root frontmatter for shell theme/preset
const modalsHtml = makeResponsive(
  renderMarkdown(fs.readFileSync(path.join(pagesDir, "modals.oniya.md"), "utf8")).html
);
const indexMeta = renderMarkdown(fs.readFileSync(path.join(srcDir, "index.oniya.md"), "utf8"));
const theme = indexMeta.theme || "light";
const preset = indexMeta.preset || "minimal";

const htmlDoc = `<!doctype html>
<html lang="en" data-on-theme="${theme}" data-on-preset="${preset}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${indexMeta.title || "ShipLog"}</title>
  <link rel="icon" href="data:," />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-themes.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-icons-line.css" />
  <style>
    :root {
      --on-font-sans: "Inter", system-ui, -apple-system, sans-serif;
      --on-font-display: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
      --on-font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
    }
    body {
      font-family: var(--on-font-sans);
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";
      -webkit-font-smoothing: antialiased;
    }
    h1, h2, h3, .on-card-title, .on-stat-value {
      font-family: var(--on-font-display);
      letter-spacing: -0.025em;
    }
    .on-mono, code { font-family: var(--on-font-mono); }
    /* Enterprise Sidebar Shell */
    .app-shell { display: flex; min-height: 100vh; }
    .app-sidebar {
      width: 17rem;
      flex-shrink: 0;
      border-right: 1px solid var(--on-border);
      background: var(--on-surface);
      padding: 1.35rem 1.1rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 1.5rem;
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
    }
    .sb-label { font-size: 0.6875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--on-fg-muted); padding: 0 0.6rem; margin-bottom: 0.15rem; }
    .app-nav { display: flex; flex-direction: column; gap: 0.35rem; }
    .app-nav a, .app-nav button { justify-content: space-between; width: 100%; font-weight: 500; padding: 0.5rem 0.65rem; }
    .app-nav a[aria-current="page"] { background: var(--on-accent); color: var(--on-accent-fg); }
    .app-nav a[aria-current="page"] .on-badge { background: oklch(1 0 0 / 0.2); color: inherit; border-color: transparent; }
    .app-content { flex: 1; min-width: 0; }
    .app-main { width: 100%; max-width: 100%; margin: 0; padding: 1.5rem 2rem 3.5rem; }
    .sb-mobile-only, .mobile-tabbar, .mobile-fab { display: none; }
    .sb-drawer { display: flex; flex-direction: column; justify-content: space-between; gap: 1.5rem; flex: 1; }
    @media (max-width: 900px) {
      .app-shell { flex-direction: column; }
      .app-sidebar { width: 100%; height: auto; position: sticky; top: 0; z-index: 40; border-right: 0; border-bottom: 1px solid var(--on-border); padding: 0.65rem 1rem; gap: 0; }
      .sb-head { border-bottom: 0 !important; padding: 0 !important; }
      .sb-mobile-only { display: inline-flex; }
      .mobile-tabbar { display: flex; }
      .mobile-fab { display: inline-grid; }
      .sb-drawer {
        display: none;
        position: fixed;
        inset: 3.5rem 0 4rem 0;
        z-index: 39;
        background: var(--on-surface);
        padding: 1rem 1.15rem 1.5rem;
        overflow-y: auto;
        border-top: 1px solid var(--on-border);
        gap: 1.15rem;
      }
      .app-sidebar[data-open="true"] .sb-drawer { display: flex; }
      .sb-shortcuts, #open-new-modal-btn, .sb-workspace-group { display: none; }
      .app-nav { flex-direction: column; gap: 0.3rem; }
      .app-nav a, .app-nav button { width: 100%; }
      .app-main { padding: 1.1rem 1rem calc(5.5rem + env(safe-area-inset-bottom)); }
      #roadmap-card #search-input { min-width: 0; width: 100%; }
      #roadmap-card .on-field { flex: 1 1 8rem; }
    }
    #roadmap-card .on-between { align-items: center; gap: 0.75rem; }
    #roadmap-card .on-field { margin: 0; min-width: 8.25rem; }
    #roadmap-card #search-input { min-width: 14rem; }
    #roadmap-card .on-input, #roadmap-card .on-select { height: 2rem; font-size: 0.8125rem; padding-top: 0; padding-bottom: 0; }
    .kb-col { background: var(--on-surface-muted); border: 1px solid var(--on-border); border-radius: var(--on-radius-lg); padding: 0.9rem; min-height: 20rem; display: flex; flex-direction: column; gap: 0.7rem; transition: outline-color 120ms ease; }
    .kb-card { background: var(--on-surface); border: 1px solid var(--on-border); border-radius: var(--on-radius-md); padding: 0.9rem 1rem; cursor: pointer; transition: transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease; }
    .kb-card:hover { transform: translateY(-1px); box-shadow: var(--on-shadow-sm); border-color: var(--on-accent); }
    .kb-key { font-family: var(--on-font-mono); font-size: 0.72rem; color: var(--on-fg-muted); letter-spacing: 0.01em; }
    .kb-dot { width: 0.5rem; height: 0.5rem; border-radius: 999px; display: inline-block; flex-shrink: 0; }
    .kb-dot[data-status="planned"] { background: var(--on-accent); }
    .kb-dot[data-status="in-progress"] { background: oklch(0.72 0.16 70); }
    .kb-dot[data-status="shipped"] { background: oklch(0.62 0.16 150); }
  </style>
  <script>try{var t=localStorage.getItem("on-theme"),p=localStorage.getItem("on-preset"),d=localStorage.getItem("on-density");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-on-theme",t);if(p==="default")document.documentElement.removeAttribute("data-on-preset");else if(p)document.documentElement.setAttribute("data-on-preset",p);if(d==="compact")document.documentElement.setAttribute("data-on-density","compact");}catch(e){}</script>
</head>
<body>
  <div class="app-shell">
    <aside id="app-sidebar" class="app-sidebar">
      <div class="on-between sb-head" style="padding:0.2rem 0.35rem 0.9rem;border-bottom:1px solid var(--on-border)">
        <a href="#/" data-on-link="/" class="on-row on-gap-2" style="text-decoration:none;color:inherit">
          <i class="on-icon on-icon-sparkles" style="--on-icon-size:1.25rem;color:var(--on-accent)" aria-hidden="true"></i>
          <div class="on-stack" style="gap:0">
            <strong style="font-size:1rem;line-height:1.2">ShipLog</strong>
            <span class="on-text-xs on-muted">Enterprise Portal</span>
          </div>
        </a>
        <div class="on-row on-gap-2">
          <span id="sb-api-dot" class="on-badge" data-variant="success" title="Local API Online">Live</span>
          <button id="mobile-menu-btn" class="on-btn sb-mobile-only" data-variant="ghost" style="width:2.25rem;height:2.25rem;padding:0" type="button" aria-label="Toggle navigation"><i class="on-icon on-icon-menu" style="--on-icon-size:1.25rem" aria-hidden="true"></i></button>
        </div>
      </div>

      <div class="sb-drawer">
        <div class="on-stack on-gap-5">
          <button id="open-new-modal-btn" class="on-btn" data-variant="primary" style="width:100%" type="button"><i class="on-icon on-icon-plus" aria-hidden="true"></i> New Request</button>

          <div class="on-stack on-gap-1 sb-workspace-group">
            <span class="sb-label">Workspace</span>
            <nav class="app-nav" aria-label="Primary">
              <a class="on-btn" data-variant="ghost" data-size="sm" href="#/" data-on-link="/"><span class="on-row on-gap-2"><i class="on-icon on-icon-layers" aria-hidden="true"></i>Roadmap</span><span id="nav-count-roadmap" class="on-badge">0</span></a>
              <a class="on-btn" data-variant="ghost" data-size="sm" href="#/changelog" data-on-link="/changelog"><span class="on-row on-gap-2"><i class="on-icon on-icon-git-branch" aria-hidden="true"></i>Changelog</span><span id="nav-count-changelog" class="on-badge">3</span></a>
              <a class="on-btn" data-variant="ghost" data-size="sm" href="#/insights" data-on-link="/insights"><span class="on-row on-gap-2"><i class="on-icon on-icon-bar-chart" aria-hidden="true"></i>Insights</span><span id="nav-count-votes" class="on-badge">0</span></a>
              <a class="on-btn" data-variant="ghost" data-size="sm" href="#/api" data-on-link="/api"><span class="on-row on-gap-2"><i class="on-icon on-icon-code" aria-hidden="true"></i>API &amp; Data</span><span class="on-badge">v0.5.3</span></a>
            </nav>
          </div>

          <div class="on-stack on-gap-1">
            <span class="sb-label">Quick Views</span>
            <nav class="app-nav" aria-label="Quick Views">
              <button class="on-btn" data-variant="ghost" data-size="sm" data-quick-view="urgent" type="button"><span class="on-row on-gap-2"><i class="on-icon on-icon-zap" aria-hidden="true"></i>High &amp; Critical</span><span id="nav-count-urgent" class="on-badge" data-variant="warning">0</span></button>
              <button class="on-btn" data-variant="ghost" data-size="sm" data-quick-view="q1" type="button"><span class="on-row on-gap-2"><i class="on-icon on-icon-calendar" aria-hidden="true"></i>Q1 2026 Cycle</span><span id="nav-count-q1" class="on-badge">0</span></button>
              <button class="on-btn" data-variant="ghost" data-size="sm" data-quick-view="voted" type="button"><span class="on-row on-gap-2"><i class="on-icon on-icon-star" aria-hidden="true"></i>My Upvoted</span><span id="nav-count-upvoted" class="on-badge">0</span></button>
              <button class="on-btn" data-variant="ghost" data-size="sm" data-quick-view="reset" type="button"><span class="on-row on-gap-2"><i class="on-icon on-icon-inbox" aria-hidden="true"></i>All Requests</span></button>
            </nav>
          </div>

          <div class="on-card on-stack on-gap-2" style="padding:0.75rem;background:var(--on-surface-muted)">
            <div class="on-between on-text-xs"><strong>Q1 2026 Delivery</strong><span id="sb-cycle-pct" class="on-mono">0%</span></div>
            <progress id="sb-cycle-bar" class="on-progress" value="0" max="100"></progress>
            <span class="on-text-xs on-muted">Target: Mar 31, 2026</span>
          </div>
        </div>

        <div class="on-stack on-gap-2" style="border-top:1px solid var(--on-border);padding-top:0.85rem">
          <div class="on-row on-gap-2">
            <select id="preset-select" class="on-select" aria-label="Preset" style="flex:1;height:2rem;padding:0 1.75rem 0 0.6rem;font-size:0.8125rem" onchange="Oniya.setPreset(this.value);try{localStorage.setItem('on-preset',this.value);}catch(e){}">
              <option value="default">Default</option>
              <option value="minimal">Minimal</option>
              <option value="swiss">Swiss</option>
              <option value="obsidian">Obsidian</option>
              <option value="nordic">Nordic</option>
              <option value="classic">Classic</option>
              <option value="platinum">Platinum</option>
              <option value="espresso">Espresso</option>
              <option value="matcha">Matcha</option>
              <option value="ocean">Ocean</option>
              <option value="brutal">Brutal</option>
              <option value="blueprint">Blueprint</option>
              <option value="newspaper">Newspaper</option>
              <option value="glass">Glass</option>
              <option value="pastel">Pastel</option>
              <option value="arcade">Arcade</option>
              <option value="comic">Comic</option>
              <option value="cyberpunk">Cyberpunk</option>
              <option value="terminal">Terminal</option>
            </select>
            <button class="on-btn" data-size="sm" data-on-theme-toggle type="button">Theme</button>
          </div>
          <script>try{var ps=document.getElementById("preset-select"),sp=localStorage.getItem("on-preset")||document.documentElement.getAttribute("data-on-preset")||"default";if(ps)ps.value=sp;}catch(e){}</script>
          <label class="on-between on-text-xs" style="cursor:pointer;padding:0.15rem 0.25rem">
            <span class="on-muted">Compact Density</span>
            <input id="density-toggle" type="checkbox" role="switch" class="on-switch" />
          </label>
          <div class="on-between on-text-xs on-muted sb-shortcuts" style="padding:0 0.25rem">
            <span><kbd class="on-kbd">/</kbd> Search · <kbd class="on-kbd">N</kbd> New</span>
            <a href="./openapi.json" target="_blank" style="color:inherit">OpenAPI</a>
          </div>
        </div>
      </div>
    </aside>
    <div class="app-content">
      <main id="router-view" class="app-main"></main>
    </div>
  </div>
  <button id="mobile-fab-btn" class="on-fab mobile-fab" type="button" aria-label="New Request"><i class="on-icon on-icon-plus" aria-hidden="true"></i></button>
  <nav class="on-tabbar mobile-tabbar" aria-label="Mobile Navigation">
    <a class="on-tabbar-item" href="#/" data-on-link="/"><i class="on-icon on-icon-layers" aria-hidden="true"></i><span>Roadmap</span></a>
    <a class="on-tabbar-item" href="#/changelog" data-on-link="/changelog"><i class="on-icon on-icon-git-branch" aria-hidden="true"></i><span>Changelog</span></a>
    <a class="on-tabbar-item" href="#/insights" data-on-link="/insights"><i class="on-icon on-icon-bar-chart" aria-hidden="true"></i><span>Insights</span></a>
    <a class="on-tabbar-item" href="#/api" data-on-link="/api"><i class="on-icon on-icon-code" aria-hidden="true"></i><span>API</span></a>
  </nav>
  ${modalsHtml}
  <script src="https://oniya-labs.github.io/core/assets/oniya.js" defer></script>
  <script src="https://oniya-labs.github.io/core/assets/oniya-router.js" defer></script>
  <script type="module" src="./app.js"></script>
</body>
</html>
`;

fs.copyFileSync(path.join(srcDir, "app.js"), path.join(distDir, "app.js"));

const swJS = `import localApi from "./api.js";

const CACHE = "shiplog-pwa-v6";
const CORE = ["./", "./index.html", "./app.js", "./routes.js", "./manifest.webmanifest", "./api.js", "./client.js"];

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

console.log("Built multi-page ShipLog into dist/: index.html, routes.js, app.js, api.js, client.js, openapi.json, sw.js, manifest.webmanifest");
