import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAPI, renderClient, renderMarkdown, renderOpenAPI } from "../../core/packages/ui/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const srcDir = path.join(root, "src");
const distDir = path.join(root, "dist");

fs.mkdirSync(distDir, { recursive: true });

// 1. Compile Markdown API -> api.js, client.js, openapi.json
const apiSrc = fs.readFileSync(path.join(srcDir, "api.oniya.md"), "utf8");
fs.writeFileSync(path.join(distDir, "api.js"), renderAPI(apiSrc));
fs.writeFileSync(path.join(distDir, "client.js"), renderClient(apiSrc));
fs.writeFileSync(path.join(distDir, "openapi.json"), renderOpenAPI(apiSrc));

// 2. Compile Markdown UI -> index.html (zero hardcoded page sections)
const indexSrc = fs.readFileSync(path.join(srcDir, "index.oniya.md"), "utf8");
const rendered = renderMarkdown(indexSrc);
const theme = rendered.theme || "light";
const preset = rendered.preset || "swiss";

const responsiveHtml = rendered.html
  .replaceAll('class="on-grid-4 on-gap-4"', 'class="on-grid on-grid-2 on-md-grid-4 on-gap-4"')
  .replaceAll('class="on-grid-3 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-3 on-gap-4"')
  .replaceAll('class="on-grid-2 on-gap-4"', 'class="on-grid on-grid-1 on-md-grid-2 on-gap-4"');

const htmlDoc = `<!doctype html>
<html lang="en" data-on-theme="${theme}" data-on-preset="${preset}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${rendered.title}</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-themes.css" />
  <link rel="stylesheet" href="https://oniya-labs.github.io/core/assets/oniya-icons-line.css" />
  <style>
    .app-header { position: sticky; top: 0; z-index: 40; border-bottom: 1px solid var(--on-border); background: color-mix(in oklch, var(--on-bg) 90%, transparent); backdrop-filter: blur(12px); }
    .app-inner { max-width: 76rem; margin: 0 auto; padding: 0.75rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
    .app-main { max-width: 76rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
  </style>
  <script>try{var t=localStorage.getItem("on-theme"),p=localStorage.getItem("on-preset");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-on-theme",t);if(p)document.documentElement.setAttribute("data-on-preset",p);}catch(e){}</script>
</head>
<body>
  <header class="app-header">
    <div class="app-inner">
      <div class="on-row on-gap-2">
        <i class="on-icon on-icon-sparkles" style="--on-icon-size:1.15rem" aria-hidden="true"></i>
        <strong>ShipLog</strong>
        <span class="on-badge" data-variant="accent">Enterprise · v0.5.3</span>
      </div>
      <div class="on-row on-gap-2 on-wrap">
        <select class="on-select" aria-label="Preset" style="width:auto;height:2rem;padding:0 1.75rem 0 0.6rem;font-size:0.8125rem" onchange="Oniya.setPreset(this.value)">
          <option value="minimal" selected>Minimal</option>
          <option value="swiss">Swiss</option>
          <option value="obsidian">Obsidian</option>
          <option value="nordic">Nordic</option>
          <option value="classic">Classic</option>
          <option value="platinum">Platinum</option>
        </select>
        <a class="on-btn" data-variant="ghost" data-size="sm" href="./openapi.json" target="_blank">OpenAPI 3.1</a>
        <button class="on-btn" data-size="sm" data-on-theme-toggle type="button">Theme</button>
      </div>
    </div>
  </header>
  <main class="app-main">
    <div class="on-stack on-gap-4">
      ${responsiveHtml}
    </div>
  </main>
  <script src="https://oniya-labs.github.io/core/assets/oniya.js" defer></script>
  <script type="module" src="./app.js"></script>
</body>
</html>
`;

// 3. Copy client runtime & emit PWA Service Worker + Manifest
fs.copyFileSync(path.join(srcDir, "app.js"), path.join(distDir, "app.js"));

const swJS = `import localApi from "./api.js";

const CACHE = "shiplog-pwa-v4";
const CORE = ["./", "./index.html", "./app.js", "./manifest.webmanifest", "./api.js", "./client.js"];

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

console.log("Built ShipLog into dist/: index.html, app.js, api.js, client.js, openapi.json, sw.js, manifest.webmanifest");
