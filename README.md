# ShipLog — Oniya Markdown UI + Markdown API

A production-grade **Changelog, Roadmap & Feature Voting** app built **100% with Oniya Markdown UI + Markdown API** (`src/index.oniya.md`, `src/pages/*.oniya.md`, and `src/api.oniya.md`) with zero frontend framework dependencies.

## Quick Start

Requires **Node.js 18+** (and optionally the **Oniya CLI**).

```bash
git clone https://github.com/oniya-labs/shiplog.git
cd shiplog
npm install

# Run with Oniya CLI:
oniya db check && oniya dev --port 4173

# Or run directly with npm:
npm run dev
```

Open **`http://127.0.0.1:4173/`** — pre-populated out of the box with 8 sample roadmap items across `Planned`, `In Progress`, and `Shipped`.

> `dist/` is also committed in the repository, so you can run `npm start` or `npm test` without building first.

## Commands

```bash
oniya dev --port 4173  # Build & start with Oniya CLI (loads .env)
oniya db check         # Inspect .env & verify Turso/SQLite DB config
npm run build          # Compile index.oniya.md, pages/*.oniya.md, api.oniya.md -> dist/
npm start              # Serve dist/ + /api/* on http://127.0.0.1:4173 (override with PORT=...)
npm run dev            # Build + start local server
npm test               # Run API + typed client CRUD, filtering & validation tests
```

## Features

- **Pure Markdown App Shell & Multi-Page Router (`src/index.oniya.md` + `oniya-router.js`):**
  - **Desktop:** Sticky `17rem` left sidebar with Workspace nav, Quick Views (`High & Critical`, `Q1 2026 Cycle`, `My Upvoted`), live `Q1 2026 Delivery` progress, 18 signature theme presets, Light/Dark toggle, and Compact Density switch.
  - **Mobile (`<= 900px`):** Compact sticky header with overlay drawer, native `.on-tabbar` bottom navigation, and `.on-fab` quick-create button.
- **6 Compiled Markdown Pages (`src/pages/`):**
  - `roadmap.oniya.md` (`#/`) — KPI strip, cycle delivery bar, 3-column drag-and-drop Kanban board, Table List view, search (`/`), category/priority/milestone filters, and sort.
  - `issue.oniya.md` (`#/issue/<id>`) — Dedicated issue detail page with `.on-breadcrumb`, 3-stage `.on-steps` workflow stepper, full spec/owner/requester editor, permalink copy, and activity updates.
  - `changelog.oniya.md` (`#/changelog`) — Release timeline synced with shipped roadmap items + JSON Feed & CSV export.
  - `release.oniya.md` (`#/release/<version>`) — Dedicated release detail page with notes and shipped items.
  - `insights.oniya.md` (`#/insights`) — Category/priority distribution bars & top-voted leaderboard.
  - `api.oniya.md` (`#/api`) — Seed, Import/Export JSON, Export CSV, JSON Feed 1.1, Clear All, and endpoint table.
  - `modals.oniya.md` — `:::dialog` modals for **New Request** (`N`) and **Quick Edit**.
- **Markdown API (`src/api.oniya.md`):** Compiles to universal `dist/api.js` (`fetch(request)`), typed `dist/client.js`, `dist/openapi.json`, and `GET /api/feed` (JSON Feed 1.1) with `CacheStorage` persistence and Service Worker (`dist/sw.js`).

## Database Mode (Turso + Local SQLite)

ShipLog runs in **Database Mode** by default via `@oniya-labs/ui/db`:

- **Turso (libSQL Cloud, zero dependencies):** Copy `.env.example` to `.env` and set your credentials, then run `npm start`:

```bash
cp .env.example .env
# Edit .env with TURSO_DATABASE_URL and TURSO_AUTH_TOKEN
npm start
```

- **Zero-config Local SQLite:** If `TURSO_DATABASE_URL` is not set, `npm start` automatically persists to a local `oniya.db` SQLite file (Node 22+ built-in).
- **Static Offline Fallback:** When deployed statically (e.g. GitHub Pages) with no API server, the browser automatically falls back to `CacheStorage`.

Other supported `@oniya-labs/ui/db` drivers:

```bash
# MongoDB Atlas (Node: npm install mongodb; Deno/Edge: auto unpkg/npm:)
MONGODB_URI="mongodb+srv://user:pass@cluster.mongodb.net/shiplog" npm start

# PostgreSQL / Neon (Neon HTTP zero-dep via DATABASE_URL/NEON_HTTP_URL, or npm install pg)
DATABASE_URL="postgres://..." npm start
```
