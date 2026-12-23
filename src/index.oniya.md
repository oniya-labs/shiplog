---
title: ShipLog — Changelog & Feature Voting
palette: blue
theme: light
---
# ShipLog
Changelog, roadmap & feature voting — built with Oniya Markdown UI + Markdown API. Runs 100% offline in your browser or on Cloudflare Workers, Deno & Node.

:::grid-3
:::stat label="Storage" value="CacheStorage" badge="Offline-First" variant="success"
:::stat label="API Runtime" value="api.js" badge="fetch(request)" variant="accent"
:::stat label="Client SDK" value="client.js" badge="Zero Deps" variant="success"
:::

:::sep

:::grid-2
:::collapse title="Submit Feature or Bug" open="true"
:::form action="/api/items" method="POST"
:::input name="title" label="Title" placeholder="e.g. Dark mode auto-sync" required="true"
:::input name="category" label="Category" placeholder="Feature, Bug, or DX" required="true"
:::button type="submit" variant="primary" label="Submit Request"
:::
:::

:::card title="Roadmap & Changelog"
Use the controls below to filter roadmap items, seed sample data, or upvote requests offline.
:::badge label="Offline PWA Ready" variant="success"
:::badge label="v0.5.3" variant="accent"
:::
:::
