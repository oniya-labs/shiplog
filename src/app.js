import localApi from "./api.js";
import { createClient } from "./client.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { type: "module" }).catch(() => {});
}

// Always route /api/* through localApi in-page so it works immediately and reliably
const origFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("/api/") || url.startsWith(location.origin + "/api/")) {
    return localApi.fetch(new Request(new URL(url, location.origin), init));
  }
  return origFetch(input, init);
};

const api = createClient();
const VOTED_KEY = "shiplog-voted-ids";
const NEXT_STATUS = { planned: "in-progress", "in-progress": "shipped", shipped: "planned" };
const STATUS_VARIANT = { planned: "accent", "in-progress": "warning", shipped: "success" };
const STATUS_LABEL = { planned: "Planned", "in-progress": "In Progress", shipped: "Shipped" };

let viewMode = "board"; // "board" (Kanban) | "list"
let currentFilter = "";
let searchQuery = "";
let sortBy = "votes";

const listEl = document.getElementById("items-list");
const changelogEl = document.getElementById("changelog-list");
const healthBadge = document.getElementById("api-health-badge");

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toast(msg, variant = "success") {
  window.Oniya?.toast?.(msg, { variant });
}

function getVoted() {
  try { return new Set(JSON.parse(localStorage.getItem(VOTED_KEY) || "[]")); } catch { return new Set(); }
}

function saveVoted(set) {
  try { localStorage.setItem(VOTED_KEY, JSON.stringify([...set])); } catch {}
}

function setStatValue(id, val) {
  const el = document.querySelector(`#${id} .on-stat-value`);
  if (el) el.textContent = String(val);
}

function setActiveFilterBtn(id) {
  for (const btnId of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) {
    const btn = document.getElementById(btnId);
    if (btn) btn.dataset.variant = btnId === id ? "primary" : "ghost";
  }
}

function updateStats(allItems) {
  setStatValue("stat-total", allItems.length);
  setStatValue("stat-planned", allItems.filter((i) => (i.status || "planned") === "planned").length);
  setStatValue("stat-progress", allItems.filter((i) => i.status === "in-progress").length);
  setStatValue("stat-shipped", allItems.filter((i) => i.status === "shipped").length);
}

function setViewMode(mode) {
  viewMode = mode;
  const boardBtn = document.getElementById("view-board");
  const listBtn = document.getElementById("view-list");
  if (boardBtn) boardBtn.dataset.variant = mode === "board" ? "primary" : "ghost";
  if (listBtn) listBtn.dataset.variant = mode === "list" ? "primary" : "ghost";
  for (const id of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) {
    const el = document.getElementById(id);
    if (el) el.hidden = mode === "board";
  }
}

function renderCard(it, voted, compact = false) {
  const status = it.status || "planned";
  const isVoted = voted.has(it.id);
  const nextStatus = NEXT_STATUS[status] || "planned";
  return `
    <div class="on-card on-stack on-gap-2" draggable="true" data-item-id="${escapeHtml(it.id)}" style="padding:0.8rem 0.9rem;cursor:grab">
      <div class="on-between on-wrap on-gap-2">
        <div class="on-row on-gap-2 on-wrap">
          <strong>${escapeHtml(it.title)}</strong>
          <span class="on-badge">${escapeHtml(it.category || "Feature")}</span>
          ${compact ? "" : `<span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || escapeHtml(status)}</span>`}
        </div>
        <div class="on-row on-gap-1">
          <button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${escapeHtml(it.id)}" data-votes="${Number(it.votes) || 0}" type="button" title="${isVoted ? "Remove vote" : "Upvote"}">▲ ${Number(it.votes) || 0}</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="${escapeHtml(it.id)}" data-status="${escapeHtml(status)}" type="button" title="Move to ${STATUS_LABEL[nextStatus]}">→</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-delete="${escapeHtml(it.id)}" type="button" aria-label="Delete">✕</button>
        </div>
      </div>
      ${it.description ? `<p class="on-text-xs on-muted" style="margin:0">${escapeHtml(it.description)}</p>` : ""}
    </div>
  `;
}

