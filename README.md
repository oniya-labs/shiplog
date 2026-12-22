# ShipLog — Oniya Markdown UI + Markdown API Showcase

A real-world **Changelog, Roadmap & Feature Voting** micro-SaaS built with **Oniya Core v0.5.3** (`src/index.oniya.md` + `src/api.oniya.md`) with zero build tools.

## Features
- **Markdown UI (`src/index.oniya.md`)**: Hero, KPI stats, submission form, filterable roadmap, and changelog.
- **Markdown API (`src/api.oniya.md`)**:
  - Frontmatter defaults (`base: /api`, `persist: true`, `rate: 60`)
  - npm package via `unpkg` (`nanoid@5`, zero `npm install`)
  - Full CRUD + query filtering (`?status=planned&limit=20`) + `CacheStorage` persistence
- **Auto-Generated `client.js` & `openapi.json`**: Zero-dependency typed ESM client + OpenAPI 3.1 spec.
- **Offline-First Mobile PWA**: `sw.js` routes `/api/*` directly to `api.js`.

## Build & Run
```bash
# With Node (uses @oniya-labs/ui):
node scripts/build.mjs
node --test test/api.test.mjs

# Or with Oniya CLI:
oniya watch ./src -o ./dist
oniya pwa ./dist --name "ShipLog"
```
