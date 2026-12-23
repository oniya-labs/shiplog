---
title: ShipLog — Changelog, Roadmap & Feature Voting
preset: minimal
theme: light
---
# ShipLog
Production-grade changelog, roadmap & feature voting — authored **100% in Oniya Markdown UI + Markdown API**. Runs 100% offline in your browser or on Cloudflare Workers, Deno & Node.

:::grid-4
:::stat id="stat-total" label="Total Requests" value="0" badge="Live" variant="accent"
:::stat id="stat-planned" label="Planned" value="0"
:::stat id="stat-progress" label="In Progress" value="0"
:::stat id="stat-shipped" label="Shipped" value="0" variant="success"
:::

:::sep

:::grid-2
:::collapse title="Submit Feature or Bug" open="true"
:::form action="/api/items" method="POST"
:::input name="title" label="Title" placeholder="e.g. Dark mode auto-sync" required="true"
:::select name="category" label="Category" options="Feature,Bug,DX,Performance"
:::textarea name="description" label="Details" placeholder="Describe the problem, expected behavior, or impact..."
:::button type="submit" variant="primary" label="Submit Request"
:::
:::

:::card title="Workspace & API" desc="Manage local CacheStorage roadmap data or inspect the generated OpenAPI contract."
:::row
:::badge id="api-health-badge" label="API: Checking..." variant="accent"
:::badge label="Offline PWA" variant="success"
:::badge label="v0.5.3"
:::
:::row
:::button id="seed-btn" size="sm" label="Seed Roadmap"
:::button id="export-btn" size="sm" variant="ghost" label="Export JSON"
:::button id="clear-btn" size="sm" variant="ghost" label="Clear All"
:::button size="sm" variant="ghost" href="./openapi.json" label="OpenAPI 3.1"
:::
:::callout title="Zero-Backend Architecture" variant="accent"
Compiled from `index.oniya.md` + `api.oniya.md` into `api.js`, `client.js`, `openapi.json`, and `sw.js` with zero build-time framework lock-in.
:::
:::
:::

:::card title="Roadmap & Votes"
:::between
:::row
:::button id="view-board" size="sm" variant="primary" label="Kanban"
:::button id="view-list" size="sm" variant="ghost" label="List"
:::button id="filter-all" size="sm" variant="ghost" label="All"
:::button id="filter-planned" size="sm" variant="ghost" label="Planned"
:::button id="filter-progress" size="sm" variant="ghost" label="In Progress"
:::button id="filter-shipped" size="sm" variant="ghost" label="Shipped"
:::
:::row
:::input id="search-input" name="q" placeholder="Search requests..."
:::select id="sort-select" name="sort" options="votes:Most Voted,newest:Newest"
:::
:::
:::mount id="items-list" placeholder="Loading roadmap..."
:::

:::collapse title="Recent Changelog" open="true"
:::mount id="changelog-list" placeholder="Loading changelog..."
:::

:::collapse title="API Endpoints & OpenAPI"
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health & version |
| `GET` | `/api/items` | List roadmap items (`?status=planned&limit=20`) |
| `POST` | `/api/items` | Create a feature request or bug |
| `PATCH` | `/api/items/:id` | Upvote or update status |
| `DELETE` | `/api/items/:id` | Remove an item |
| `GET` | `/api/changelog` | Latest shipped releases |
:::
