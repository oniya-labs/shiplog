---
title: ShipLog — Changelog, Roadmap & Feature Voting
preset: minimal
theme: light
---
:::shell
:::sidebar id="app-sidebar"
:::between
:::row
:::icon name="sparkles" size="1.25rem"
**ShipLog**
:::
:::row
:::badge id="sb-api-dot" label="Live" variant="success"
:::button id="mobile-menu-btn" variant="ghost" size="sm" icon="menu" label=""
:::
:::

:::drawer
:::button id="open-new-modal-btn" variant="primary" icon="plus" label="New Request"

### Workspace
:::nav label="Primary"
:::nav-item href="#/" link="/" icon="layers" label="Roadmap" badge-id="nav-count-roadmap" badge="0"
:::nav-item href="#/changelog" link="/changelog" icon="git-branch" label="Changelog" badge-id="nav-count-changelog" badge="3"
:::nav-item href="#/insights" link="/insights" icon="bar-chart" label="Insights" badge-id="nav-count-votes" badge="0"
:::nav-item href="#/api" link="/api" icon="code" label="API & Data" badge="v0.5.3"
:::

### Quick Views
:::nav label="Quick Views"
:::nav-item quick-view="urgent" icon="zap" label="High & Critical" badge-id="nav-count-urgent" badge="0" badge-variant="warning"
:::nav-item quick-view="q1" icon="calendar" label="Q1 2026 Cycle" badge-id="nav-count-q1" badge="0"
:::nav-item quick-view="voted" icon="star" label="My Upvoted" badge-id="nav-count-upvoted" badge="0"
:::nav-item quick-view="reset" icon="inbox" label="All Requests"
:::

:::card title="Q1 2026 Delivery" desc="Target: Mar 31, 2026"
:::progress id="sb-cycle-progress" label="Progress" value="0" max="100"
:::

:::sep
:::row
:::preset-select id="preset-select"
:::theme-toggle label="Theme"
:::
:::switch id="density-toggle" name="density" label="Compact Density"
:::between
:::row
:::kbd key="/"
Search
:::kbd key="N"
New
:::
:::row
:::kbd key="O"
:::button size="sm" variant="ghost" href="./openapi.json" label="OpenAPI"
:::
:::
:::
:::

:::router-view id="router-view"
:::

:::fab id="mobile-fab-btn" icon="plus" label="New Request"

:::tabbar label="Mobile Navigation"
:::tab href="#/" link="/" icon="layers" label="Roadmap"
:::tab href="#/changelog" link="/changelog" icon="git-branch" label="Changelog"
:::tab href="#/insights" link="/insights" icon="bar-chart" label="Insights"
:::tab href="#/api" link="/api" icon="code" label="API"
:::
