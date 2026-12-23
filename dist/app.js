import localApi from "./api.js";
import { createClient } from "./client.js";
import routes from "./routes.js";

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
const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const PRIORITY_VARIANT = { critical: "danger", high: "warning", medium: "accent", low: "" };
const PRIORITY_LABEL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

let viewMode = "board"; // "board" | "list"
let currentFilter = "";
let categoryFilter = "all";
let priorityFilter = "all";
let searchQuery = "";
let sortBy = "votes";
let activeItemId = null;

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

function setStatValue(id, val, badgeText) {
  const el = document.querySelector(`#${id} .on-stat-value`);
  if (el) el.textContent = String(val);
  if (badgeText !== undefined) {
    const b = document.querySelector(`#${id} .on-badge`);
    if (b) b.textContent = badgeText;
  }
}

function setActiveFilterBtn(id) {
  for (const btnId of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) {
    const btn = document.getElementById(btnId);
    if (btn) btn.dataset.variant = btnId === id ? "primary" : "ghost";
  }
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

function updateStats(allItems) {
  const total = allItems.length;
  const planned = allItems.filter((i) => (i.status || "planned") === "planned").length;
  const inProg = allItems.filter((i) => i.status === "in-progress").length;
  const shipped = allItems.filter((i) => i.status === "shipped").length;
  const totalVotes = allItems.reduce((sum, i) => sum + (Number(i.votes) || 0), 0);

  setStatValue("stat-total", total, `${totalVotes} votes`);
  setStatValue("stat-planned", planned);
  setStatValue("stat-progress", inProg);
  setStatValue("stat-shipped", shipped);

  const pct = total ? Math.round((shipped / total) * 100) : 0;
  const progWrap = document.getElementById("delivery-progress");
  if (progWrap) {
    const bar = progWrap.querySelector("progress");
    const lbl = progWrap.querySelector(".on-mono");
    if (bar) bar.value = pct;
    if (lbl) lbl.textContent = `${pct}% (${shipped}/${total} shipped)`;
  }
}

function renderCard(it, voted, compact = false) {
  const status = it.status || "planned";
  const pri = it.priority || "medium";
  const isVoted = voted.has(it.id);
  const nextStatus = NEXT_STATUS[status] || "planned";
  const commentsCount = Array.isArray(it.comments) ? it.comments.length : 0;
  return `
    <div class="on-card on-stack on-gap-2" draggable="true" data-item-id="${escapeHtml(it.id)}" style="padding:0.85rem 0.95rem;cursor:grab">
      <div class="on-between on-wrap on-gap-2">
        <button type="button" data-inspect="${escapeHtml(it.id)}" style="background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit;font:inherit;font-weight:600">
          ${escapeHtml(it.title)}
        </button>
        <div class="on-row on-gap-1">
          <button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${escapeHtml(it.id)}" data-votes="${Number(it.votes) || 0}" type="button" title="${isVoted ? "Remove vote" : "Upvote"}">▲ ${Number(it.votes) || 0}</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="${escapeHtml(it.id)}" data-status="${escapeHtml(status)}" type="button" title="Move to ${STATUS_LABEL[nextStatus]}">→</button>
        </div>
      </div>
      ${it.description ? `<p class="on-text-xs on-muted" style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${escapeHtml(it.description)}</p>` : ""}
      <div class="on-between on-wrap on-gap-1">
        <div class="on-row on-gap-1 on-wrap">
          <span class="on-badge">${escapeHtml(it.category || "Feature")}</span>
          <span class="on-badge" ${PRIORITY_VARIANT[pri] ? `data-variant="${PRIORITY_VARIANT[pri]}"` : ""}>${PRIORITY_LABEL[pri] || "Medium"}</span>
          ${it.milestone ? `<span class="on-badge">${escapeHtml(it.milestone)}</span>` : ""}
          ${compact ? "" : `<span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || escapeHtml(status)}</span>`}
        </div>
        <div class="on-row on-gap-1">
          ${commentsCount ? `<span class="on-text-xs on-muted">💬 ${commentsCount}</span>` : ""}
          <button class="on-btn" data-size="sm" data-variant="ghost" data-inspect="${escapeHtml(it.id)}" type="button">Details</button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-delete="${escapeHtml(it.id)}" type="button" aria-label="Delete">✕</button>
        </div>
      </div>
    </div>
  `;
}

