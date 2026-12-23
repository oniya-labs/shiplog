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

// 3. Compile shared Markdown shell (index.oniya.md) + Markdown modals (modals.oniya.md)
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
    .app-shell { display: flex; min-height: 100vh; }
    .app-sidebar {
      width: 17rem;
      flex-shrink: 0;
      border-right: 1px solid var(--on-border);
      background: var(--on-surface);
      padding: 1.35rem 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
    }
    .app-sidebar h3 { font-size: 0.6875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--on-fg-muted); padding: 0 0.6rem; margin: 0.35rem 0 0.15rem; }
    .app-sidebar > .on-between { padding-bottom: 0.85rem; border-bottom: 1px solid var(--on-border); }
    .app-nav { display: flex; flex-direction: column; gap: 0.35rem; }
    .app-nav a, .app-nav button { justify-content: space-between; width: 100%; font-weight: 500; padding: 0.5rem 0.65rem; }
    .app-nav a[aria-current="page"] { background: var(--on-accent); color: var(--on-accent-fg); }
    .app-nav a[aria-current="page"] .on-badge { background: oklch(1 0 0 / 0.2); color: inherit; border-color: transparent; }
    .app-content { flex: 1; min-width: 0; }
    .app-main { width: 100%; max-width: 100%; margin: 0; padding: 1.5rem 2rem 3.5rem; }
    .sb-mobile-only, .mobile-tabbar, .mobile-fab, #mobile-menu-btn { display: none; }
    .sb-drawer { display: flex; flex-direction: column; gap: 0.9rem; flex: 1; }
    .sb-drawer > hr.on-sep { margin-top: auto; margin-bottom: 0; }
    #open-new-modal-btn { width: 100%; }
    @media (max-width: 900px) {
      .app-shell { flex-direction: column; }
      .app-sidebar { width: 100%; height: auto; position: sticky; top: 0; z-index: 40; border-right: 0; border-bottom: 1px solid var(--on-border); padding: 0.65rem 1rem; gap: 0; }
      .app-sidebar > .on-between { border-bottom: 0; padding-bottom: 0; }
      .sb-mobile-only, #mobile-menu-btn { display: inline-flex; }
      .mobile-tabbar { display: flex; }
      .mobile-fab { display: inline-grid; }
      .sb-drawer {
        display: none;
        position: fixed;
        inset: 3.35rem 0 4rem 0;
        z-index: 39;
        background: var(--on-surface);
        padding: 1rem 1.15rem 1.5rem;
        overflow-y: auto;
        border-top: 1px solid var(--on-border);
        gap: 0.9rem;
      }
      .app-sidebar[data-open="true"] .sb-drawer { display: flex; }
      #open-new-modal-btn { display: none; }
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
  ${indexMeta.html}
  ${modalsHtml}
  <script>try{var ps=document.getElementById("preset-select"),sp=localStorage.getItem("on-preset")||document.documentElement.getAttribute("data-on-preset")||"default";if(ps)ps.value=sp;}catch(e){}</script>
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
