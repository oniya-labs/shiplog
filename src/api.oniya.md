---
title: ShipLog API
base: /api
persist: true
db: auto
rate: 120
---
# ShipLog — Changelog, Roadmap & Feature Voting API

:::endpoint method="GET" path="/health" cache="10" summary="Public health check & active storage mode"
```js
const env = typeof process !== "undefined" ? process.env : {};
const serverDb = Boolean(env.ONIYA_DB || env.MONGODB_URI || env.TURSO_DATABASE_URL || env.DATABASE_URL || env.UPSTASH_REDIS_REST_URL);
const db = typeof _getDB === "function" ? await _getDB() : null;
return _json({ ok: true, service: "shiplog", version: "0.5.4", serverDb, driver: db?.driver || "cache" }, 200, { "cache-control": "no-cache" });
```

:::endpoint method="GET" path="/stats" summary="Live KPI counts, vote totals, and Q1/overall cycle delivery progress"
```js
await _loadStore("items");
const items = _stores["items"] || [];
const total = items.length;
const planned = items.filter((i) => (i.status || "planned") === "planned").length;
const inProgress = items.filter((i) => i.status === "in-progress").length;
const shipped = items.filter((i) => i.status === "shipped").length;
const totalVotes = items.reduce((s, i) => s + (Number(i.votes) || 0), 0);
const q1 = items.filter((i) => (i.milestone || "Q1 2026") === "Q1 2026");
const q1Shipped = q1.filter((i) => i.status === "shipped").length;
return _json({
  total,
  planned,
  inProgress,
  shipped,
  totalVotes,
  pct: total ? Math.round((shipped / total) * 100) : 0,
  urgent: items.filter((i) => i.priority === "critical" || i.priority === "high").length,
  q1Count: q1.length,
  q1Pct: q1.length ? Math.round((q1Shipped / q1.length) * 100) : 0,
});
```

:::endpoint method="GET" path="/insights" summary="Category, priority breakdown, and top-voted leaderboard"
```js
await _loadStore("items");
const items = _stores["items"] || [];
const categories = {};
const priorities = {};
for (const it of items) {
  const c = it.category || "Feature";
  const p = it.priority || "medium";
  categories[c] = (categories[c] || 0) + 1;
  priorities[p] = (priorities[p] || 0) + 1;
}
const top = items.slice().sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0)).slice(0, 5);
return _json({ total: items.length, categories, priorities, top });
```

:::endpoint method="GET" path="/items" summary="List roadmap items (supports ?status=&category=&priority=&milestone=&q=&sort=votes|priority|newest)"
```js
await _loadStore("items");
let items = (_stores["items"] || []).slice();
if (query.status) items = items.filter((i) => (i.status || "planned") === query.status);
if (query.category && query.category !== "all") items = items.filter((i) => (i.category || "Feature") === query.category);
if (query.priority && query.priority !== "all") items = items.filter((i) => (i.priority || "medium") === query.priority);
if (query.milestone && query.milestone !== "all") items = items.filter((i) => (i.milestone || "Q1 2026") === query.milestone);
if (query.q) {
  const q = query.q.toLowerCase();
  items = items.filter((i) =>
    String(i.title || "").toLowerCase().includes(q) ||
    String(i.key || i.id || "").toLowerCase().includes(q) ||
    String(i.requester || "").toLowerCase().includes(q) ||
    String(i.description || "").toLowerCase().includes(q) ||
    String(i.category || "").toLowerCase().includes(q) ||
    String(i.milestone || "").toLowerCase().includes(q)
  );
}
const rank = { critical: 4, high: 3, medium: 2, low: 1 };
items.sort((a, b) => {
  if (query.sort === "newest") return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  if (query.sort === "priority") {
    const diff = (rank[b.priority || "medium"] || 0) - (rank[a.priority || "medium"] || 0);
    return diff || (Number(b.votes) || 0) - (Number(a.votes) || 0);
  }
  return (Number(b.votes) || 0) - (Number(a.votes) || 0);
});
const off = Math.max(0, parseInt(query._offset ?? query.offset ?? "0", 10) || 0);
const lim = parseInt(query._limit ?? query.limit ?? "0", 10) || 0;
if (off > 0 || lim > 0) items = items.slice(off, lim > 0 ? off + lim : undefined);
return _json(items);
```