async function renderItems() {
  const allItems = await api.getItems().catch(() => []);
  updateStats(allItems);

  let items = allItems.slice();

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = items.filter((it) =>
      String(it.title || "").toLowerCase().includes(q) ||
      String(it.description || "").toLowerCase().includes(q) ||
      String(it.category || "").toLowerCase().includes(q)
    );
  }

  items.sort((a, b) =>
    sortBy === "newest"
      ? String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      : (Number(b.votes) || 0) - (Number(a.votes) || 0)
  );

  const voted = getVoted();

  if (viewMode === "board") {
    const cols = ["planned", "in-progress", "shipped"];
    listEl.innerHTML = `<div class="on-grid on-grid-1 on-md-grid-3 on-gap-4">${cols.map((col) => {
      const colItems = items.filter((it) => (it.status || "planned") === col);
      return `
        <div class="on-card on-stack on-gap-3" data-drop-status="${col}" style="background:var(--on-surface-muted);min-height:11rem;padding:0.85rem">
          <div class="on-between">
            <div class="on-row on-gap-2">
              <span class="on-badge" data-variant="${STATUS_VARIANT[col]}">${STATUS_LABEL[col]}</span>
            </div>
            <span class="on-badge">${colItems.length}</span>
          </div>
          <div class="on-stack on-gap-2">
            ${colItems.length
              ? colItems.map((it) => renderCard(it, voted, true)).join("")
              : '<p class="on-muted on-text-xs" style="margin:0.5rem 0">Drop cards here</p>'}
          </div>
        </div>
      `;
    }).join("")}</div>`;
    return;
  }

  if (currentFilter) {
    items = items.filter((it) => (it.status || "planned") === currentFilter);
  }

  if (!items.length) {
    listEl.innerHTML = `<p class="on-muted on-text-sm">${allItems.length ? "No requests match the current filter." : 'No items yet. Submit one above or click "Seed Roadmap".'}</p>`;
    return;
  }

  listEl.innerHTML = items.map((it) => renderCard(it, voted, false)).join("");
}

async function renderChangelog() {
  const logs = await api.getChangelog().catch(() => []);
  if (!logs.length) {
    changelogEl.innerHTML = '<p class="on-muted on-text-sm">No releases published yet.</p>';
    return;
  }
  changelogEl.innerHTML = logs.map((c) => `
    <div class="on-stack on-gap-1" style="padding:0.65rem 0;border-bottom:1px solid var(--on-border)">
      <div class="on-between on-wrap on-gap-2">
        <div class="on-row on-gap-2 on-wrap">
          <span class="on-badge" data-variant="success">${escapeHtml(c.version)}</span>
          <strong>${escapeHtml(c.title)}</strong>
        </div>
        <span class="on-text-xs on-muted">${escapeHtml(c.date)}</span>
      </div>
      ${c.notes ? `<p class="on-text-xs on-muted" style="margin:0">${escapeHtml(c.notes)}</p>` : ""}
    </div>
  `).join("");
}

async function checkHealth() {
  try {
    const h = await api.getHealth();
    if (healthBadge && h?.ok) {
      healthBadge.textContent = `API: Online (${h.version})`;
      healthBadge.dataset.variant = "success";
    }
  } catch {
    if (healthBadge) {
      healthBadge.textContent = "API: Offline";
      healthBadge.dataset.variant = "danger";
    }
  }
}

document.querySelector('form[action="/api/items"]')?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const title = String(fd.get("title") || "").trim();
  const category = String(fd.get("category") || "Feature").trim();
  const description = String(fd.get("description") || "").trim();
  if (!title) return;
  const created = await api.createItems({
    title,
    category,
    description,
    status: "planned",
    votes: 1,
    createdAt: new Date().toISOString(),
  });
  const voted = getVoted();
  if (created?.id) voted.add(created.id);
  saveVoted(voted);
  e.target.reset();
  toast("Request submitted!");
  await renderItems();
});

listEl?.addEventListener("click", async (e) => {
  const up = e.target.closest("[data-upvote]");
  if (up) {
    const id = up.dataset.upvote;
    const voted = getVoted();
    const cur = Number(up.dataset.votes || 0);
    const nextVotes = voted.has(id) ? Math.max(0, cur - 1) : cur + 1;
    if (voted.has(id)) voted.delete(id);
    else voted.add(id);
    saveVoted(voted);
    await api.updateItemsById(id, { votes: nextVotes });
    return renderItems();
  }
  const tog = e.target.closest("[data-toggle]");
  if (tog) {
    const next = NEXT_STATUS[tog.dataset.status] || "planned";
    await api.updateItemsById(tog.dataset.toggle, { status: next });
    toast(`Moved to ${STATUS_LABEL[next]}`);
    return renderItems();
  }
  const del = e.target.closest("[data-delete]");
  if (del) {
    await api.deleteItemsById(del.dataset.delete);
    toast("Request removed");
    return renderItems();
  }
});

