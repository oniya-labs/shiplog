const CACHE = "shiplog-pwa-v2";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./api.js", "./client.js"];

let _apiPromise;
const getAPI = () => (_apiPromise ||= import("./api.js"));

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
    event.respondWith(getAPI().then((m) => m.default.fetch(event.request)));
    return;
  }
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
});