:::endpoint method="POST" path="/items" store="items" required="title,category" summary="Submit a new feature request or bug"
:::endpoint method="GET" path="/items/:id" store="items" summary="Get a single roadmap item"
:::endpoint method="PATCH" path="/items/:id" store="items" summary="Update item fields, status, priority, or milestone"
:::endpoint method="DELETE" path="/items/:id" store="items" summary="Delete an item"

:::endpoint method="POST" path="/items/:id/vote" summary="Toggle or increment upvote on a roadmap item"
```js
await _loadStore("items");
const item = (_stores["items"] || []).find((i) => String(i.id) === String(params.id));
if (!item) return _json({ error: "Not found" }, 404);
let body = {}; try { body = await request.json(); } catch {}
const delta = body.delta === -1 ? -1 : 1;
item.votes = Math.max(0, (Number(item.votes) || 0) + delta);
await _saveStore("items");
return _json(item);
```

:::endpoint method="POST" path="/items/:id/comments" summary="Append an activity update or comment to a roadmap item"
```js
await _loadStore("items");
const item = (_stores["items"] || []).find((i) => String(i.id) === String(params.id));
if (!item) return _json({ error: "Not found" }, 404);
let body = {}; try { body = await request.json(); } catch {}
const text = String(body.text || "").trim();
if (!text) return _json({ error: "Missing comment text" }, 400);
item.comments = Array.isArray(item.comments) ? item.comments : [];
item.comments.push({ text, createdAt: new Date().toISOString() });
await _saveStore("items");
return _json(item, 201);
```

:::endpoint method="POST" path="/seed" summary="Populate default 8 enterprise roadmap items"
```js
await _loadStore("items");
const now = Date.now();
const defaults = [
  { key: "SHIP-101", requester: "Acme Corp", owner: "Auth Team", title: "SAML 2.0 & OIDC Enterprise SSO", category: "Security", priority: "critical", milestone: "Q1 2026", description: "Role-based access control, SCIM directory sync, and Okta/Azure AD integration.", status: "in-progress", votes: 42, createdAt: new Date(now - 86400000 * 3).toISOString(), comments: [{ text: "Okta metadata parser completed in staging.", createdAt: new Date(now - 3600000 * 4).toISOString() }, { text: "SCIM group mapping PR under security review.", createdAt: new Date(now - 3600000).toISOString() }] },
  { key: "SHIP-102", requester: "Mobile Team", owner: "PWA Core", title: "Offline-first Mobile PWA Sync", category: "Feature", priority: "high", milestone: "Q1 2026", description: "Background Service Worker sync with CacheStorage persistence and zero-backend routing.", status: "shipped", votes: 31, createdAt: new Date(now - 86400000 * 5).toISOString(), comments: [{ text: "Verified offline CRUD on iOS Safari & Android Chrome.", createdAt: new Date(now - 86400000).toISOString() }] },
  { key: "SHIP-103", requester: "DX Guild", owner: "SDK Team", title: "Typed client.js & OpenAPI 3.1 Generator", category: "DX", priority: "high", milestone: "Q1 2026", description: "Compile api.oniya.md directly into zero-dep ESM client & OpenAPI 3.1 spec.", status: "in-progress", votes: 24, createdAt: new Date(now - 86400000 * 2).toISOString() },
  { key: "SHIP-104", requester: "Northstar AI", owner: "Integrations", title: "GitHub Webhook Release Importer", category: "Feature", priority: "medium", milestone: "Q2 2026", description: "Automatically publish tagged GitHub releases to /api/changelog with diff summaries.", status: "planned", votes: 15, createdAt: new Date(now - 86400000 * 4).toISOString() },
  { key: "SHIP-105", requester: "FinSec Ops", owner: "Compliance", title: "Audit Log Retention & CSV Export", category: "Security", priority: "medium", milestone: "Q2 2026", description: "Immutable 90-day audit trail for workspace status changes, approvals, and votes.", status: "planned", votes: 12, createdAt: new Date(now - 86400000 * 1).toISOString() },
  { key: "SHIP-106", requester: "Core Infra", owner: "Edge Team", title: "Sub-50ms Edge Cache Hydration", category: "Performance", priority: "high", milestone: "Q1 2026", description: "Pre-warm CacheStorage indices on Service Worker install for instant cold starts.", status: "shipped", votes: 19, createdAt: new Date(now - 86400000 * 6).toISOString() },
  { key: "SHIP-107", requester: "Design Systems", owner: "UI Core", title: "18 Signature Theme Presets & Compact Mode", category: "Feature", priority: "medium", milestone: "Q1 2026", description: "Instant OKLCH theme switching with Platinum, Blueprint, Newspaper, and Compact density.", status: "shipped", votes: 27, createdAt: new Date(now - 86400000 * 7).toISOString() },
  { key: "SHIP-108", requester: "Cloud Ops", owner: "API Team", title: "Rate-Limit Headers & Token Bucket Telemetry", category: "Bug", priority: "low", milestone: "Backlog", description: "Expose X-RateLimit-Remaining headers on all generated :::endpoint handlers.", status: "planned", votes: 6, createdAt: new Date(now - 3600000 * 12).toISOString() }
];
for (const d of defaults) {
  _stores["items"].push({ id: (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, "").slice(0, 8), ...d });
}
await _saveStore("items");
return _json({ seeded: defaults.length, total: _stores["items"].length }, 201);
```

