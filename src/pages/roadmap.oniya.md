---
title: Roadmap — ShipLog
---
# Product Roadmap
Prioritize customer requests, drag cards across delivery stages, and click any card to edit specifications or post updates.

:::grid-4
:::stat id="stat-total" label="Total Requests" value="0" badge="0 votes" variant="accent"
:::stat id="stat-planned" label="Planned" value="0"
:::stat id="stat-progress" label="In Progress" value="0" variant="warning"
:::stat id="stat-shipped" label="Shipped" value="0" variant="success"
:::

:::progress id="delivery-progress" label="Cycle Delivery Progress" value="0" max="100"

:::card id="roadmap-card"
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
:::select id="milestone-filter" name="mileFilter" options="all:All Milestones,Q1 2026,Q2 2026,Backlog"
:::select id="sort-select" name="sort" options="votes:Most Voted,priority:Priority,newest:Newest"
:::
:::
:::mount id="items-list" placeholder="Loading roadmap..."
:::
