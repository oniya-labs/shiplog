---
title: API & Workspace — ShipLog
---
# Workspace & API
Manage local `CacheStorage` roadmap data, export CSV/JSON/JSON Feed snapshots, or inspect the generated OpenAPI 3.1 contract.

:::grid-2
:::card title="Data & Controls" desc="Seed sample enterprise data, export/import backups, or reset your local workspace."
:::row
:::badge id="api-health-badge" label="API: Checking..." variant="accent"
:::badge label="Offline PWA" variant="success"
:::badge label="v0.5.3"
:::
:::row
:::button id="seed-btn" size="sm" variant="primary" label="Seed Roadmap"
:::button id="export-btn" size="sm" variant="ghost" label="Export JSON"
:::button id="export-csv-btn" size="sm" variant="ghost" label="Export CSV"
:::button id="export-feed-btn" size="sm" variant="ghost" label="JSON Feed 1.1"
:::button id="import-btn" size="sm" variant="ghost" label="Import JSON"
:::button id="clear-btn" size="sm" variant="ghost" label="Clear All"
:::button size="sm" variant="ghost" href="./openapi.json" label="OpenAPI 3.1"
:::
:::callout title="Zero-Backend Architecture" variant="accent"
Compiled purely from `.oniya.md` pages + `api.oniya.md` into `api.js`, `client.js`, `openapi.json`, and `sw.js` with hash-based multi-page routing (`oniya-router.js`).
:::
:::

:::card title="API Endpoints & Live Playground"
:::row
:::select id="api-try-select" name="endpoint" options="/api/health:GET /api/health,/api/stats:GET /api/stats,/api/insights:GET /api/insights,/api/items:GET /api/items,/api/changelog:GET /api/changelog,/api/feed:GET /api/feed,/api/export?format=csv:GET /api/export?format=csv"
:::button id="api-try-btn" size="sm" variant="primary" label="Run Request"
:::
:::mount id="api-try-output" placeholder="Select an endpoint and click Run Request to inspect the live response."
:::

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health & version |
| `GET` | `/api/items` | List roadmap items (`?status=planned&limit=20`) |
| `POST` | `/api/items` | Create a feature request or bug |
| `PATCH` | `/api/items/:id` | Update votes, priority, status, milestone, or comments |
| `DELETE` | `/api/items/:id` | Remove an item |
| `GET` | `/api/changelog` | Latest shipped releases |
| `GET` | `/api/feed` | JSON Feed 1.1 of releases & shipped items |
:::
:::