:::endpoint method="POST" path="/clear" summary="Clear all roadmap items"
```js
_stores["items"] = [];
_loaded["items"] = true;
await _saveStore("items");
return _json({ ok: true, total: 0 });
```

:::endpoint method="POST" path="/import" summary="Bulk import roadmap items from JSON array"
```js
await _loadStore("items");
let body = []; try { body = await request.json(); } catch {}
if (!Array.isArray(body)) return _json({ error: "Expected JSON array" }, 400);
let count = 0;
for (const it of body) {
  if (it && it.title) {
    _stores["items"].push({
      ...it,
      id: (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, "").slice(0, 8),
    });
    count++;
  }
}
await _saveStore("items");
return _json({ imported: count, total: _stores["items"].length }, 201);
```

:::endpoint method="GET" path="/export" summary="Export roadmap items as CSV (?format=csv&status=shipped) or JSON"
```js
await _loadStore("items");
let items = (_stores["items"] || []).slice();
if (query.status) items = items.filter((i) => (i.status || "planned") === query.status);
if (query.format === "csv") {
  const esc = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const rows = [
    ["Key", "Title", "Status", "Priority", "Category", "Milestone", "Requester", "Votes", "CreatedAt", "Description"].join(","),
    ...items.map((i) => [
      esc(i.key || i.id), esc(i.title), esc(i.status || "planned"), esc(i.priority || "medium"),
      esc(i.category || "Feature"), esc(i.milestone || "Q1 2026"), esc(i.requester || "Internal"),
      Number(i.votes) || 0, esc(i.createdAt || ""), esc(i.description || ""),
    ].join(",")),
  ];
  return new Response(rows.join("\n"), {
    status: 200,
    headers: { "content-type": "text/csv; charset=utf-8", "access-control-allow-origin": "*" },
  });
}
return _json(items);
```

:::endpoint method="GET" path="/changelog" cache="30" summary="Latest shipped changelog entries merged with shipped items"
```js
await _loadStore("items");
const _id = () => (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, "").slice(0, 6);
const releases = [
  { id: _id(), version: "v0.5.4", title: "Pure Markdown Shell & Multi-Page Architecture", notes: "Added :::shell, :::sidebar, :::drawer, :::tabbar, :::fab, :::router-view, and full Markdown API business logic.", date: "2026-12-23" },
  { id: _id(), version: "v0.5.3", title: "Markdown API + Typed Client + PWA Auto-Wiring", notes: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.", date: "2026-12-22" },
  { id: _id(), version: "v0.5.2", title: "Oniya Bind, Agent Studio & Signature Presets", notes: "Added 18 personality presets, zero-JS .on-collapse, and local WebGPU Agent Studio.", date: "2026-12-21" },
];
const shipped = (_stores["items"] || []).filter((i) => i.status === "shipped").map((i) => ({
  id: i.id,
  issueId: i.id,
  version: i.milestone || "Shipped",
  title: i.title,
  notes: i.description || `${i.category || "Feature"} · ${i.votes || 0} votes`,
  date: (i.createdAt || "").slice(0, 10) || "Current cycle",
}));
return _json([...releases, ...shipped], 200, { "cache-control": "public, max-age=30" });
```

