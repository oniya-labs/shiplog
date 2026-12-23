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
const CLEARED_KEY = "shiplog-cleared";
const NEXT_STATUS = { planned: "in-progress", "in-progress": "shipped", shipped: "planned" };
const STATUS_VARIANT = { planned: "accent", "in-progress": "warning", shipped: "success" };
const STATUS_LABEL = { planned: "Planned", "in-progress": "In Progress", shipped: "Shipped" };
const STATUS_DESC = {
  planned: "Scoped & prioritized",
  "in-progress": "Active engineering",
  shipped: "Released to production",
};
const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const PRIORITY_VARIANT = { critical: "danger", high: "warning", medium: "accent", low: "" };
const PRIORITY_LABEL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

let viewMode = "board"; // "board" | "list"
let currentFilter = "";
let categoryFilter = "all";
let priorityFilter = "all";
let milestoneFilter = "all";
let quickView = ""; // "" | "urgent" | "voted"
let searchQuery = "";
let sortBy = "votes";
let activeItemId = null;
let pendingCreateStatus = "planned";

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

  // Update sidebar live counters & Q1 cycle widget
  const voted = getVoted();
  const q1Items = allItems.filter((i) => (i.milestone || "Q1 2026") === "Q1 2026");
  const q1Shipped = q1Items.filter((i) => i.status === "shipped").length;
  const q1Pct = q1Items.length ? Math.round((q1Shipped / q1Items.length) * 100) : 0;
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
  setText("nav-count-roadmap", total);
  setText("nav-count-changelog", 3 + shipped);
  setText("nav-count-votes", `${totalVotes} votes`);
  setText("nav-count-urgent", allItems.filter((i) => i.priority === "critical" || i.priority === "high").length);
  setText("nav-count-q1", q1Items.length);
  setText("nav-count-upvoted", allItems.filter((i) => voted.has(i.id)).length);
  const sbProg = document.getElementById("sb-cycle-progress");
  if (sbProg) {
    const bar = sbProg.querySelector("progress");
    const lbl = sbProg.querySelector(".on-mono");
    if (bar) bar.value = q1Pct;
    if (lbl) lbl.textContent = `${q1Pct}%`;
  }
}

function avatarInitials(name) {
  const parts = String(name || "IN").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase() || "IN";
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function exportCSV(onlyShipped = false) {
  let items = await api.getItems().catch(() => []);
  if (onlyShipped) items = items.filter((i) => i.status === "shipped");
  const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["Key", "Title", "Status", "Priority", "Category", "Milestone", "Requester", "Votes", "CreatedAt", "Description"].join(","),
    ...items.map((i) => [
      escCsv(i.key || i.id),
      escCsv(i.title),
      escCsv(i.status || "planned"),
      escCsv(i.priority || "medium"),
      escCsv(i.category || "Feature"),
      escCsv(i.milestone || "Q1 2026"),
      escCsv(i.requester || "Internal"),
      Number(i.votes) || 0,
      escCsv(i.createdAt || ""),
      escCsv(i.description || ""),
    ].join(",")),
  ];
  downloadBlob(onlyShipped ? "shiplog-shipped.csv" : "shiplog-roadmap.csv", rows.join("\n"), "text/csv;charset=utf-8");
  toast(`Exported ${items.length} rows to CSV`);
}

async function exportFeed() {
  const feed = await api.getFeed().catch(() => null);
  if (!feed) return toast("Could not generate JSON Feed", "danger");
  downloadBlob("shiplog-feed.json", JSON.stringify(feed, null, 2), "application/feed+json;charset=utf-8");
  toast(`Exported JSON Feed (${feed.items?.length || 0} entries)`);
}

