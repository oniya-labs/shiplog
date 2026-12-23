import localApi from "./api.js";
import { createClient } from "./client.js";
import routes from "./routes.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { type: "module" }).catch(() => {});
}

// Route /api/* through localApi compiled from src/api.oniya.md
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
const PRIORITY_VARIANT = { critical: "danger", high: "warning", medium: "accent", low: "" };
const PRIORITY_LABEL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

let viewMode = "board";
let currentFilter = "";
let categoryFilter = "all";
let priorityFilter = "all";
let milestoneFilter = "all";
let quickView = "";
let searchQuery = "";
let sortBy = "votes";
let activeItemId = null;
let pendingCreateStatus = "planned";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const toast = (msg, variant = "success") => window.Oniya?.toast?.(msg, { variant });
const getVoted = () => { try { return new Set(JSON.parse(localStorage.getItem(VOTED_KEY) || "[]")); } catch { return new Set(); } };
const saveVoted = (set) => { try { localStorage.setItem(VOTED_KEY, JSON.stringify([...set])); } catch {} };
const initials = (n) => { const p = String(n || "IN").trim().split(/\s+/); return ((p[0]?.[0] || "") + (p[1]?.[0] || p[0]?.[1] || "")).toUpperCase() || "IN"; };

function downloadBlob(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function ensureBootstrapped() {
  const st = await api.getStats().catch(() => ({ total: 0 }));
  if (!st.total && !localStorage.getItem(CLEARED_KEY)) {
    await api.createSeed();
  }
}

async function syncStats() {
  const s = await api.getStats().catch(() => null);
  if (!s) return;
  const setStat = (id, val, badge) => {
    const el = document.querySelector(`#${id} .on-stat-value`);
    if (el) el.textContent = String(val);
    if (badge !== undefined) {
      const b = document.querySelector(`#${id} .on-badge`);
      if (b) b.textContent = badge;
    }
  };
  setStat("stat-total", s.total, `${s.totalVotes} votes`);
  setStat("stat-planned", s.planned);
  setStat("stat-progress", s.inProgress);
  setStat("stat-shipped", s.shipped);

  const prog = document.getElementById("delivery-progress");
  if (prog) {
    const bar = prog.querySelector("progress");
    const lbl = prog.querySelector(".on-mono");
    if (bar) bar.value = s.pct;
    if (lbl) lbl.textContent = `${s.pct}% (${s.shipped}/${s.total} shipped)`;
  }

  const voted = getVoted();
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  setTxt("nav-count-roadmap", s.total);
  setTxt("nav-count-changelog", 3 + s.shipped);
  setTxt("nav-count-votes", `${s.totalVotes} votes`);
  setTxt("nav-count-urgent", s.urgent);
  setTxt("nav-count-q1", s.q1Count);
  setTxt("nav-count-upvoted", voted.size);

  const sbProg = document.getElementById("sb-cycle-progress");
  if (sbProg) {
    const bar = sbProg.querySelector("progress");
    const lbl = sbProg.querySelector(".on-mono");
    if (bar) bar.value = s.q1Pct;
    if (lbl) lbl.textContent = `${s.q1Pct}%`;
  }
}

function renderCard(it, voted, compact = false) {
  const status = it.status || "planned";
  const pri = it.priority || "medium";
  const isVoted = voted.has(it.id);
  const nextStatus = NEXT_STATUS[status] || "planned";
  const commentsCount = Array.isArray(it.comments) ? it.comments.length : 0;
  const key = it.key || `SHIP-${String(it.id || "0000").slice(-4).toUpperCase()}`;
  return `
    <div class="kb-card on-stack on-gap-2" draggable="true" data-item-id="${esc(it.id)}" data-open-issue="${esc(it.id)}">
      <div class="on-between on-gap-2">
        <div class="on-row on-gap-1 on-wrap">
          <span class="kb-key">${esc(key)}</span>
          <span class="on-badge" ${PRIORITY_VARIANT[pri] ? `data-variant="${PRIORITY_VARIANT[pri]}"` : ""}>${PRIORITY_LABEL[pri] || "Medium"}</span>
        </div>
        <button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${esc(it.id)}" type="button"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button>
      </div>
      <strong style="font-size:0.9375rem;line-height:1.35">${esc(it.title)}</strong>
      ${it.description ? `<p class="on-text-xs on-muted" style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.45">${esc(it.description)}</p>` : ""}
      <div class="on-between on-wrap on-gap-1" style="padding-top:0.25rem;border-top:1px solid var(--on-border)">
        <div class="on-row on-gap-1 on-wrap">
          <span class="on-badge">${esc(it.category || "Feature")}</span>
          ${it.milestone ? `<span class="on-badge">${esc(it.milestone)}</span>` : ""}
          ${compact ? "" : `<span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || esc(status)}</span>`}
        </div>
        <div class="on-row on-gap-1">
          ${it.requester ? `<span class="on-avatar" data-size="sm" title="${esc(it.requester)}">${esc(initials(it.requester))}</span>` : ""}
          ${commentsCount ? `<span class="on-row on-gap-1 on-text-xs on-muted"><i class="on-icon on-icon-file-text" aria-hidden="true"></i>${commentsCount}</span>` : ""}
          <button class="on-btn" data-size="sm" data-variant="ghost" data-inspect="${esc(it.id)}" type="button" title="Quick Edit"><i class="on-icon on-icon-edit" aria-hidden="true"></i></button>
          <button class="on-btn" data-size="sm" data-variant="ghost" data-toggle="${esc(it.id)}" data-status="${esc(status)}" type="button" title="Move to ${STATUS_LABEL[nextStatus]}"><i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></button>
        </div>
      </div>
    </div>
  `;
}

function setViewMode(mode) {
  viewMode = mode;
  document.getElementById("view-board")?.setAttribute("data-variant", mode === "board" ? "primary" : "ghost");
  document.getElementById("view-list")?.setAttribute("data-variant", mode === "list" ? "primary" : "ghost");
  for (const id of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) {
    const el = document.getElementById(id);
    if (el) el.hidden = mode === "board";
  }
}

async function renderItems() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;
  await ensureBootstrapped();
  await syncStats();

  const qs = new URLSearchParams();
  if (categoryFilter !== "all") qs.set("category", categoryFilter);
  if (priorityFilter !== "all") qs.set("priority", priorityFilter);
  if (milestoneFilter !== "all") qs.set("milestone", milestoneFilter);
  if (searchQuery) qs.set("q", searchQuery);
  if (sortBy) qs.set("sort", sortBy);
  if (viewMode === "list" && currentFilter) qs.set("status", currentFilter);

  let items = await api.request("GET", `/api/items?${qs.toString()}`).catch(() => []);
  const voted = getVoted();
  if (quickView === "urgent") items = items.filter((i) => i.priority === "critical" || i.priority === "high");
  if (quickView === "voted") items = items.filter((i) => voted.has(i.id));

  if (viewMode === "board") {
    const cols = [["planned", "Scoped & prioritized"], ["in-progress", "Active engineering"], ["shipped", "Released to production"]];
    listEl.innerHTML = `<div class="on-grid on-grid-1 on-md-grid-3 on-gap-4">${cols.map(([col, desc]) => {
      const colItems = items.filter((it) => (it.status || "planned") === col);
      return `
        <div class="kb-col" data-drop-status="${col}">
          <div class="on-between">
            <div class="on-stack" style="gap:0.1rem">
              <div class="on-row on-gap-2"><span class="kb-dot" data-status="${col}"></span><strong class="on-text-sm">${STATUS_LABEL[col]}</strong><span class="on-badge">${colItems.length}</span></div>
              <span class="on-text-xs on-muted">${desc}</span>
            </div>
            <button class="on-btn" data-size="sm" data-variant="ghost" data-add-status="${col}" type="button" title="Add to ${STATUS_LABEL[col]}"><i class="on-icon on-icon-plus" aria-hidden="true"></i></button>
          </div>
          <div class="on-stack on-gap-2">${colItems.length ? colItems.map((it) => renderCard(it, voted, true)).join("") : '<div class="on-empty" style="padding:1.5rem 0.75rem"><p class="on-muted on-text-xs" style="margin:0">Drop cards here</p></div>'}</div>
        </div>
      `;
    }).join("")}</div>`;
    return;
  }

  if (!items.length) {
    listEl.innerHTML = '<div class="on-empty"><p class="on-muted on-text-sm" style="margin:0">No requests match the current filters.</p></div>';
    return;
  }

  listEl.innerHTML = `<div class="on-table-wrap"><table class="on-table"><thead><tr><th scope="col">ID</th><th scope="col">Request</th><th scope="col">Requester</th><th scope="col">Stage</th><th scope="col">Priority</th><th scope="col">Milestone</th><th scope="col">Votes</th></tr></thead><tbody>${items.map((it) => {
    const status = it.status || "planned";
    const pri = it.priority || "medium";
    const isVoted = voted.has(it.id);
    const key = it.key || `SHIP-${String(it.id || "0000").slice(-4).toUpperCase()}`;
    return `<tr style="cursor:pointer" data-open-issue="${esc(it.id)}"><td><span class="kb-key">${esc(key)}</span></td><td><strong>${esc(it.title)}</strong>${it.description ? `<div class="on-text-xs on-muted">${esc(it.description)}</div>` : ""}</td><td class="on-text-xs on-muted">${esc(it.requester || "Internal")}</td><td><span class="on-badge" data-variant="${STATUS_VARIANT[status] || "accent"}">${STATUS_LABEL[status] || esc(status)}</span></td><td><span class="on-badge" ${PRIORITY_VARIANT[pri] ? `data-variant="${PRIORITY_VARIANT[pri]}"` : ""}>${PRIORITY_LABEL[pri] || "Medium"}</span></td><td class="on-text-xs">${esc(it.milestone || "Q1 2026")}</td><td><button class="on-btn" data-size="sm" data-variant="${isVoted ? "primary" : ""}" data-upvote="${esc(it.id)}" type="button"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0}</button></td></tr>`;
  }).join("")}</tbody></table></div>`;
}

async function toggleVote(id) {
  const voted = getVoted();
  const delta = voted.has(id) ? -1 : 1;
  if (delta === -1) voted.delete(id);
  else voted.add(id);
  saveVoted(voted);
  return api.createItemsByIdVote(id, { delta });
}

async function renderChangelog() {
  const el = document.getElementById("changelog-list");
  if (!el) return;
  await ensureBootstrapped();
  await syncStats();
  const logs = await api.getChangelog().catch(() => []);
  el.innerHTML = logs.length
    ? logs.map((c) => `
      <div class="on-stack on-gap-1" style="padding:0.85rem 0;border-bottom:1px solid var(--on-border)">
        <div class="on-between on-wrap on-gap-2">
          <div class="on-row on-gap-2 on-wrap">
            <span class="on-badge" data-variant="success">${esc(c.version)}</span>
            <a href="${c.issueId ? `#/issue/${esc(c.issueId)}` : `#/release/${encodeURIComponent(c.version)}`}" data-on-link="${c.issueId ? `/issue/${esc(c.issueId)}` : `/release/${encodeURIComponent(c.version)}`}" style="font-weight:600;color:inherit;text-decoration:none">${esc(c.title)}</a>
          </div>
          <div class="on-row on-gap-2">
            <span class="on-text-xs on-muted">${esc(c.date)}</span>
            <a class="on-btn" data-size="sm" data-variant="ghost" href="${c.issueId ? `#/issue/${esc(c.issueId)}` : `#/release/${encodeURIComponent(c.version)}`}" data-on-link="${c.issueId ? `/issue/${esc(c.issueId)}` : `/release/${encodeURIComponent(c.version)}`}">Details <i class="on-icon on-icon-arrow-right" aria-hidden="true"></i></a>
          </div>
        </div>
        ${c.notes ? `<p class="on-text-xs on-muted" style="margin:0">${esc(c.notes)}</p>` : ""}
      </div>
    `).join("")
    : '<p class="on-muted on-text-sm">No releases published yet.</p>';
  document.getElementById("changelog-feed-btn")?.addEventListener("click", async () => {
    const feed = await api.getFeed();
    downloadBlob("shiplog-feed.json", JSON.stringify(feed, null, 2), "application/feed+json;charset=utf-8");
    toast("Exported JSON Feed 1.1");
  });
  document.getElementById("changelog-csv-btn")?.addEventListener("click", async () => {
    const csv = await api.request("GET", "/api/export?format=csv&status=shipped");
    downloadBlob("shiplog-shipped.csv", csv, "text/csv;charset=utf-8");
    toast("Exported shipped CSV");
  });
}

async function renderInsights() {
  const catEl = document.getElementById("insights-categories");
  const priEl = document.getElementById("insights-priorities");
  const topEl = document.getElementById("insights-top");
  if (!catEl || !priEl || !topEl) return;
  await ensureBootstrapped();
  await syncStats();
  const data = await api.getInsights().catch(() => ({ total: 0, categories: {}, priorities: {}, top: [] }));
  const total = data.total || 1;
  const bars = (obj, mapLbl = (k) => k) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
    const pct = Math.round((n / total) * 100);
    return `<div class="on-stack on-gap-1"><div class="on-between on-text-xs"><strong>${esc(mapLbl(k))}</strong><span class="on-mono">${n} (${pct}%)</span></div><progress class="on-progress" value="${pct}" max="100"></progress></div>`;
  }).join("");
  catEl.innerHTML = data.total ? bars(data.categories) : '<p class="on-muted on-text-sm">No data yet.</p>';
  priEl.innerHTML = data.total ? bars(data.priorities, (k) => `${PRIORITY_LABEL[k] || k} Priority`) : '<p class="on-muted on-text-sm">No data yet.</p>';
  topEl.innerHTML = data.top.length ? data.top.map((it, idx) => `
    <div class="on-between on-wrap on-gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--on-border)">
      <div class="on-row on-gap-2 on-wrap">
        <span class="on-badge">#${idx + 1}</span>
        <a href="#/issue/${esc(it.id)}" data-on-link="/issue/${esc(it.id)}" style="font-weight:600;color:inherit;text-decoration:none">${esc(it.title)}</a>
        <span class="on-badge">${esc(it.category || "Feature")}</span>
        <span class="on-badge" data-variant="${STATUS_VARIANT[it.status || "planned"]}">${STATUS_LABEL[it.status || "planned"]}</span>
      </div>
      <span class="on-badge" data-variant="accent"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span>
    </div>
  `).join("") : '<p class="on-muted on-text-sm">No requests yet.</p>';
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
    localStorage.removeItem(CLEARED_KEY);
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
    const updated = await api.createItemsByIdComments(activeItemId, { text });
    inp.value = "";
    renderCommentList("m-comments", updated.comments || []);
    renderItems();
  });
}

function renderCommentList(targetId, comments) {
  const el = document.getElementById(targetId);
  if (!el) return;
  el.innerHTML = comments?.length
    ? comments.map((c) => `<div class="on-card" style="padding:0.55rem 0.75rem"><p class="on-text-xs" style="margin:0">${esc(c.text)}</p><span class="on-text-xs on-muted">${esc((c.createdAt || "").replace("T", " ").slice(0, 16))}</span></div>`).join("")
    : '<p class="on-text-xs on-muted" style="margin:0">No updates yet.</p>';
}

function openNewRequestModal(status = "planned") {
  pendingCreateStatus = typeof status === "string" ? status : "planned";
  bindModals();
  document.getElementById("new-request-modal")?.showModal();
  document.getElementById("n-title")?.focus();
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
  document.getElementById("m-meta").textContent = `${item.key || item.id} · ${item.votes || 0} votes`;
  renderCommentList("m-comments", item.comments || []);
  document.getElementById("item-modal")?.showModal();
}

function bindRoadmapView() {
  const listEl = document.getElementById("items-list");
  if (!listEl) return;

  listEl.addEventListener("click", async (e) => {
    const addBtn = e.target.closest("[data-add-status]");
    if (addBtn) return openNewRequestModal(addBtn.dataset.addStatus);
    const up = e.target.closest("[data-upvote]");
    if (up) { await toggleVote(up.dataset.upvote); return renderItems(); }
    const tog = e.target.closest("[data-toggle]");
    if (tog) {
      const next = NEXT_STATUS[tog.dataset.status] || "planned";
      await api.updateItemsById(tog.dataset.toggle, { status: next });
      toast(`Moved to ${STATUS_LABEL[next]}`);
      return renderItems();
    }
    const ins = e.target.closest("[data-inspect]");
    if (ins) return openItemModal(ins.dataset.inspect);
    const openPg = e.target.closest("[data-open-issue]");
    if (openPg) return window.OniyaRouter?.go(`/issue/${openPg.dataset.openIssue}`);
  });

  let dragId = null;
  listEl.addEventListener("dragstart", (e) => { const c = e.target.closest("[data-item-id]"); if (c) { dragId = c.dataset.itemId; e.dataTransfer?.setData("text/plain", dragId); } });
  listEl.addEventListener("dragover", (e) => { const col = e.target.closest("[data-drop-status]"); if (col) { e.preventDefault(); col.style.outline = "2px dashed var(--on-accent)"; } });
  listEl.addEventListener("dragleave", (e) => { const col = e.target.closest("[data-drop-status]"); if (col) col.style.outline = ""; });
  listEl.addEventListener("drop", async (e) => {
    const col = e.target.closest("[data-drop-status]");
    if (!col) return;
    e.preventDefault();
    col.style.outline = "";
    const id = dragId || e.dataTransfer?.getData("text/plain");
    dragId = null;
    if (!id) return;
    await api.updateItemsById(id, { status: col.dataset.dropStatus });
    toast(`Moved to ${STATUS_LABEL[col.dataset.dropStatus]}`);
    renderItems();
  });

  document.getElementById("view-board")?.addEventListener("click", () => { setViewMode("board"); renderItems(); });
  document.getElementById("view-list")?.addEventListener("click", () => { setViewMode("list"); renderItems(); });
  for (const [btnId, val] of [["filter-all", ""], ["filter-planned", "planned"], ["filter-progress", "in-progress"], ["filter-shipped", "shipped"]]) {
    document.getElementById(btnId)?.addEventListener("click", () => {
      currentFilter = val;
      for (const id of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) {
        document.getElementById(id)?.setAttribute("data-variant", id === btnId ? "primary" : "ghost");
      }
      renderItems();
    });
  }
  const bindVal = (id, cur, fn) => { const el = document.getElementById(id); if (el) { el.value = cur; el.addEventListener(el.tagName === "INPUT" ? "input" : "change", (e) => { fn(e.target.value); renderItems(); }); } };
  bindVal("search-input", searchQuery, (v) => { searchQuery = v.trim(); });
  bindVal("category-filter", categoryFilter, (v) => { categoryFilter = v; });
  bindVal("priority-filter", priorityFilter, (v) => { priorityFilter = v; });
  bindVal("milestone-filter", milestoneFilter, (v) => { milestoneFilter = v; });
  bindVal("sort-select", sortBy, (v) => { sortBy = v; });

  setViewMode(viewMode);
  renderItems();
}

async function bindIssueDetailView(id) {
  await ensureBootstrapped();
  await syncStats();
  const item = await api.getItemsById(id).catch(() => null);
  if (!item) { toast("Issue not found", "danger"); return window.OniyaRouter?.go("/"); }
  const key = item.key || `SHIP-${String(item.id || "0000").slice(-4).toUpperCase()}`;
  const cardTitle = document.querySelector("#issue-main-card .on-card-title");
  if (cardTitle) cardTitle.textContent = `${key} — ${item.title}`;
  document.getElementById("issue-key-badge").textContent = key;

  const stages = ["planned", "in-progress", "shipped"];
  const curIdx = Math.max(0, stages.indexOf(item.status || "planned"));
  document.getElementById("issue-breadcrumb").innerHTML = `<nav class="on-breadcrumb" aria-label="Breadcrumb"><a href="#/" data-on-link="/" style="color:inherit;text-decoration:none">Roadmap</a><span>/</span><span aria-current="page">${esc(key)}</span></nav>`;
  document.getElementById("issue-stepper").innerHTML = `<ol class="on-steps">${stages.map((s, i) => `<li class="on-step" data-status="${i < curIdx ? "done" : i === curIdx ? "active" : ""}"><span class="on-step-dot">${i + 1}</span><span>${STATUS_LABEL[s]}</span></li>`).join("")}</ol>`;

  document.getElementById("d-title").value = item.title || "";
  document.getElementById("d-desc").value = item.description || "";
  document.getElementById("d-requester").value = item.requester || "Internal";
  document.getElementById("d-owner").value = item.owner || "Core Team";
  document.getElementById("d-cat").value = item.category || "Feature";
  document.getElementById("d-pri").value = item.priority || "medium";
  document.getElementById("d-status").value = item.status || "planned";
  document.getElementById("d-mile").value = item.milestone || "Q1 2026";
  document.getElementById("d-meta").textContent = `Key: ${key}`;

  const backBtn = document.getElementById("issue-back-btn");
  if (backBtn) backBtn.innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Roadmap';
  const copyBtn = document.getElementById("issue-copy-link");
  if (copyBtn) copyBtn.innerHTML = '<i class="on-icon on-icon-copy" aria-hidden="true"></i> Copy Link';
  const voteBtn = document.getElementById("issue-upvote-btn");
  const syncVote = (votes) => { if (voteBtn) { voteBtn.innerHTML = `<i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${votes}`; voteBtn.dataset.variant = getVoted().has(item.id) ? "primary" : ""; } };
  syncVote(Number(item.votes) || 0);

  voteBtn?.addEventListener("click", async () => { const u = await toggleVote(item.id); syncVote(u.votes); syncStats(); });
  copyBtn?.addEventListener("click", () => { navigator.clipboard?.writeText(location.href).catch(() => {}); toast("Permalink copied"); });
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
  document.getElementById("d-delete-btn")?.addEventListener("click", async () => { await api.deleteItemsById(item.id); toast("Issue deleted"); window.OniyaRouter?.go("/"); });
  renderCommentList("d-comments", item.comments || []);
  document.getElementById("issue-comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("d-comment-input");
    const text = inp.value.trim();
    if (!text) return;
    const u = await api.createItemsByIdComments(item.id, { text });
    inp.value = "";
    renderCommentList("d-comments", u.comments || []);
    toast("Update posted");
  });
}

async function bindReleaseDetailView(rawVer) {
  const relBack = document.getElementById("release-back-btn");
  if (relBack) relBack.innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Changelog';
  await ensureBootstrapped();
  await syncStats();
  const { release, shipped } = await api.getReleasesByVersion(decodeURIComponent(rawVer || "")).catch(() => ({ release: null, shipped: [] }));
  if (release) {
    document.getElementById("release-version-badge").textContent = release.version;
    const t = document.querySelector("#release-summary-card .on-card-title");
    if (t) t.textContent = `${release.version} — ${release.title}`;
    document.getElementById("release-detail-body").innerHTML = `<p class="on-text-sm" style="margin:0">${esc(release.notes)}</p><div class="on-row on-gap-2"><span class="on-badge">Released: ${esc(release.date)}</span><span class="on-badge" data-variant="accent">Oniya v0.5.4</span></div>`;
  }
  document.getElementById("release-shipped-items").innerHTML = shipped.length
    ? shipped.map((it) => `<div class="on-between on-wrap on-gap-2" style="padding:0.6rem 0;border-bottom:1px solid var(--on-border)"><div class="on-row on-gap-2 on-wrap"><span class="kb-key">${esc(it.key || `SHIP-${String(it.id).slice(-4).toUpperCase()}`)}</span><a href="#/issue/${esc(it.id)}" data-on-link="/issue/${esc(it.id)}" style="font-weight:600;color:inherit;text-decoration:none">${esc(it.title)}</a><span class="on-badge">${esc(it.category || "Feature")}</span></div><span class="on-badge" data-variant="success"><i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${Number(it.votes) || 0} votes</span></div>`).join("")
    : '<p class="on-muted on-text-sm">No shipped roadmap items linked yet.</p>';
}

function bindApiView() {
  api.getHealth().then((h) => {
    const b = document.getElementById("api-health-badge");
    if (b && h?.ok) { b.textContent = `API: Online (${h.version})`; b.dataset.variant = "success"; }
  }).catch(() => {});
  syncStats();
  document.getElementById("seed-btn")?.addEventListener("click", async () => { localStorage.removeItem(CLEARED_KEY); await api.createSeed(); toast("Seeded 8 roadmap items!"); syncStats(); });
  document.getElementById("export-btn")?.addEventListener("click", async () => { const data = await api.getExport(); downloadBlob("shiplog-roadmap.json", JSON.stringify(data, null, 2), "application/json"); toast(`Exported ${data.length} items`); });
  document.getElementById("export-csv-btn")?.addEventListener("click", async () => { const csv = await api.request("GET", "/api/export?format=csv"); downloadBlob("shiplog-roadmap.csv", csv, "text/csv;charset=utf-8"); toast("Exported CSV"); });
  document.getElementById("export-feed-btn")?.addEventListener("click", async () => { const feed = await api.getFeed(); downloadBlob("shiplog-feed.json", JSON.stringify(feed, null, 2), "application/feed+json;charset=utf-8"); toast("Exported JSON Feed 1.1"); });
  document.getElementById("import-btn")?.addEventListener("click", () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json";
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const res = await api.createImport(JSON.parse(await f.text()));
        localStorage.removeItem(CLEARED_KEY);
        toast(`Imported ${res.imported} items`);
        syncStats();
      } catch (err) { toast(`Import failed: ${err.message}`, "danger"); }
    };
    inp.click();
  });
  document.getElementById("clear-btn")?.addEventListener("click", async () => { await api.createClear(); saveVoted(new Set()); localStorage.setItem(CLEARED_KEY, "1"); toast("Cleared all roadmap items"); syncStats(); });
}

// Global shell bindings (density, mobile drawer, quick views, shortcuts, router)
const densityToggle = document.getElementById("density-toggle");
if (densityToggle) {
  densityToggle.checked = document.documentElement.getAttribute("data-on-density") === "compact";
  densityToggle.addEventListener("change", () => {
    if (densityToggle.checked) { document.documentElement.setAttribute("data-on-density", "compact"); try { localStorage.setItem("on-density", "compact"); } catch {} }
    else { document.documentElement.removeAttribute("data-on-density"); try { localStorage.removeItem("on-density"); } catch {} }
  });
}

const sidebarEl = document.getElementById("app-sidebar");
document.getElementById("mobile-menu-btn")?.addEventListener("click", () => { if (sidebarEl) sidebarEl.dataset.open = sidebarEl.dataset.open === "true" ? "false" : "true"; });
sidebarEl?.addEventListener("click", (e) => { if (e.target.closest("[data-on-link], [data-quick-view], #open-new-modal-btn")) sidebarEl.dataset.open = "false"; });
document.getElementById("open-new-modal-btn")?.addEventListener("click", () => openNewRequestModal());
document.getElementById("mobile-fab-btn")?.addEventListener("click", () => openNewRequestModal());

document.addEventListener("click", (e) => {
  const qv = e.target.closest("[data-quick-view]");
  if (!qv) return;
  const mode = qv.dataset.quickView;
  quickView = ""; milestoneFilter = "all"; priorityFilter = "all"; categoryFilter = "all"; currentFilter = "";
  if (mode === "urgent") quickView = "urgent";
  else if (mode === "q1") milestoneFilter = "Q1 2026";
  else if (mode === "voted") quickView = "voted";
  if (window.OniyaRouter?.currentPath() !== "/") window.OniyaRouter?.go("/");
  else bindRoadmapView();
});

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); document.getElementById("search-input")?.focus(); }
  else if (e.key.toLowerCase() === "n") { e.preventDefault(); openNewRequestModal(); }
  else if (e.key.toLowerCase() === "b") { setViewMode("board"); renderItems(); }
  else if (e.key.toLowerCase() === "l") { setViewMode("list"); renderItems(); }
});

function startRouter() {
  const router = window.OniyaRouter;
  const view = document.getElementById("router-view");
  if (!router || !view) return setTimeout(startRouter, 20);
  for (const [path, page] of Object.entries(routes)) {
    if (path === "/issue" || path === "/release") continue;
    router.register(path, () => { document.title = page.title; return page.html; });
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
      if (path.startsWith("/issue/")) { document.title = routes["/issue"].title; return routes["/issue"].html; }
      if (path.startsWith("/release/")) { document.title = routes["/release"].title; return routes["/release"].html; }
      document.title = routes["/"].title;
      return routes["/"].html;
    },
  });
}

startRouter();