async function renderItems() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;

  const allItems = await api.getItems().catch(() => []);
  updateStats(allItems);

  let items = allItems.slice();
  if (categoryFilter !== "all") items = items.filter((it) => (it.category || "Feature") === categoryFilter);
  if (priorityFilter !== "all") items = items.filter((it) => (it.priority || "medium") === priorityFilter);
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = items.filter((it) =>
      String(it.title || "").toLowerCase().includes(q) ||
      String(it.description || "").toLowerCase().includes(q) ||
      String(it.category || "").toLowerCase().includes(q) ||
      String(it.milestone || "").toLowerCase().includes(q)
    );
  }

  items.sort((a, b) => {
    if (sortBy === "newest") return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    if (sortBy === "priority") {
      const diff = (PRIORITY_RANK[b.priority || "medium"] || 0) - (PRIORITY_RANK[a.priority || "medium"] || 0);
      return diff || (Number(b.votes) || 0) - (Number(a.votes) || 0);
    }
    return (Number(b.votes) || 0) - (Number(a.votes) || 0);
  });

  const voted = getVoted();

  if (viewMode === "board") {
    const cols = ["planned", "in-progress", "shipped"];
    listEl.innerHTML = `<div class="on-grid on-grid-1 on-md-grid-3 on-gap-4">${cols.map((col) => {
      const colItems = items.filter((it) => (it.status || "planned") === col);
      return `
        <div class="on-card on-stack on-gap-3" data-drop-status="${col}" style="background:var(--on-surface-muted);min-height:14rem;padding:0.9rem">
          <div class="on-between">
            <span class="on-badge" data-variant="${STATUS_VARIANT[col]}">${STATUS_LABEL[col]}</span>
            <span class="on-badge">${colItems.length}</span>
          </div>
          <div class="on-stack on-gap-2">
            ${colItems.length
              ? colItems.map((it) => renderCard(it, voted, true)).join("")
              : `<div class="on-empty" style="padding:1.25rem 0.75rem"><p class="on-muted on-text-xs" style="margin:0">${allItems.length ? "Drop cards here" : "No items yet"}</p></div>`}
          </div>
        </div>
      `;
    }).join("")}</div>`;
    if (!allItems.length) {
      listEl.insertAdjacentHTML("beforeend", '<div class="on-row on-gap-2" style="margin-top:0.75rem"><button class="on-btn" data-variant="primary" data-size="sm" id="empty-seed-btn" type="button">Load Sample Enterprise Roadmap</button><button class="on-btn" data-size="sm" id="empty-new-btn" type="button">+ New Request</button></div>');
      document.getElementById("empty-seed-btn")?.addEventListener("click", seedRoadmap);
      document.getElementById("empty-new-btn")?.addEventListener("click", openNewRequestModal);
    }
    return;
  }

  if (currentFilter) items = items.filter((it) => (it.status || "planned") === currentFilter);

  if (!items.length) {
    listEl.innerHTML = `
      <div class="on-empty">
        <p class="on-muted on-text-sm" style="margin:0">${allItems.length ? "No requests match the current filters." : "Your roadmap is empty."}</p>
        ${allItems.length ? "" : '<button class="on-btn" data-variant="primary" data-size="sm" id="empty-seed-btn" type="button" style="margin-top:0.5rem">Load Sample Enterprise Roadmap</button>'}
      </div>
    `;
    document.getElementById("empty-seed-btn")?.addEventListener("click", seedRoadmap);
    return;
  }

  listEl.innerHTML = items.map((it) => renderCard(it, voted, false)).join("");
}