:::endpoint method="GET" path="/releases/:version" summary="Get release details and linked shipped items"
```js
await _loadStore("items");
const version = decodeURIComponent(params.version || "");
const releases = [
  { version: "v0.5.4", title: "Pure Markdown Shell & Multi-Page Architecture", notes: "Added :::shell, :::sidebar, :::drawer, :::tabbar, :::fab, :::router-view, and full Markdown API business logic.", date: "2026-12-23" },
  { version: "v0.5.3", title: "Markdown API + Typed Client + PWA Auto-Wiring", notes: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.", date: "2026-12-22" },
  { version: "v0.5.2", title: "Oniya Bind, Agent Studio & Signature Presets", notes: "Added 18 personality presets, zero-JS .on-collapse, and local WebGPU Agent Studio.", date: "2026-12-21" },
];
const release = releases.find((r) => r.version === version) || releases[0];
const shipped = (_stores["items"] || []).filter((i) => i.status === "shipped");
return _json({ release, shipped });
```

:::endpoint method="GET" path="/feed" cache="60" summary="JSON Feed 1.1 of shipped releases and roadmap items"
```js
await _loadStore("items");
const shipped = (_stores["items"] || []).filter((i) => i.status === "shipped");
const feedItems = [
  { id: "v0.5.4", title: "v0.5.4 — Pure Markdown Shell & Multi-Page Architecture", content_text: "Full Markdown UI + Markdown API showcase.", date_published: "2026-12-23T00:00:00Z" },
  { id: "v0.5.3", title: "v0.5.3 — Markdown API + Typed Client + PWA Auto-Wiring", content_text: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.", date_published: "2026-12-22T00:00:00Z" },
  ...shipped.map((i) => ({
    id: i.id,
    title: `${i.key || i.id}: ${i.title}`,
    content_text: i.description || `${i.category || "Feature"} (${i.votes || 0} votes)`,
    date_published: i.createdAt || new Date().toISOString(),
  })),
];
return _json({
  version: "https://jsonfeed.org/version/1.1",
  title: "ShipLog Changelog & Releases",
  home_page_url: "./",
  items: feedItems,
}, 200, { "cache-control": "public, max-age=60" });
```