function relativeTime(iso) {
  if (!iso) return "Just now";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function renderCard(it, voted, compact = false) {
  const status = it.status || "planned";
  const pri = it.priority || "medium";
  const isVoted = voted.has(it.id);
  const nextStatus = NEXT_STATUS[status] || "planned";
  const commentsCount = Array.isArray(it.comments) ? it.comments.length : 0;
  const key = it.key || `SHIP-${String(it.id || "0000").slice(-4).toUpperCase()}`;
  return `
    <div class="kb-card on-stack on-gap-2" draggable="true" data-item-id="${escapeHtml(it.id)}" data-open-issue="${escapeHtml(it.id)}">
      <div class="on-between on-gap-2">
        <div class="on-row on-gap-1 on-wrap">
          <span class="kb-key">${escapeHtml(key)}</span>
          <span class="on-badge" ${PRIORITY_VARIANT[pri] ? `data-variant="${PRIORITY_VARIANT[pri]}"` : ""}>${PRIORITY_LABEL[pri] || "Medium"}</span>
        </div>
        <button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${escapeHtml(it.id)}" data-votes="${Number(it.votes) || 0}" type="button" title="${isVoted ? "Remove vote" : "Upvote"}"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button>
      </div>
      <strong style="font-size:0.9375rem;line-height:1.35">${escapeHtml(it.title)}</strong>
      ${it.description ? `<p class="on-text-xs on-muted" style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.45">${escapeHtml(it.description)}</p>` : ""}
      <div class="on-between on-wrap on-gap-1" style="padding-top:0.25rem;border-top:1px solid var(--on-border)">
        <div class="on-row on-gap-1 on-wrap">
          <span class="on-badge">${escapeHtml(it.category || "Feature")}</span>
          ${it.milestone ? `<span class="on-badge">${escapeHtml(it.milestone)}</span>` : ""}
          ${compact ? "" : `<span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || escapeHtml(status)}</span>`}
        </div>
        <div class="on-row on-gap-1">
          ${it.requester ? `<span class="on-avatar" data-size="sm" title="${escapeHtml(it.requester)}">${escapeHtml(avatarInitials(it.requester))}</span>` : ""}
          ${commentsCount ? `<span class="on-row on-gap-1 on-text-xs on-muted"><i class="on-icon on-icon-file-text" aria-hidden="true"></i>${commentsCount}</span>` : ""}
          <button class="on-btn" data-size="sm" data-variant="ghost" data-inspect="${escapeHtml(it.id)}" type="button" title="Quick Edit Modal"><i class="on-icon on-icon-edit" aria-hidden="true"></i></button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="${escapeHtml(it.id)}" data-status="${escapeHtml(status)}" type="button" title="Move to ${STATUS_LABEL[nextStatus]}"><i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></button>
        </div>
      </div>
    </div>
  `;
}

async function ensureBootstrapped() {
  let items = await api.getItems().catch(() => []);
  if (!items.length && !localStorage.getItem(CLEARED_KEY)) {
    await seedRoadmap(true);
    items = await api.getItems().catch(() => []);
  }
  return items;
}

async function renderItems() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;

  const allItems = await ensureBootstrapped();
  updateStats(allItems);

  const voted = getVoted();
  let items = allItems.slice();
  if (quickView === "urgent") items = items.filter((it) => it.priority === "critical" || it.priority === "high");
  if (quickView === "voted") items = items.filter((it) => voted.has(it.id));
  if (categoryFilter !== "all") items = items.filter((it) => (it.category || "Feature") === categoryFilter);
  if (priorityFilter !== "all") items = items.filter((it) => (it.priority || "medium") === priorityFilter);
  if (milestoneFilter !== "all") items = items.filter((it) => (it.milestone || "Q1 2026") === milestoneFilter);
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = items.filter((it) =>
      String(it.title || "").toLowerCase().includes(q) ||
      String(it.key || it.id || "").toLowerCase().includes(q) ||
      String(it.requester || "").toLowerCase().includes(q) ||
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

  if (viewMode === "board") {
    const cols = ["planned", "in-progress", "shipped"];
    listEl.innerHTML = `<div class="on-grid on-grid-1 on-md-grid-3 on-gap-4">${cols.map((col) => {
      const colItems = items.filter((it) => (it.status || "planned") === col);
      return `
        <div class="kb-col" data-drop-status="${col}">
          <div class="on-between">
            <div class="on-stack" style="gap:0.1rem">
              <div class="on-row on-gap-2">
                <span class="kb-dot" data-status="${col}"></span>
                <strong class="on-text-sm">${STATUS_LABEL[col]}</strong>
                <span class="on-badge">${colItems.length}</span>
              </div>
              <span class="on-text-xs on-muted">${STATUS_DESC[col]}</span>
            </div>
            <button class="on-btn" data-size="sm" data-variant="ghost" data-add-status="${col}" type="button" title="Add to ${STATUS_LABEL[col]}"><i class="on-icon on-icon-plus" aria-hidden="true"></i></button>
          </div>
          <div class="on-stack on-gap-2">
            ${colItems.length
              ? colItems.map((it) => renderCard(it, voted, true)).join("")
              : `<div class="on-empty" style="padding:1.5rem 0.75rem"><p class="on-muted on-text-xs" style="margin:0">Drop cards here</p></div>`}
          </div>
        </div>
      `;
    }).join("")}</div>`;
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

  listEl.innerHTML = `
    <div class="on-table-wrap">
      <table class="on-table">
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Request</th>
            <th scope="col">Requester</th>
            <th scope="col">Stage</th>
            <th scope="col">Priority</th>
            <th scope="col">Milestone</th>
            <th scope="col">Votes</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((it) => {
            const status = it.status || "planned";
            const pri = it.priority || "medium";
            const isVoted = voted.has(it.id);
            const key = it.key || `SHIP-${String(it.id || "0000").slice(-4).toUpperCase()}`;
            return `
              <tr style="cursor:pointer" data-open-issue="${escapeHtml(it.id)}">
                <td><span class="kb-key">${escapeHtml(key)}</span></td>
                <td>
                  <strong>${escapeHtml(it.title)}</strong>
                  ${it.description ? `<div class="on-text-xs on-muted">${escapeHtml(it.description)}</div>` : ""}
                </td>
                <td class="on-text-xs on-muted">${escapeHtml(it.requester || "Internal")}</td>
                <td><span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || escapeHtml(status)}</span></td>
                <td><span class="on-badge" ${PRIORITY_VARIANT[pri] ? `data-variant="${PRIORITY_VARIANT[pri]}"` : ""}>${PRIORITY_LABEL[pri] || "Medium"}</span></td>
                <td class="on-text-xs">${escapeHtml(it.milestone || "Q1 2026")}</td>
                <td><button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${escapeHtml(it.id)}" data-votes="${Number(it.votes) || 0}" type="button"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

async function renderChangelog() {
  const changelogEl = document.getElementById("changelog-list");
  if (!changelogEl) return;

  const [logs, items] = await Promise.all([
    api.getChangelog().catch(() => []),
    ensureBootstrapped(),
  ]);
  updateStats(items);
  const shippedItems = items
    .filter((i) => i.status === "shipped")
    .map((i) => ({
      version: i.milestone || "Shipped",
      slug: encodeURIComponent(i.milestone || "Shipped"),
      title: i.title,
      notes: i.description || `${i.category || "Feature"} · ▲ ${i.votes || 0} votes`,
      date: (i.createdAt || "").slice(0, 10) || "Current cycle",
      issueId: i.id,
    }));

  const combined = [
    ...logs.map((l) => ({ ...l, slug: encodeURIComponent(l.version) })),
    ...shippedItems,
  ];
  if (!combined.length) {
    changelogEl.innerHTML = '<p class="on-muted on-text-sm">No releases published yet.</p>';
    return;
  }
  changelogEl.innerHTML = combined.map((c) => `
    <div class="on-stack on-gap-1" style="padding:0.85rem 0;border-bottom:1px solid var(--on-border)">
      <div class="on-between on-wrap on-gap-2">
        <div class="on-row on-gap-2 on-wrap">
          <span class="on-badge" data-variant="success">${escapeHtml(c.version)}</span>
          <a href="${c.issueId ? `#/issue/${escapeHtml(c.issueId)}` : `#/release/${c.slug}`}" data-on-link="${c.issueId ? `/issue/${escapeHtml(c.issueId)}` : `/release/${c.slug}`}" style="font-weight:600;color:inherit;text-decoration:none">${escapeHtml(c.title)}</a>
        </div>
        <div class="on-row on-gap-2">
          <span class="on-text-xs on-muted">${escapeHtml(c.date)}</span>
          <a class="on-btn" data-size="sm" data-variant="ghost" href="${c.issueId ? `#/issue/${escapeHtml(c.issueId)}` : `#/release/${c.slug}`}" data-on-link="${c.issueId ? `/issue/${escapeHtml(c.issueId)}` : `/release/${c.slug}`}">View Details <i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></a>
        </div>
      </div>
      ${c.notes ? `<p class="on-text-xs on-muted" style="margin:0">${escapeHtml(c.notes)}</p>` : ""}
    </div>
  `).join("");
  document.getElementById("changelog-feed-btn")?.addEventListener("click", exportFeed);
  document.getElementById("changelog-csv-btn")?.addEventListener("click", () => exportCSV(true));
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

// Modals compiled from src/pages/modals.oniya.md
let modalsBound = false;
function bindModals() {
  if (modalsBound) return;
  modalsBound = true;

  const newDlg = document.getElementById("new-request-modal");
  newDlg?.addEventListener("click", (e) => { if (e.target === newDlg) newDlg.close(); });
  document.getElementById("new-request-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) return;
    const created = await api.createItems({
      title,
      requester: String(fd.get("requester") || "Internal").trim(),
      category: String(fd.get("category") || "Feature"),
      priority: String(fd.get("priority") || "medium"),
      milestone: String(fd.get("milestone") || "Q1 2026"),
      description: String(fd.get("description") || "").trim(),
      status: pendingCreateStatus || "planned",
      votes: 1,
      createdAt: new Date().toISOString(),
    });
    pendingCreateStatus = "planned";
    const voted = getVoted();
    if (created?.id) voted.add(created.id);
    saveVoted(voted);
    e.target.reset();
    newDlg?.close();
    toast("Request submitted!");
    await Promise.all([renderItems(), renderChangelog()]);
  });

  const itemDlg = document.getElementById("item-modal");
  itemDlg?.addEventListener("click", (e) => { if (e.target === itemDlg) itemDlg.close(); });
  document.getElementById("modal-edit-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    await api.updateItemsById(activeItemId, {
      title: document.getElementById("m-title").value.trim(),
      requester: document.getElementById("m-requester").value.trim(),
      category: document.getElementById("m-cat").value,
      priority: document.getElementById("m-pri").value,
      status: document.getElementById("m-status").value,
      milestone: document.getElementById("m-mile").value,
      description: document.getElementById("m-desc").value.trim(),
    });
    toast("Request updated");
    itemDlg?.close();
    await Promise.all([renderItems(), renderChangelog()]);
  });

  document.getElementById("m-delete-btn")?.addEventListener("click", async () => {
    if (!activeItemId) return;
    await api.deleteItemsById(activeItemId);
    toast("Request deleted");
    itemDlg?.close();
    await Promise.all([renderItems(), renderChangelog()]);
  });

  document.getElementById("modal-comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    const inp = document.getElementById("m-comment-input");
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
}

function openNewRequestModal(initialStatus = "planned") {
  pendingCreateStatus = typeof initialStatus === "string" ? initialStatus : "planned";
  bindModals();
  const dlg = document.getElementById("new-request-modal");
  dlg?.showModal();
  document.getElementById("n-title")?.focus();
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
  bindModals();
  const item = await api.getItemsById(id).catch(() => null);
  if (!item) return;
  activeItemId = id;
  document.getElementById("m-title").value = item.title || "";
  document.getElementById("m-requester").value = item.requester || "Internal";
  document.getElementById("m-cat").value = item.category || "Feature";
  document.getElementById("m-pri").value = item.priority || "medium";
  document.getElementById("m-status").value = item.status || "planned";
  document.getElementById("m-mile").value = item.milestone || "Q1 2026";
  document.getElementById("m-desc").value = item.description || "";
  document.getElementById("m-meta").textContent = `${item.key || item.id} · ${relativeTime(item.createdAt)} · ${item.votes || 0} votes`;
  renderModalComments(item.comments || []);
  document.getElementById("item-modal")?.showModal();
}

async function seedRoadmap(silent = false) {
  localStorage.removeItem(CLEARED_KEY);
  const now = Date.now();
  const defaults = [
    { key: "SHIP-101", requester: "Acme Corp", owner: "Auth Team", title: "SAML 2.0 & OIDC Enterprise SSO", category: "Security", priority: "critical", milestone: "Q1 2026", description: "Role-based access control, SCIM directory sync, and Okta/Azure AD integration.", status: "in-progress", votes: 42, createdAt: new Date(now - 86400000 * 3).toISOString(), comments: [{ text: "Okta metadata parser completed in staging.", createdAt: new Date(now - 3600000 * 4).toISOString() }, { text: "SCIM group mapping PR under security review.", createdAt: new Date(now - 3600000).toISOString() }] },
    { key: "SHIP-102", requester: "Mobile Team", owner: "PWA Core", title: "Offline-first Mobile PWA Sync", category: "Feature", priority: "high", milestone: "Q1 2026", description: "Background Service Worker sync with CacheStorage persistence and zero-backend routing.", status: "shipped", votes: 31, createdAt: new Date(now - 86400000 * 5).toISOString(), comments: [{ text: "Verified offline CRUD on iOS Safari & Android Chrome.", createdAt: new Date(now - 86400000).toISOString() }] },
    { key: "SHIP-103", requester: "DX Guild", owner: "SDK Team", title: "Typed client.js & OpenAPI 3.1 Generator", category: "DX", priority: "high", milestone: "Q1 2026", description: "Compile api.oniya.md directly into zero-dep ESM client & OpenAPI 3.1 spec.", status: "in-progress", votes: 24, createdAt: new Date(now - 86400000 * 2).toISOString() },
    { key: "SHIP-104", requester: "Northstar AI", owner: "Integrations", title: "GitHub Webhook Release Importer", category: "Feature", priority: "medium", milestone: "Q2 2026", description: "Automatically publish tagged GitHub releases to /api/changelog with diff summaries.", status: "planned", votes: 15, createdAt: new Date(now - 86400000 * 4).toISOString() },
    { key: "SHIP-105", requester: "FinSec Ops", owner: "Compliance", title: "Audit Log Retention & CSV Export", category: "Security", priority: "medium", milestone: "Q2 2026", description: "Immutable 90-day audit trail for workspace status changes, approvals, and votes.", status: "planned", votes: 12, createdAt: new Date(now - 86400000 * 1).toISOString() },
    { key: "SHIP-106", requester: "Core Infra", owner: "Edge Team", title: "Sub-50ms Edge Cache Hydration", category: "Performance", priority: "high", milestone: "Q1 2026", description: "Pre-warm CacheStorage indices on Service Worker install for instant cold starts.", status: "shipped", votes: 19, createdAt: new Date(now - 86400000 * 6).toISOString() },
    { key: "SHIP-107", requester: "Design Systems", owner: "UI Core", title: "18 Signature Theme Presets & Compact Mode", category: "Feature", priority: "medium", milestone: "Q1 2026", description: "Instant OKLCH theme switching with Platinum, Blueprint, Newspaper, and Compact density.", status: "shipped", votes: 27, createdAt: new Date(now - 86400000 * 7).toISOString() },
    { key: "SHIP-108", requester: "Cloud Ops", owner: "API Team", title: "Rate-Limit Headers & Token Bucket Telemetry", category: "Bug", priority: "low", milestone: "Backlog", description: "Expose X-RateLimit-Remaining headers on all generated :::endpoint handlers.", status: "planned", votes: 6, createdAt: new Date(now - 3600000 * 12).toISOString() },
  ];
  for (const item of defaults) await api.createItems(item);
  if (!silent) {
    toast("Seeded 8 enterprise roadmap items!");
    await Promise.all([renderItems(), renderChangelog()]);
  }
}

async function renderInsights() {
  const catEl = document.getElementById("insights-categories");
  const priEl = document.getElementById("insights-priorities");
  const topEl = document.getElementById("insights-top");
  if (!catEl || !priEl || !topEl) return;

  const items = await ensureBootstrapped();
  const total = items.length || 1;

  const renderBars = (counts) =>
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => {
        const pct = Math.round((count / total) * 100);
        return `<div class="on-stack on-gap-1"><div class="on-between on-text-xs"><strong>${escapeHtml(label)}</strong><span class="on-mono">${count} (${pct}%)</span></div><progress class="on-progress" value="${pct}" max="100"></progress></div>`;
      })
      .join("");

  const catCounts = {};
  const priCounts = {};
  for (const it of items) {
    const c = it.category || "Feature";
    const p = `${PRIORITY_LABEL[it.priority || "medium"]} Priority`;
    catCounts[c] = (catCounts[c] || 0) + 1;
    priCounts[p] = (priCounts[p] || 0) + 1;
  }
  catEl.innerHTML = items.length ? renderBars(catCounts) : '<p class="on-muted on-text-sm">No data yet.</p>';
  priEl.innerHTML = items.length ? renderBars(priCounts) : '<p class="on-muted on-text-sm">No data yet.</p>';

  const top = items.slice().sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0)).slice(0, 5);
  topEl.innerHTML = top.length
    ? top.map((it, idx) => `
      <div class="on-between on-wrap on-gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--on-border)">
        <div class="on-row on-gap-2 on-wrap">
          <span class="on-badge">#${idx + 1}</span>
          <strong>${escapeHtml(it.title)}</strong>
          <span class="on-badge">${escapeHtml(it.category || "Feature")}</span>
          <span class="on-badge" data-variant="${STATUS_VARIANT[it.status || "planned"]}">${STATUS_LABEL[it.status || "planned"]}</span>
        </div>
        <span class="on-badge" data-variant="accent"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span>
      </div>
    `).join("")
    : '<p class="on-muted on-text-sm">No requests yet.</p>';
}

function bindRoadmapView() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;

  listEl.addEventListener("click", async (e) => {
    const addBtn = e.target.closest("[data-add-status]");
    if (addBtn) return openNewRequestModal(addBtn.dataset.addStatus);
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
    const ins = e.target.closest("[data-inspect]");
    if (ins) return openItemModal(ins.dataset.inspect);
    const openPg = e.target.closest("[data-open-issue]");
    if (openPg) return window.OniyaRouter?.go(`/issue/${openPg.dataset.openIssue}`);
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
  const mileSel = document.getElementById("milestone-filter");
  if (mileSel) { mileSel.value = milestoneFilter; mileSel.addEventListener("change", (e) => { milestoneFilter = e.target.value; renderItems(); }); }
  const sortSel = document.getElementById("sort-select");
  if (sortSel) { sortSel.value = sortBy; sortSel.addEventListener("change", (e) => { sortBy = e.target.value; renderItems(); }); }

  setViewMode(viewMode);
  renderItems();
}

function bindApiView() {
  checkHealth();
  document.getElementById("seed-btn")?.addEventListener("click", seedRoadmap);
  document.getElementById("export-csv-btn")?.addEventListener("click", () => exportCSV(false));
  document.getElementById("export-feed-btn")?.addEventListener("click", exportFeed);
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
    localStorage.setItem(CLEARED_KEY, "1");
    toast("Cleared all roadmap items");
  });
}

// Compact density switch in sidebar
const densityToggle = document.getElementById("density-toggle");
if (densityToggle) {
  densityToggle.checked = document.documentElement.getAttribute("data-on-density") === "compact";
  densityToggle.addEventListener("change", () => {
    if (densityToggle.checked) {
      document.documentElement.setAttribute("data-on-density", "compact");
      try { localStorage.setItem("on-density", "compact"); } catch {}
    } else {
      document.documentElement.removeAttribute("data-on-density");
      try { localStorage.removeItem("on-density"); } catch {}
    }
  });
}

// Mobile sidebar drawer toggle (auto-closes on navigation/quick-view)
const sidebarEl = document.getElementById("app-sidebar");
document.getElementById("mobile-menu-btn")?.addEventListener("click", () => {
  if (!sidebarEl) return;
  sidebarEl.dataset.open = sidebarEl.dataset.open === "true" ? "false" : "true";
});
sidebarEl?.addEventListener("click", (e) => {
  if (e.target.closest("[data-on-link], [data-quick-view], #open-new-modal-btn")) {
    sidebarEl.dataset.open = "false";
  }
});

// Wire header modal trigger & keyboard shortcuts
document.getElementById("open-new-modal-btn")?.addEventListener("click", openNewRequestModal);
document.getElementById("mobile-fab-btn")?.addEventListener("click", openNewRequestModal);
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

// Issue Detail Page (#/issue/<id>)
async function bindIssueDetailView(id) {
  const items = await ensureBootstrapped();
  updateStats(items);
  const item = items.find((i) => String(i.id) === String(id)) || (await api.getItemsById(id).catch(() => null));
  if (!item) {
    toast("Issue not found", "danger");
    return window.OniyaRouter?.go("/");
  }
  const key = item.key || `SHIP-${String(item.id || "0000").slice(-4).toUpperCase()}`;
  const cardTitle = document.querySelector("#issue-main-card .on-card-title");
  if (cardTitle) cardTitle.textContent = `${key} — ${item.title}`;
  document.getElementById("issue-key-badge").textContent = key;

  // Render Oniya Breadcrumb & Stepper (.on-steps / .on-step-dot / data-status)
  const stages = ["planned", "in-progress", "shipped"];
  const curIdx = Math.max(0, stages.indexOf(item.status || "planned"));
  const bcEl = document.getElementById("issue-breadcrumb");
  if (bcEl) {
    bcEl.innerHTML = `
      <nav class="on-breadcrumb" aria-label="Breadcrumb">
        <a href="#/" data-on-link="/" style="color:inherit;text-decoration:none">Roadmap</a>
        <span>/</span>
        <span aria-current="page">${escapeHtml(key)}</span>
      </nav>
    `;
  }
  const stEl = document.getElementById("issue-stepper");
  if (stEl) {
    stEl.innerHTML = `
      <ol class="on-steps">
        ${stages.map((s, idx) => `<li class="on-step" data-status="${idx < curIdx ? "done" : idx === curIdx ? "active" : ""}"><span class="on-step-dot">${idx + 1}</span><span>${STATUS_LABEL[s]}</span></li>`).join("")}
      </ol>
    `;
  }
  document.getElementById("d-title").value = item.title || "";
  document.getElementById("d-desc").value = item.description || "";
  document.getElementById("d-requester").value = item.requester || "Internal";
  document.getElementById("d-owner").value = item.owner || "Core Team";
  document.getElementById("d-cat").value = item.category || "Feature";
  document.getElementById("d-pri").value = item.priority || "medium";
  document.getElementById("d-status").value = item.status || "planned";
  document.getElementById("d-mile").value = item.milestone || "Q1 2026";
  document.getElementById("d-meta").textContent = `Created ${relativeTime(item.createdAt)}`;

  const backBtn = document.getElementById("issue-back-btn");
  if (backBtn) backBtn.innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Roadmap';
  const copyBtn = document.getElementById("issue-copy-link");
  if (copyBtn) copyBtn.innerHTML = '<i class="on-icon on-icon-copy" aria-hidden="true"></i> Copy Link';
  const voteBtn = document.getElementById("issue-upvote-btn");
  const syncVoteBtn = (votes) => {
    const voted = getVoted().has(item.id);
    if (voteBtn) {
      voteBtn.innerHTML = `<i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${votes}`;
      voteBtn.dataset.variant = voted ? "primary" : "";
    }
  };
  syncVoteBtn(Number(item.votes) || 0);
  voteBtn?.addEventListener("click", async () => {
    const voted = getVoted();
    const cur = Number(item.votes) || 0;
    item.votes = voted.has(item.id) ? Math.max(0, cur - 1) : cur + 1;
    if (voted.has(item.id)) voted.delete(item.id);
    else voted.add(item.id);
    saveVoted(voted);
    await api.updateItemsById(item.id, { votes: item.votes });
    syncVoteBtn(item.votes);
  });

  document.getElementById("issue-copy-link")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(location.href).catch(() => {});
    toast("Permalink copied to clipboard");
  });

  document.getElementById("issue-detail-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api.updateItemsById(item.id, {
      title: document.getElementById("d-title").value.trim(),
      description: document.getElementById("d-desc").value.trim(),
      requester: document.getElementById("d-requester").value.trim(),
      owner: document.getElementById("d-owner").value.trim(),
      category: document.getElementById("d-cat").value,
      priority: document.getElementById("d-pri").value,
      status: document.getElementById("d-status").value,
      milestone: document.getElementById("d-mile").value,
    });
    toast("Issue saved");
    bindIssueDetailView(item.id);
  });

  document.getElementById("d-delete-btn")?.addEventListener("click", async () => {
    await api.deleteItemsById(item.id);
    toast("Issue deleted");
    window.OniyaRouter?.go("/");
  });

  const renderIssueComments = (comments) => {
    const el = document.getElementById("d-comments");
    if (!el) return;
    el.innerHTML = comments?.length
      ? comments.map((c) => `
          <div class="on-card" style="padding:0.65rem 0.85rem">
            <p class="on-text-sm" style="margin:0">${escapeHtml(c.text)}</p>
            <span class="on-text-xs on-muted">${escapeHtml((c.createdAt || "").replace("T", " ").slice(0, 16))}</span>
          </div>
        `).join("")
      : '<p class="on-text-sm on-muted" style="margin:0">No updates posted yet.</p>';
  };
  renderIssueComments(item.comments || []);

  document.getElementById("issue-comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("d-comment-input");
    const text = inp.value.trim();
    if (!text) return;
    const comments = Array.isArray(item.comments) ? item.comments.slice() : [];
    comments.push({ text, createdAt: new Date().toISOString() });
    item.comments = comments;
    await api.updateItemsById(item.id, { comments });
    inp.value = "";
    renderIssueComments(comments);
    toast("Update posted");
  });
}

// Release Detail Page (#/release/<version>)
async function bindReleaseDetailView(rawVer) {
  const relBack = document.getElementById("release-back-btn");
  if (relBack) relBack.innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Changelog';
  const version = decodeURIComponent(rawVer || "");
  const [logs, items] = await Promise.all([
    api.getChangelog().catch(() => []),
    ensureBootstrapped(),
  ]);
  updateStats(items);
  const rel = logs.find((l) => l.version === version) || logs[0];
  const badge = document.getElementById("release-version-badge");
  if (badge) badge.textContent = rel?.version || version;
  const titleEl = document.querySelector("#release-summary-card .on-card-title");
  if (titleEl && rel) titleEl.textContent = `${rel.version} — ${rel.title}`;
  const bodyEl = document.getElementById("release-detail-body");
  if (bodyEl && rel) {
    bodyEl.innerHTML = `
      <p class="on-text-sm" style="margin:0">${escapeHtml(rel.notes || "")}</p>
      <div class="on-row on-gap-2 on-wrap">
        <span class="on-badge">Released: ${escapeHtml(rel.date)}</span>
        <span class="on-badge" data-variant="accent">Oniya v0.5.3</span>
      </div>
    `;
  }
  const shippedEl = document.getElementById("release-shipped-items");
  if (shippedEl) {
    const shipped = items.filter((i) => i.status === "shipped");
    shippedEl.innerHTML = shipped.length
      ? shipped.map((it) => `
          <div class="on-between on-wrap on-gap-2" style="padding:0.6rem 0;border-bottom:1px solid var(--on-border)">
            <div class="on-row on-gap-2 on-wrap">
              <span class="kb-key">${escapeHtml(it.key || `SHIP-${String(it.id).slice(-4).toUpperCase()}`)}</span>
              <a href="#/issue/${escapeHtml(it.id)}" data-on-link="/issue/${escapeHtml(it.id)}" style="font-weight:600;color:inherit;text-decoration:none">${escapeHtml(it.title)}</a>
              <span class="on-badge">${escapeHtml(it.category || "Feature")}</span>
            </div>
            <span class="on-badge" data-variant="success"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span>
          </div>
        `).join("")
      : '<p class="on-muted on-text-sm">No shipped roadmap items linked yet.</p>';
  }
}

// Sidebar quick-view buttons
document.addEventListener("click", (e) => {
  const qv = e.target.closest("[data-quick-view]");
  if (!qv) return;
  const mode = qv.dataset.quickView;
  quickView = "";
  milestoneFilter = "all";
  priorityFilter = "all";
  categoryFilter = "all";
  currentFilter = "";
  if (mode === "urgent") quickView = "urgent";
  else if (mode === "q1") milestoneFilter = "Q1 2026";
  else if (mode === "voted") quickView = "voted";
  if (window.OniyaRouter?.currentPath() !== "/") window.OniyaRouter?.go("/");
  else bindRoadmapView();
});

// Start OniyaRouter across compiled .oniya.md pages
function startRouter() {
  const router = window.OniyaRouter;
  const view = document.getElementById("router-view");
  if (!router || !view) return setTimeout(startRouter, 20);
  for (const [path, page] of Object.entries(routes)) {
    if (path === "/issue" || path === "/release") continue;
    router.register(path, () => {
      document.title = page.title;
      return page.html;
    });
  }
  window.addEventListener("oniya:route", (e) => {
    const p = e.detail?.path || "/";
    if (p === "/") bindRoadmapView();
    else if (p === "/changelog") renderChangelog();
    else if (p === "/insights") renderInsights();
    else if (p === "/api") bindApiView();
    else if (p.startsWith("/issue/")) bindIssueDetailView(p.slice("/issue/".length));
    else if (p.startsWith("/release/")) bindReleaseDetailView(p.slice("/release/".length));
  });
  router.start({
    view,
    mode: "hash",
    transition: "fade",
    notFound: (path) => {
      if (path.startsWith("/issue/")) {
        document.title = routes["/issue"].title;
        return routes["/issue"].html;
      }
      if (path.startsWith("/release/")) {
        document.title = routes["/release"].title;
        return routes["/release"].html;
      }
      document.title = routes["/"].title;
      return routes["/"].html;
    },
  });
}

startRouter();