// Drag & drop between Kanban columns
let dragId = null;
listEl?.addEventListener("dragstart", (e) => {
  const card = e.target.closest("[data-item-id]");
  if (!card) return;
  dragId = card.dataset.itemId;
  e.dataTransfer?.setData("text/plain", dragId);
});
listEl?.addEventListener("dragover", (e) => {
  const col = e.target.closest("[data-drop-status]");
  if (!col) return;
  e.preventDefault();
  col.style.outline = "2px dashed var(--on-accent)";
});
listEl?.addEventListener("dragleave", (e) => {
  const col = e.target.closest("[data-drop-status]");
  if (col) col.style.outline = "";
});
listEl?.addEventListener("drop", async (e) => {
  const col = e.target.closest("[data-drop-status]");
  if (!col) return;
  e.preventDefault();
  col.style.outline = "";
  const id = dragId || e.dataTransfer?.getData("text/plain");
  dragId = null;
  if (!id) return;
  const next = col.dataset.dropStatus;
  await api.updateItemsById(id, { status: next });
  toast(`Moved to ${STATUS_LABEL[next] || next}`);
  renderItems();
});

document.getElementById("view-board")?.addEventListener("click", () => { setViewMode("board"); renderItems(); });
document.getElementById("view-list")?.addEventListener("click", () => { setViewMode("list"); renderItems(); });
document.getElementById("filter-all")?.addEventListener("click", () => { currentFilter = ""; setActiveFilterBtn("filter-all"); renderItems(); });
document.getElementById("filter-planned")?.addEventListener("click", () => { currentFilter = "planned"; setActiveFilterBtn("filter-planned"); renderItems(); });
document.getElementById("filter-progress")?.addEventListener("click", () => { currentFilter = "in-progress"; setActiveFilterBtn("filter-progress"); renderItems(); });
document.getElementById("filter-shipped")?.addEventListener("click", () => { currentFilter = "shipped"; setActiveFilterBtn("filter-shipped"); renderItems(); });

document.getElementById("search-input")?.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderItems();
});

document.getElementById("sort-select")?.addEventListener("change", (e) => {
  sortBy = e.target.value;
  renderItems();
});

document.getElementById("seed-btn")?.addEventListener("click", async () => {
  const now = Date.now();
  await api.createItems({ title: "Offline-first Mobile PWA Sync", category: "Feature", description: "Background Service Worker sync with CacheStorage persistence.", status: "shipped", votes: 24, createdAt: new Date(now - 3000).toISOString() });
  await api.createItems({ title: "Typed client.js SDK from Markdown", category: "DX", description: "Auto-generate zero-dep ESM client & OpenAPI 3.1 from api.oniya.md.", status: "in-progress", votes: 18, createdAt: new Date(now - 2000).toISOString() });
  await api.createItems({ title: "GitHub Webhook Release Importer", category: "Feature", description: "Automatically append tagged GitHub releases to /api/changelog.", status: "planned", votes: 12, createdAt: new Date(now - 1000).toISOString() });
  await api.createItems({ title: "Keyboard Shortcuts & Command Palette", category: "Performance", description: "Press / to search roadmap items and N to submit a request.", status: "planned", votes: 7, createdAt: new Date(now).toISOString() });
  toast("Seeded 4 roadmap items!");
  await renderItems();
});

document.getElementById("export-btn")?.addEventListener("click", async () => {
  const items = await api.getItems().catch(() => []);
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "shiplog-roadmap.json";
  a.click();
  URL.revokeObjectURL(a.href);
  toast(`Exported ${items.length} items`);
});

document.getElementById("clear-btn")?.addEventListener("click", async () => {
  const items = await api.getItems().catch(() => []);
  for (const it of items) await api.deleteItemsById(it.id);
  saveVoted(new Set());
  toast("Cleared all roadmap items");
  await renderItems();
});

setViewMode("board");
checkHealth();
renderItems();
renderChangelog();
