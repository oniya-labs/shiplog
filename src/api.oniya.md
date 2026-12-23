---
title: ShipLog API
base: /api
persist: true
rate: 60
---
# ShipLog — Changelog, Roadmap & Feature Voting API

:::endpoint method="GET" path="/health" cache="60" response='{"ok":true,"service":"shiplog","version":"0.5.3"}' summary="Public health check"
:::endpoint method="GET" path="/items" store="items" summary="List roadmap items (supports ?status=planned&limit=20)"
:::endpoint method="POST" path="/items" store="items" required="title,category" summary="Submit a new feature request or bug"
:::endpoint method="GET" path="/items/:id" store="items" summary="Get a single roadmap item"
:::endpoint method="PATCH" path="/items/:id" store="items" summary="Upvote or update item status"
:::endpoint method="DELETE" path="/items/:id" store="items" summary="Delete an item"
:::endpoint method="GET" path="/changelog" cache="30" summary="Latest shipped changelog entries"
```js
const _id = () => (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, "").slice(0, 6);
return _json([
  {
    id: _id(),
    version: "v0.5.3",
    title: "Markdown API + Typed Client + PWA Auto-Wiring",
    notes: "Compiles api.oniya.md into api.js, client.js, openapi.json, and offline Service Worker.",
    date: "2026-12-22"
  },
  {
    id: _id(),
    version: "v0.5.2",
    title: "Oniya Bind, Agent Studio & Signature Presets",
    notes: "Added 18 personality presets, zero-JS .on-collapse, and local WebGPU Agent Studio.",
    date: "2026-12-21"
  },
  {
    id: _id(),
    version: "v0.5.1",
    title: "Markdown UI Directives & Mobile PWA Packager",
    notes: "Added :::collapse, :::select, :::stat, and one-command PWA manifest generation.",
    date: "2026-12-19"
  }
], 200, { "cache-control": "public, max-age=30" });
```
