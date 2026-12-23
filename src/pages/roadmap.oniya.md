---
title: Roadmap — ShipLog
---
# Product Roadmap
Track customer feature requests, engineering priorities, and cycle delivery across **Q1–Q2 2026**. Drag cards between stages, upvote priorities, or click any item to inspect specifications and post updates.

:::callout title="Active Cycle: Q1 2026 — Enterprise & Offline Core" variant="accent"
Target release: **Mar 31, 2026** · Focus: SAML/OIDC SSO, typed SDKs, and zero-backend PWA sync. Shortcuts: `/` search · `N` new request · `B` board · `L` list.
:::

:::grid-4
:::stat id="stat-total" label="Total Requests" value="0" badge="0 votes" variant="accent"
:::stat id="stat-planned" label="Planned" value="0" badge="Queued"
:::stat id="stat-progress" label="In Progress" value="0" badge="Active sprint" variant="warning"
:::stat id="stat-shipped" label="Shipped" value="0" badge="Released" variant="success"
:::

:::progress id="delivery-progress" label="Q1–Q2 Cycle Delivery" value="0" max="100"

:::card id="roadmap-card"
:::between
:::row
:::button id="view-board" size="sm" variant="primary" label="Kanban Board"
:::button id="view-list" size="sm" variant="ghost" label="Table List"
:::button id="filter-all" size="sm" variant="ghost" label="All"
:::button id="filter-planned" size="sm" variant="ghost" label="Planned"
:::button id="filter-progress" size="sm" variant="ghost" label="In Progress"
:::button id="filter-shipped" size="sm" variant="ghost" label="Shipped"
:::
:::row
:::input id="search-input" name="q" placeholder="Search title, ID, requester (/)..."
:::select id="category-filter" name="catFilter" options="all:All Categories,Feature,Bug,DX,Performance,Security"
:::select id="priority-filter" name="priFilter" options="all:All Priorities,critical:Critical,high:High,medium:Medium,low:Low"
:::select id="milestone-filter" name="mileFilter" options="all:All Milestones,Q1 2026,Q2 2026,Backlog"
:::select id="sort-select" name="sort" options="votes:Most Voted,priority:Priority,newest:Newest"
:::
:::
:::mount id="items-list" placeholder="Loading roadmap..."
:::
