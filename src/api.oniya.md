---
title: ShipLog API
base: /api
persist: true
rate: 60
---
# ShipLog — Changelog, Roadmap & Feature Voting API

:::use import="{ nanoid }" pkg="nanoid@5"

:::endpoint method="GET" path="/health" cache="60" response='{"ok":true,"service":"shiplog","version":"0.5.3"}' summary="Public health check"
:::endpoint method="GET" path="/items" store="items" summary="List roadmap items (supports ?status=planned&limit=20)"
:::endpoint method="POST" path="/items" store="items" required="title,category" summary="Submit a new feature request or bug"
:::endpoint method="GET" path="/items/:id" store="items" summary="Get a single roadmap item"
:::endpoint method="PATCH" path="/items/:id" store="items" summary="Upvote or update item status"
:::endpoint method="DELETE" path="/items/:id" store="items" summary="Delete an item"
:::endpoint method="GET" path="/changelog" cache="30" summary="Latest shipped changelog entries"
```js
return _json([
  { id: nanoid(6), version: "v0.5.3", title: "Markdown API + Typed Client + PWA Auto-Wiring", date: "2026-12-22" },
  { id: nanoid(6), version: "v0.5.2", title: "Oniya Bind, Agent Studio & Polyglot Stacks", date: "2026-12-21" }
], 200, { "cache-control": "public, max-age=30" });
```