:::endpoint method="GET" path="/render/roadmap" summary="Render Kanban Board or Table List HTML fragment from Markdown API"
```js
await _loadStore("items");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (n) => { const p = String(n || "IN").trim().split(/\s+/); return ((p[0]?.[0] || "") + (p[1]?.[0] || p[0]?.[1] || "")).toUpperCase() || "IN"; };
const NEXT = { planned: "in-progress", "in-progress": "shipped", shipped: "planned" };
const SV = { planned: "accent", "in-progress": "warning", shipped: "success" };
const SL = { planned: "Planned", "in-progress": "In Progress", shipped: "Shipped" };
const PV = { critical: "danger", high: "warning", medium: "accent", low: "" };
const PL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
const votedSet = new Set(String(query.voted || "").split(",").filter(Boolean));

let items = (_stores["items"] || []).slice();
if (query.status) items = items.filter((i) => (i.status || "planned") === query.status);
if (query.category && query.category !== "all") items = items.filter((i) => (i.category || "Feature") === query.category);
if (query.priority && query.priority !== "all") items = items.filter((i) => (i.priority || "medium") === query.priority);
if (query.milestone && query.milestone !== "all") items = items.filter((i) => (i.milestone || "Q1 2026") === query.milestone);
if (query.quick === "urgent") items = items.filter((i) => i.priority === "critical" || i.priority === "high");
if (query.quick === "voted") items = items.filter((i) => votedSet.has(i.id));
if (query.q) {
  const q = query.q.toLowerCase();
  items = items.filter((i) =>
    String(i.title || "").toLowerCase().includes(q) ||
    String(i.key || i.id || "").toLowerCase().includes(q) ||
    String(i.requester || "").toLowerCase().includes(q) ||
    String(i.description || "").toLowerCase().includes(q) ||
    String(i.category || "").toLowerCase().includes(q) ||
    String(i.milestone || "").toLowerCase().includes(q)
  );
}
const rank = { critical: 4, high: 3, medium: 2, low: 1 };
items.sort((a, b) => {
  if (query.sort === "newest") return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  if (query.sort === "priority") return ((rank[b.priority || "medium"] || 0) - (rank[a.priority || "medium"] || 0)) || ((Number(b.votes) || 0) - (Number(a.votes) || 0));
  return (Number(b.votes) || 0) - (Number(a.votes) || 0);
});

const renderCard = (it) => {
  const st = it.status || "planned", pri = it.priority || "medium", isV = votedSet.has(it.id), nxt = NEXT[st] || "planned";
  const cc = Array.isArray(it.comments) ? it.comments.length : 0;
  const key = it.key || ("SHIP-" + String(it.id || "0000").slice(-4).toUpperCase());
  return `<div class="kb-card on-stack on-gap-2" draggable="true" data-item-id="${esc(it.id)}" data-open-issue="${esc(it.id)}">
    <div class="on-between on-gap-2">
      <div class="on-row on-gap-1 on-wrap"><span class="kb-key">${esc(key)}</span><span class="on-badge" ${PV[pri] ? `data-variant="${PV[pri]}"` : ""}>${PL[pri] || "Medium"}</span></div>
      <button class="on-btn" data-size="sm" data-variant="${isV ? "primary" : ""}" data-upvote="${esc(it.id)}" type="button"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button>
    </div>
    <strong style="font-size:0.9375rem;line-height:1.35">${esc(it.title)}</strong>
    ${it.description ? `<p class="on-text-xs on-muted" style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.45">${esc(it.description)}</p>` : ""}
    <div class="on-between on-wrap on-gap-1" style="padding-top:0.25rem;border-top:1px solid var(--on-border)">
      <div class="on-row on-gap-1 on-wrap"><span class="on-badge">${esc(it.category || "Feature")}</span>${it.milestone ? `<span class="on-badge">${esc(it.milestone)}</span>` : ""}</div>
      <div class="on-row on-gap-1">
        ${it.requester ? `<span class="on-avatar" data-size="sm" title="${esc(it.requester)}">${esc(initials(it.requester))}</span>` : ""}
        ${cc ? `<span class="on-row on-gap-1 on-text-xs on-muted"><i class="on-icon on-icon-file-text" aria-hidden="true"></i>${cc}</span>` : ""}
        <button class="on-btn" data-size="sm" data-variant="ghost" data-inspect="${esc(it.id)}" type="button" title="Quick Edit"><i class="on-icon on-icon-edit" aria-hidden="true"></i></button>
        <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="${esc(it.id)}" data-status="${esc(st)}" type="button" title="Move to ${SL[nxt]}"><i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></button>
      </div>
    </div>
  </div>`;
};

let html = "";
if (query.view === "list") {
  html = items.length
    ? `<div class="on-table-wrap"><table class="on-table"><thead><tr><th scope="col">ID</th><th scope="col">Request</th><th scope="col">Requester</th><th scope="col">Stage</th><th scope="col">Priority</th><th scope="col">Milestone</th><th scope="col">Votes</th></tr></thead><tbody>${items.map((it) => {
        const st = it.status || "planned", pri = it.priority || "medium", isV = votedSet.has(it.id);
        const key = it.key || ("SHIP-" + String(it.id || "0000").slice(-4).toUpperCase());
        return `<tr style="cursor:pointer" data-open-issue="${esc(it.id)}"><td><span class="kb-key">${esc(key)}</span></td><td><strong>${esc(it.title)}</strong>${it.description ? `<div class="on-text-xs on-muted">${esc(it.description)}</div>` : ""}</td><td class="on-text-xs on-muted">${esc(it.requester || "Internal")}</td><td><span class="on-badge" data-variant="${SV[st] || "accent"}">${SL[st] || esc(st)}</span></td><td><span class="on-badge" ${PV[pri] ? `data-variant="${PV[pri]}"` : ""}>${PL[pri] || "Medium"}</span></td><td class="on-text-xs">${esc(it.milestone || "Q1 2026")}</td><td><button class="on-btn" data-size="sm" data-variant="${isV ? "primary" : ""}" data-upvote="${esc(it.id)}" type="button"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button></td></tr>`;
      }).join("")}</tbody></table></div>`
    : '<div class="on-empty"><p class="on-muted on-text-sm" style="margin:0">No requests match the current filters.</p></div>';
} else {
  const cols = [["planned", "Scoped & prioritized"], ["in-progress", "Active engineering"], ["shipped", "Released to production"]];
  html = `<div class="on-grid on-grid-1 on-md-grid-3 on-gap-4">${cols.map(([col, desc]) => {
    const colItems = items.filter((it) => (it.status || "planned") === col);
    return `<div class="kb-col" data-drop-status="${col}"><div class="on-between"><div class="on-stack" style="gap:0.1rem"><div class="on-row on-gap-2"><span class="kb-dot" data-status="${col}"></span><strong class="on-text-sm">${SL[col]}</strong><span class="on-badge">${colItems.length}</span></div><span class="on-text-xs on-muted">${desc}</span></div><button class="on-btn" data-size="sm" data-variant="ghost" data-add-status="${col}" type="button" title="Add to ${SL[col]}"><i class="on-icon on-icon-plus" aria-hidden="true"></i></button></div><div class="on-stack on-gap-2">${colItems.length ? colItems.map(renderCard).join("") : '<div class="on-empty" style="padding:1.5rem 0.75rem"><p class="on-muted on-text-xs" style="margin:0">Drop cards here</p></div>'}</div></div>`;
  }).join("")}</div>`;
}
return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
```

