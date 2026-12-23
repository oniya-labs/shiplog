---
title: ShipLog — Enterprise Changelog, Roadmap & Feature Voting
preset: minimal
theme: light
---
# ShipLog
Enterprise product roadmap, release changelog & feature voting — authored **100% in Oniya Markdown UI + Markdown API**. Local-first `CacheStorage` persistence with offline PWA sync.

:::grid-4
:::stat id="stat-total" label="Total Requests" value="0" badge="0 votes" variant="accent"
:::stat id="stat-planned" label="Planned" value="0"
:::stat id="stat-progress" label="In Progress" value="0" variant="warning"
:::stat id="stat-shipped" label="Shipped" value="0" variant="success"
:::

:::progress id="delivery-progress" label="Cycle Delivery Progress" value="0" max="100"

:::sep

:::grid-2
:::collapse id="submit-collapse" title="New Roadmap Request" open="true"
:::form action="/api/items" method="POST"
:::input name="title" label="Title" placeholder="e.g. SSO / SAML enterprise login" required="true"
:::grid-3
:::select name="category" label="Category" options="Feature,Bug,DX,Performance,Security"
:::select name="priority" label="Priority" options="medium:Medium,high:High,critical:Critical,low:Low"
:::select name="milestone" label="Milestone" options="Q1 2026,Q2 2026,Backlog"
:::
:::textarea name="description" label="Specification / Impact" placeholder="Describe customer impact, acceptance criteria, or reproduction steps..."
:::button type="submit" variant="primary" label="Submit Request"
:::
:::

:::card title="Workspace & Controls" desc="Keyboard shortcuts: / search · N new request · B board · L list"
:::row
:::badge id="api-health-badge" label="API: Checking..." variant="accent"
:::badge label="Offline PWA" variant="success"
:::badge label="v0.5.3"
:::
:::row
:::button id="seed-btn" size="sm" variant="primary" label="Seed Roadmap"
:::button id="export-btn" size="sm" variant="ghost" label="Export JSON"
:::button id="import-btn" size="sm" variant="ghost" label="Import JSON"
:::button id="clear-btn" size="sm" variant="ghost" label="Clear All"
:::button size="sm" variant="ghost" href="./openapi.json" label="OpenAPI 3.1"
:::
:::callout title="Zero-Backend Architecture" variant="accent"
Compiled purely from `index.oniya.md` + `api.oniya.md` into `api.js`, `client.js`, `openapi.json`, and `sw.js`. Click any card title to inspect details, edit priority/milestone, or post status updates.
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
:::input id="search-input" name="q" placeholder="Search (/)..."
:::select id="category-filter" name="catFilter" options="all:All Categories,Feature,Bug,DX,Performance,Security"
:::select id="priority-filter" name="priFilter" options="all:All Priorities,critical:Critical,high:High,medium:Medium,low:Low"
:::select id="sort-select" name="sort" options="votes:Most Voted,priority:Priority,newest:Newest"
:::
:::
:::mount id="items-list" placeholder="Loading roadmap..."
:::

:::collapse title="Release Changelog" open="true"
:::mount id="changelog-list" placeholder="Loading changelog..."
:::

:::collapse title="API Endpoints & OpenAPI"
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health & version |
| `GET` | `/api/items` | List roadmap items (`?status=planned&limit=20`) |
| `POST` | `/api/items` | Create a feature request or bug |
| `PATCH` | `/api/items/:id` | Update votes, priority, status, milestone, or comments |
| `DELETE` | `/api/items/:id` | Remove an item |
| `GET` | `/api/changelog` | Latest shipped releases |
:::
