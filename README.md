# ShipLog — Oniya Markdown UI + Markdown API

A production-grade **Changelog, Roadmap & Feature Voting** app built **100% with Oniya Markdown UI + Markdown API** (`src/pages/*.oniya.md` + `src/api.oniya.md`) with zero frontend framework dependencies.

## Quick Start (Standalone)

Requires **Node.js 18+**.

```bash
git clone https://github.com/oniya-labs/shiplog.git
cd shiplog
npm install
npm run dev
```

Open **`http://127.0.0.1:4173/`**.

> Note: `dist/` is also pre-built in the repo, so you can run `npm start` immediately or `npm test` to verify the API & client lifecycle.

## Commands

```bash
npm run build   # Compile src/pages/*.oniya.md + src/api.oniya.md -> dist/
npm start       # Serve dist/ on http://127.0.0.1:4173
npm run dev     # Build + start local server
npm test        # Run API + typed client CRUD/filter/validation tests
```

## Architecture

- **Markdown Pages (`src/pages/`):**
  - `roadmap.oniya.md` (`#/`) — KPI strip, cycle delivery progress bar, 3-column drag-and-drop Kanban board, List view, search, category/priority/milestone filters
  - `changelog.oniya.md` (`#/changelog`) — Release timeline synced with shipped roadmap items
  - `insights.oniya.md` (`#/insights`) — Category/priority breakdown bars & top-voted leaderboard
  - `api.oniya.md` (`#/api`) — Workspace data controls (Seed, Export/Import JSON, Clear) & OpenAPI table
  - `modals.oniya.md` — New Request & Request Detail/Activity dialogs (`:::dialog`)
- **Markdown API (`src/api.oniya.md`):** Compiles to universal `dist/api.js` (`fetch(request)`), typed `dist/client.js`, and `dist/openapi.json` with `CacheStorage` persistence and Service Worker (`dist/sw.js`).