async function renderChangelog() {
  const changelogEl = document.getElementById("changelog-list");
  if (!changelogEl) return;

  const [logs, items] = await Promise.all([
    api.getChangelog().catch(() => []),
    api.getItems().catch(() => []),
  ]);
  const shippedItems = items
    .filter((i) => i.status === "shipped")
    .map((i) => ({
      version: i.milestone || "Shipped",
      title: i.title,
      notes: i.description || `${i.category || "Feature"} · ▲ ${i.votes || 0} votes`,
      date: (i.createdAt || "").slice(0, 10) || "Current cycle",
    }));

  const combined = [...shippedItems, ...logs];
  if (!combined.length) {
    changelogEl.innerHTML = '<p class="on-muted on-text-sm">No releases published yet.</p>';
    return;
  }
  changelogEl.innerHTML = combined.map((c) => `
    <div class="on-stack on-gap-1" style="padding:0.7rem 0;border-bottom:1px solid var(--on-border)">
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
  const healthBadge = document.getElementById("api-health-badge");
  if (!healthBadge) return;
  try {
    const h = await api.getHealth();
    if (h?.ok) {
      healthBadge.textContent = `API: Online (${h.version})`;
      healthBadge.dataset.variant = "success";
    }
  } catch {
    healthBadge.textContent = "API: Offline";
    healthBadge.dataset.variant = "danger";
  }
}

// Modal 1: New Request Modal (<dialog class="on-dialog">)
function ensureNewRequestModal() {
  let dlg = document.getElementById("new-request-modal");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "new-request-modal";
  dlg.className = "on-dialog";
  dlg.style.maxWidth = "34rem";
  dlg.style.width = "calc(100vw - 2rem)";
  dlg.innerHTML = `
    <form id="new-request-form" class="on-stack on-gap-3">
      <div class="on-between">
        <strong class="on-text-lg">New Roadmap Request</strong>
        <button id="new-modal-close" class="on-btn" data-size="sm" data-variant="ghost" type="button">✕</button>
      </div>
      <div class="on-field"><label class="on-label" for="n-title">Title</label><input id="n-title" name="title" class="on-input" placeholder="e.g. SSO / SAML enterprise login" required /></div>
      <div class="on-grid on-grid-3 on-gap-2">
        <div class="on-field"><label class="on-label" for="n-cat">Category</label><select id="n-cat" name="category" class="on-select"><option>Feature</option><option>Bug</option><option>DX</option><option>Performance</option><option>Security</option></select></div>
        <div class="on-field"><label class="on-label" for="n-pri">Priority</label><select id="n-pri" name="priority" class="on-select"><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></div>
        <div class="on-field"><label class="on-label" for="n-mile">Milestone</label><select id="n-mile" name="milestone" class="on-select"><option>Q1 2026</option><option>Q2 2026</option><option>Backlog</option></select></div>
      </div>
      <div class="on-field"><label class="on-label" for="n-desc">Specification / Impact</label><textarea id="n-desc" name="description" class="on-textarea" rows="3" placeholder="Describe customer impact or acceptance criteria..."></textarea></div>
      <div class="on-between">
        <span class="on-text-xs on-muted">Shortcut: press N anywhere</span>
        <button class="on-btn" data-variant="primary" data-size="sm" type="submit">Submit Request</button>
      </div>
    </form>
  `;
  document.body.appendChild(dlg);
  dlg.querySelector("#new-modal-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector("#new-request-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) return;
    const created = await api.createItems({
      title,
      category: String(fd.get("category") || "Feature"),
      priority: String(fd.get("priority") || "medium"),
      milestone: String(fd.get("milestone") || "Q1 2026"),
      description: String(fd.get("description") || "").trim(),
      status: "planned",
      votes: 1,
      createdAt: new Date().toISOString(),
    });
    const voted = getVoted();
    if (created?.id) voted.add(created.id);
    saveVoted(voted);
    e.target.reset();
    dlg.close();
    toast("Request submitted!");
    await Promise.all([renderItems(), renderChangelog()]);
  });
  return dlg;
}

function openNewRequestModal() {
  const dlg = ensureNewRequestModal();
  dlg.showModal();
  dlg.querySelector("#n-title")?.focus();
}

// Modal 2: Request Detail & Activity Modal (<dialog class="on-dialog">)
function ensureItemModal() {
  let dlg = document.getElementById("item-modal");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "item-modal";
  dlg.className = "on-dialog";
  dlg.style.maxWidth = "36rem";
  dlg.style.width = "calc(100vw - 2rem)";
  dlg.innerHTML = `
    <form id="modal-edit-form" class="on-stack on-gap-3">
      <div class="on-between">
        <strong class="on-text-lg">Request Details</strong>
        <button id="modal-close-btn" class="on-btn" data-size="sm" data-variant="ghost" type="button">✕</button>
      </div>
      <div class="on-field"><label class="on-label" for="m-title">Title</label><input id="m-title" class="on-input" required /></div>
      <div class="on-grid on-grid-2 on-gap-2">
        <div class="on-field"><label class="on-label" for="m-cat">Category</label><select id="m-cat" class="on-select"><option>Feature</option><option>Bug</option><option>DX</option><option>Performance</option><option>Security</option></select></div>
        <div class="on-field"><label class="on-label" for="m-pri">Priority</label><select id="m-pri" class="on-select"><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div>
        <div class="on-field"><label class="on-label" for="m-status">Status</label><select id="m-status" class="on-select"><option value="planned">Planned</option><option value="in-progress">In Progress</option><option value="shipped">Shipped</option></select></div>
        <div class="on-field"><label class="on-label" for="m-mile">Milestone</label><select id="m-mile" class="on-select"><option>Q1 2026</option><option>Q2 2026</option><option>Backlog</option></select></div>
      </div>
      <div class="on-field"><label class="on-label" for="m-desc">Specification / Impact</label><textarea id="m-desc" class="on-textarea" rows="3"></textarea></div>
      <div class="on-between">
        <span id="m-meta" class="on-text-xs on-muted"></span>
        <button class="on-btn" data-variant="primary" data-size="sm" type="submit">Save Changes</button>
      </div>
    </form>
    <hr class="on-sep" style="margin:1rem 0" />
    <div class="on-stack on-gap-2">
      <strong class="on-text-sm">Activity &amp; Updates</strong>
      <div id="m-comments" class="on-stack on-gap-2" style="max-height:10rem;overflow:auto"></div>
      <form id="modal-comment-form" class="on-row on-gap-2">
        <input id="m-comment-input" class="on-input" placeholder="Post a status update or comment..." style="flex:1" required />
        <button class="on-btn" data-size="sm" type="submit">Post</button>
      </form>
    </div>
  `;
  document.body.appendChild(dlg);
  dlg.querySelector("#modal-close-btn").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector("#modal-edit-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    await api.updateItemsById(activeItemId, {
      title: dlg.querySelector("#m-title").value.trim(),
      category: dlg.querySelector("#m-cat").value,
      priority: dlg.querySelector("#m-pri").value,
      status: dlg.querySelector("#m-status").value,
      milestone: dlg.querySelector("#m-mile").value,
      description: dlg.querySelector("#m-desc").value.trim(),
    });
    toast("Request updated");
    dlg.close();
    await Promise.all([renderItems(), renderChangelog()]);
  });
  dlg.querySelector("#modal-comment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    const inp = dlg.querySelector("#m-comment-input");
    const text = inp.value.trim();
    if (!text) return;
    const item = await api.getItemsById(activeItemId);
    const comments = Array.isArray(item.comments) ? item.comments.slice() : [];
    comments.push({ text, createdAt: new Date().toISOString() });
    await api.updateItemsById(activeItemId, { comments });
    inp.value = "";
    renderModalComments(comments);
    renderItems();
  });
  return dlg;
}

function renderModalComments(comments) {
  const el = document.getElementById("m-comments");
  if (!el) return;
  if (!comments?.length) {
    el.innerHTML = '<p class="on-text-xs on-muted" style="margin:0">No updates yet.</p>';
    return;
  }
  el.innerHTML = comments.map((c) => `
    <div class="on-card" style="padding:0.5rem 0.7rem">
      <p class="on-text-xs" style="margin:0">${escapeHtml(c.text)}</p>
      <span class="on-text-xs on-muted">${escapeHtml((c.createdAt || "").replace("T", " ").slice(0, 16))}</span>
    </div>
  `).join("");
}

async function openItemModal(id) {
  const item = await api.getItemsById(id).catch(() => null);
  if (!item) return;
  activeItemId = id;
  const dlg = ensureItemModal();
  dlg.querySelector("#m-title").value = item.title || "";
  dlg.querySelector("#m-cat").value = item.category || "Feature";
  dlg.querySelector("#m-pri").value = item.priority || "medium";
  dlg.querySelector("#m-status").value = item.status || "planned";
  dlg.querySelector("#m-mile").value = item.milestone || "Q1 2026";
  dlg.querySelector("#m-desc").value = item.description || "";
  dlg.querySelector("#m-meta").textContent = `ID: ${item.id} · ▲ ${item.votes || 0} votes`;
  renderModalComments(item.comments || []);
  dlg.showModal();
}

async function seedRoadmap() {
  const now = Date.now();
  await api.createItems({ title: "SAML 2.0 & OIDC Enterprise SSO", category: "Security", priority: "critical", milestone: "Q1 2026", description: "Role-based access control, SCIM provisioning, and Okta/Azure AD integration.", status: "in-progress", votes: 42, createdAt: new Date(now - 5000).toISOString(), comments: [{ text: "Okta metadata parser completed in staging.", createdAt: new Date(now - 1000).toISOString() }] });
  await api.createItems({ title: "Offline-first Mobile PWA Sync", category: "Feature", priority: "high", milestone: "Q1 2026", description: "Background Service Worker sync with CacheStorage persistence and zero-backend routing.", status: "shipped", votes: 31, createdAt: new Date(now - 4000).toISOString() });
  await api.createItems({ title: "Typed client.js & OpenAPI 3.1 Generator", category: "DX", priority: "high", milestone: "Q1 2026", description: "Compile api.oniya.md directly into zero-dep ESM client & OpenAPI spec.", status: "in-progress", votes: 24, createdAt: new Date(now - 3000).toISOString() });
  await api.createItems({ title: "GitHub Webhook Release Importer", category: "Feature", priority: "medium", milestone: "Q2 2026", description: "Automatically publish tagged GitHub releases to /api/changelog.", status: "planned", votes: 15, createdAt: new Date(now - 2000).toISOString() });
  await api.createItems({ title: "Audit Log Retention & CSV Export", category: "Security", priority: "medium", milestone: "Q2 2026", description: "Immutable 90-day audit trail for workspace status changes and votes.", status: "planned", votes: 9, createdAt: new Date(now - 1000).toISOString() });
  toast("Seeded 5 enterprise roadmap items!");
  await Promise.all([renderItems(), renderChangelog()]);
}

function bindRoadmapView() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;

  listEl.addEventListener("click", async (e) => {
    const ins = e.target.closest("[data-inspect]");
    if (ins) return openItemModal(ins.dataset.inspect);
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

  let dragId = null;
  listEl.addEventListener("dragstart", (e) => {
    const card = e.target.closest("[data-item-id]");
    if (!card) return;
    dragId = card.dataset.itemId;
    e.dataTransfer?.setData("text/plain", dragId);
  });
  listEl.addEventListener("dragover", (e) => {
    const col = e.target.closest("[data-drop-status]");
    if (!col) return;
    e.preventDefault();
    col.style.outline = "2px dashed var(--on-accent)";
  });
  listEl.addEventListener("dragleave", (e) => {
    const col = e.target.closest("[data-drop-status]");
    if (col) col.style.outline = "";
  });
  listEl.addEventListener("drop", async (e) => {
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

  const searchInp = document.getElementById("search-input");
  if (searchInp) { searchInp.value = searchQuery; searchInp.addEventListener("input", (e) => { searchQuery = e.target.value.trim(); renderItems(); }); }
  const catSel = document.getElementById("category-filter");
  if (catSel) { catSel.value = categoryFilter; catSel.addEventListener("change", (e) => { categoryFilter = e.target.value; renderItems(); }); }
  const priSel = document.getElementById("priority-filter");
  if (priSel) { priSel.value = priorityFilter; priSel.addEventListener("change", (e) => { priorityFilter = e.target.value; renderItems(); }); }
  const sortSel = document.getElementById("sort-select");
  if (sortSel) { sortSel.value = sortBy; sortSel.addEventListener("change", (e) => { sortBy = e.target.value; renderItems(); }); }

  setViewMode(viewMode);
  renderItems();
}

function bindApiView() {
  checkHealth();
  document.getElementById("seed-btn")?.addEventListener("click", seedRoadmap);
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
  document.getElementById("import-btn")?.addEventListener("click", () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json";
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data)) throw new Error("Expected JSON array");
        let count = 0;
        for (const it of data) {
          if (it?.title) { await api.createItems({ ...it, id: undefined }); count++; }
        }
        toast(`Imported ${count} items`);
      } catch (err) {
        toast(`Import failed: ${err.message}`, "danger");
      }
    };
    inp.click();
  });
  document.getElementById("clear-btn")?.addEventListener("click", async () => {
    const items = await api.getItems().catch(() => []);
    for (const it of items) await api.deleteItemsById(it.id);
    saveVoted(new Set());
    toast("Cleared all roadmap items");
  });
}

// Wire header modal trigger & keyboard shortcuts
document.getElementById("open-new-modal-btn")?.addEventListener("click", openNewRequestModal);
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") {
    e.preventDefault();
    document.getElementById("search-input")?.focus();
  } else if (e.key.toLowerCase() === "n") {
    e.preventDefault();
    openNewRequestModal();
  } else if (e.key.toLowerCase() === "b") {
    setViewMode("board");
    renderItems();
  } else if (e.key.toLowerCase() === "l") {
    setViewMode("list");
    renderItems();
  }
});

// Start OniyaRouter across compiled .oniya.md pages
function startRouter() {
  const router = window.OniyaRouter;
  const view = document.getElementById("router-view");
  if (!router || !view) return setTimeout(startRouter, 20);
  for (const [path, page] of Object.entries(routes)) {
    router.register(path, () => {
      document.title = page.title;
      return page.html;
    });
  }
  window.addEventListener("oniya:route", (e) => {
    const p = e.detail?.path || "/";
    if (p === "/") bindRoadmapView();
    else if (p === "/changelog") renderChangelog();
    else if (p === "/api") bindApiView();
  });
  router.start({
    view,
    mode: "hash",
    transition: "fade",
    notFound: () => {
      document.title = routes["/"].title;
      return routes["/"].html;
    },
  });
}

startRouter();