:::endpoint method="GET" path="/render/changelog" summary="Render Changelog HTML fragment from Markdown API"
```js
await _loadStore("items");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const releases = [
  { version: "v0.5.4", title: "Pure Markdown Shell & Multi-Page Architecture", notes: "Added :::shell, :::sidebar, :::drawer, :::tabbar, :::fab, :::router-view, and full Markdown API business logic.", date: "2026-12-23" },
  { version: "v0.5.3", title: "Markdown API + Typed Client + PWA Auto-Wiring", notes: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.", date: "2026-12-22" },
  { version: "v0.5.2", title: "Oniya Bind, Agent Studio & Signature Presets", notes: "Added 18 personality presets, zero-JS .on-collapse, and local WebGPU Agent Studio.", date: "2026-12-21" },
];
const shipped = (_stores["items"] || []).filter((i) => i.status === "shipped").map((i) => ({
  issueId: i.id, version: i.milestone || "Shipped", title: i.title,
  notes: i.description || `${i.category || "Feature"} · ${i.votes || 0} votes`,
  date: (i.createdAt || "").slice(0, 10) || "Current cycle",
}));
const html = [...releases, ...shipped].map((c) => {
  const link = c.issueId ? `/issue/${esc(c.issueId)}` : `/release/${encodeURIComponent(c.version)}`;
  return `<div class="on-stack on-gap-1" style="padding:0.85rem 0;border-bottom:1px solid var(--on-border)"><div class="on-between on-wrap on-gap-2"><div class="on-row on-gap-2 on-wrap"><span class="on-badge" data-variant="success">${esc(c.version)}</span><a href="#${link}" data-on-link="${link}" style="font-weight:600;color:inherit;text-decoration:none">${esc(c.title)}</a></div><div class="on-row on-gap-2"><span class="on-text-xs on-muted">${esc(c.date)}</span><a class="on-btn" data-size="sm" data-variant="ghost" href="#${link}" data-on-link="${link}">Details <i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></a></div></div>${c.notes ? `<p class="on-text-xs on-muted" style="margin:0">${esc(c.notes)}</p>` : ""}</div>`;
}).join("");
return new Response(html || '<p class="on-muted on-text-sm">No releases published yet.</p>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
```

:::endpoint method="GET" path="/render/insights" summary="Render Insights HTML fragments from Markdown API"
```js
await _loadStore("items");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SV = { planned: "accent", "in-progress": "warning", shipped: "success" };
const SL = { planned: "Planned", "in-progress": "In Progress", shipped: "Shipped" };
const PL = { critical: "Critical Priority", high: "High Priority", medium: "Medium Priority", low: "Low Priority" };
const items = _stores["items"] || [];
const total = items.length || 1;
const cats = {}, pris = {};
for (const it of items) {
  cats[it.category || "Feature"] = (cats[it.category || "Feature"] || 0) + 1;
  const pk = PL[it.priority || "medium"] || "Medium Priority";
  pris[pk] = (pris[pk] || 0) + 1;
}
const bars = (obj) => items.length
  ? Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
      const pct = Math.round((n / total) * 100);
      return `<div class="on-stack on-gap-1"><div class="on-between on-text-xs"><strong>${esc(k)}</strong><span class="on-mono">${n} (${pct}%)</span></div><progress class="on-progress" value="${pct}" max="100"></progress></div>`;
    }).join("")
  : '<p class="on-muted on-text-sm">No data yet.</p>';
const top = items.slice().sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0)).slice(0, 5);
const topHtml = top.length
  ? top.map((it, idx) => `<div class="on-between on-wrap on-gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--on-border)"><div class="on-row on-gap-2 on-wrap"><span class="on-badge">#${idx + 1}</span><a href="#/issue/${esc(it.id)}" data-on-link="/issue/${esc(it.id)}" style="font-weight:600;color:inherit;text-decoration:none">${esc(it.title)}</a><span class="on-badge">${esc(it.category || "Feature")}</span><span class="on-badge" data-variant="${SV[it.status || "planned"]}">${SL[it.status || "planned"]}</span></div><span class="on-badge" data-variant="accent"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span></div>`).join("")
  : '<p class="on-muted on-text-sm">No requests yet.</p>';
return _json({ categoriesHtml: bars(cats), prioritiesHtml: bars(pris), topHtml });
```

:::endpoint method="GET" path="/render/issue/:id" summary="Render Issue Detail HTML fragments & fields from Markdown API"
```js
await _loadStore("items");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SL = { planned: "Planned", "in-progress": "In Progress", shipped: "Shipped" };
const item = (_stores["items"] || []).find((i) => String(i.id) === String(params.id));
if (!item) return _json({ error: "Not found" }, 404);
const key = item.key || ("SHIP-" + String(item.id || "0000").slice(-4).toUpperCase());
const stages = ["planned", "in-progress", "shipped"];
const cur = Math.max(0, stages.indexOf(item.status || "planned"));
const comments = Array.isArray(item.comments) ? item.comments : [];
return _json({
  item,
  key,
  breadcrumbHtml: `<nav class="on-breadcrumb" aria-label="Breadcrumb"><a href="#/" data-on-link="/" style="color:inherit;text-decoration:none">Roadmap</a><span>/</span><span aria-current="page">${esc(key)}</span></nav>`,
  stepperHtml: `<ol class="on-steps">${stages.map((s, i) => `<li class="on-step" data-status="${i < cur ? "done" : i === cur ? "active" : ""}"><span class="on-step-dot">${i + 1}</span><span>${SL[s]}</span></li>`).join("")}</ol>`,
  commentsHtml: comments.length
    ? comments.map((c) => `<div class="on-card" style="padding:0.55rem 0.75rem"><p class="on-text-xs" style="margin:0">${esc(c.text)}</p><span class="on-text-xs on-muted">${esc((c.createdAt || "").replace("T", " ").slice(0, 16))}</span></div>`).join("")
    : '<p class="on-text-xs on-muted" style="margin:0">No updates yet.</p>',
});
```

:::endpoint method="GET" path="/render/release/:version" summary="Render Release Detail HTML fragments from Markdown API"
```js
await _loadStore("items");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const version = decodeURIComponent(params.version || "");
const releases = [
  { version: "v0.5.4", title: "Pure Markdown Shell & Multi-Page Architecture", notes: "Added :::shell, :::sidebar, :::drawer, :::tabbar, :::fab, :::router-view, and full Markdown API business logic.", date: "2026-12-23" },
  { version: "v0.5.3", title: "Markdown API + Typed Client + PWA Auto-Wiring", notes: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.", date: "2026-12-22" },
  { version: "v0.5.2", title: "Oniya Bind, Agent Studio & Signature Presets", notes: "Added 18 personality presets, zero-JS .on-collapse, and local WebGPU Agent Studio.", date: "2026-12-21" },
];
const rel = releases.find((r) => r.version === version) || releases[0];
const shipped = (_stores["items"] || []).filter((i) => i.status === "shipped");
return _json({
  release: rel,
  bodyHtml: `<p class="on-text-sm" style="margin:0">${esc(rel.notes)}</p><div class="on-row on-gap-2"><span class="on-badge">Released: ${esc(rel.date)}</span><span class="on-badge" data-variant="accent">Oniya v0.5.4</span></div>`,
  shippedHtml: shipped.length
    ? shipped.map((it) => `<div class="on-between on-wrap on-gap-2" style="padding:0.6rem 0;border-bottom:1px solid var(--on-border)"><div class="on-row on-gap-2 on-wrap"><span class="kb-key">${esc(it.key || ("SHIP-" + String(it.id).slice(-4).toUpperCase()))}</span><a href="#/issue/${esc(it.id)}" data-on-link="/issue/${esc(it.id)}" style="font-weight:600;color:inherit;text-decoration:none">${esc(it.title)}</a><span class="on-badge">${esc(it.category || "Feature")}</span></div><span class="on-badge" data-variant="success"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span></div>`).join("")
    : '<p class="on-muted on-text-sm">No shipped roadmap items linked yet.</p>',
});
```
