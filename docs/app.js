import localApi from "./api.js";
import { createClient } from "./client.js";
import routes from "./routes.js";

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js", { type: "module" }).catch(() => {});

const origFetch = window.fetch.bind(window);
let useServerApi = false;
const isStaticHost = location.protocol === "file:" || location.hostname.endsWith(".github.io");
const serverProbe = !isStaticHost && location.protocol.startsWith("http")
  ? Promise.all([
      origFetch("/api/health").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      origFetch("/api/stats").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([h, s]) => { if (h?.serverDb && typeof s?.total === "number") useServerApi = true; }).catch(() => {})
  : Promise.resolve();

window.fetch = async (input, init) => {
  await serverProbe;
  const url = typeof input === "string" ? input : input.url;
  if (!useServerApi && (url.startsWith("/api/") || url.startsWith(location.origin + "/api/"))) {
    return localApi.fetch(new Request(new URL(url, location.origin), init));
  }
  return origFetch(input, init);
};

const api = createClient();
const VOTED_KEY = "shiplog-voted-ids";
const CLEARED_KEY = "shiplog-cleared";
const NEXT_STATUS = { planned: "in-progress", "in-progress": "shipped", shipped: "planned" };
let state = { view: "board", status: "", category: "all", priority: "all", milestone: "all", quick: "", q: "", sort: "votes" };
let activeItemId = null;
let pendingCreateStatus = "planned";

const $ = (id) => document.getElementById(id);
const toast = (msg, variant = "success") => window.Oniya?.toast?.(msg, { variant });
const getVoted = () => { try { return new Set(JSON.parse(localStorage.getItem(VOTED_KEY) || "[]")); } catch { return new Set(); } };
const saveVoted = (set) => { try { localStorage.setItem(VOTED_KEY, JSON.stringify([...set])); } catch {} };

function downloadBlob(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function ensureBootstrapped() {
  const st = await api.getStats().catch(() => ({ total: 0 }));
  if (!st.total && !localStorage.getItem(CLEARED_KEY)) await api.createSeed();
}

async function syncStats() {
  const s = await api.getStats().catch(() => null);
  if (!s) return;
  const setStat = (id, val, badge) => {
    const el = document.querySelector(`#${id} .on-stat-value`);
    if (el) el.textContent = String(val);
    if (badge !== undefined) { const b = document.querySelector(`#${id} .on-badge`); if (b) b.textContent = badge; }
  };
  setStat("stat-total", s.total, `${s.totalVotes} votes`);
  setStat("stat-planned", s.planned);
  setStat("stat-progress", s.inProgress);
  setStat("stat-shipped", s.shipped);
  const setProg = (id, pct, text) => {
    const p = $(id);
    if (!p) return;
    const bar = p.querySelector("progress"), lbl = p.querySelector(".on-mono");
    if (bar) bar.value = pct;
    if (lbl) lbl.textContent = text;
  };
  setProg("delivery-progress", s.pct, `${s.pct}% (${s.shipped}/${s.total} shipped)`);
  setProg("sb-cycle-progress", s.q1Pct, `${s.q1Pct}%`);
  const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = String(v); };
  setTxt("nav-count-roadmap", s.total);
  setTxt("nav-count-changelog", 3 + s.shipped);
  setTxt("nav-count-votes", `${s.totalVotes} votes`);
  setTxt("nav-count-urgent", s.urgent);
  setTxt("nav-count-q1", s.q1Count);
  setTxt("nav-count-upvoted", getVoted().size);
}

async function toggleVote(id) {
  const voted = getVoted(), delta = voted.has(id) ? -1 : 1;
  if (delta === -1) voted.delete(id); else voted.add(id);
  saveVoted(voted);
  return api.createItemsByIdVote(id, { delta });
}

async function renderRoadmap() {
  const el = $("items-list");
  if (!el) return;
  await ensureBootstrapped();
  await syncStats();
  const qs = new URLSearchParams({ ...state, status: state.view === "list" ? state.status : "", voted: [...getVoted()].join(",") });
  el.innerHTML = await api.request("GET", `/api/render/roadmap?${qs.toString()}`);
}

async function renderChangelog() {
  const el = $("changelog-list");
  if (!el) return;
  await ensureBootstrapped();
  await syncStats();
  el.innerHTML = await api.getRenderChangelog();
  $("changelog-feed-btn")?.addEventListener("click", async () => { downloadBlob("shiplog-feed.json", JSON.stringify(await api.getFeed(), null, 2), "application/feed+json"); toast("Exported JSON Feed 1.1"); });
  $("changelog-csv-btn")?.addEventListener("click", async () => { downloadBlob("shiplog-shipped.csv", await api.request("GET", "/api/export?format=csv&status=shipped"), "text/csv"); toast("Exported shipped CSV"); });
}

async function renderInsights() {
  const cat = $("insights-categories"), pri = $("insights-priorities"), top = $("insights-top");
  if (!cat || !pri || !top) return;
  await ensureBootstrapped();
  await syncStats();
  const d = await api.getRenderInsights();
  cat.innerHTML = d.categoriesHtml;
  pri.innerHTML = d.prioritiesHtml;
  top.innerHTML = d.topHtml;
}

let modalsBound = false;
function bindModals() {
  if (modalsBound) return;
  modalsBound = true;
  const newDlg = $("new-request-modal"), itemDlg = $("item-modal");
  newDlg?.addEventListener("click", (e) => { if (e.target === newDlg) newDlg.close(); });
  itemDlg?.addEventListener("click", (e) => { if (e.target === itemDlg) itemDlg.close(); });

  $("new-request-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), title = String(fd.get("title") || "").trim();
    if (!title) return;
    localStorage.removeItem(CLEARED_KEY);
    const created = await api.createItems({
      title, requester: String(fd.get("requester") || "Internal").trim(), category: String(fd.get("category") || "Feature"),
      priority: String(fd.get("priority") || "medium"), milestone: String(fd.get("milestone") || "Q1 2026"),
      description: String(fd.get("description") || "").trim(), status: pendingCreateStatus || "planned", votes: 1, createdAt: new Date().toISOString(),
    });
    pendingCreateStatus = "planned";
    if (created?.id) { const v = getVoted(); v.add(created.id); saveVoted(v); }
    e.target.reset();
    newDlg?.close();
    toast("Request submitted!");
    renderRoadmap();
  });

  $("modal-edit-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    await api.updateItemsById(activeItemId, {
      title: $("m-title").value.trim(), requester: $("m-requester").value.trim(), category: $("m-cat").value,
      priority: $("m-pri").value, status: $("m-status").value, milestone: $("m-mile").value, description: $("m-desc").value.trim(),
    });
    toast("Request updated");
    itemDlg?.close();
    renderRoadmap();
  });

  $("m-delete-btn")?.addEventListener("click", async () => {
    if (!activeItemId) return;
    await api.deleteItemsById(activeItemId);
    toast("Request deleted");
    itemDlg?.close();
    renderRoadmap();
  });

  $("modal-comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeItemId) return;
    const inp = $("m-comment-input"), text = inp.value.trim();
    if (!text) return;
    await api.createItemsByIdComments(activeItemId, { text });
    inp.value = "";
    const d = await api.getRenderIssueById(activeItemId);
    $("m-comments").innerHTML = d.commentsHtml;
    renderRoadmap();
  });
}

function openNewModal(status = "planned") {
  pendingCreateStatus = typeof status === "string" ? status : "planned";
  bindModals();
  $("new-request-modal")?.showModal();
  $("n-title")?.focus();
}

async function openItemModal(id) {
  bindModals();
  const d = await api.getRenderIssueById(id).catch(() => null);
  if (!d?.item) return;
  activeItemId = id;
  $("m-title").value = d.item.title || "";
  $("m-requester").value = d.item.requester || "Internal";
  $("m-cat").value = d.item.category || "Feature";
  $("m-pri").value = d.item.priority || "medium";
  $("m-status").value = d.item.status || "planned";
  $("m-mile").value = d.item.milestone || "Q1 2026";
  $("m-desc").value = d.item.description || "";
  $("m-meta").textContent = `${d.key} · ${d.item.votes || 0} votes`;
  $("m-comments").innerHTML = d.commentsHtml;
  $("item-modal")?.showModal();
}

function bindRoadmapView() {
  const listEl = $("items-list");
  if (!listEl) return;
  const syncMode = (m) => {
    state.view = m;
    $("view-board")?.setAttribute("data-variant", m === "board" ? "primary" : "ghost");
    $("view-list")?.setAttribute("data-variant", m === "list" ? "primary" : "ghost");
    for (const id of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) if ($(id)) $(id).hidden = m === "board";
  };

  listEl.addEventListener("click", async (e) => {
    const add = e.target.closest("[data-add-status]"); if (add) return openNewModal(add.dataset.addStatus);
    const up = e.target.closest("[data-upvote]"); if (up) { await toggleVote(up.dataset.upvote); return renderRoadmap(); }
    const tog = e.target.closest("[data-toggle]"); if (tog) { const n = NEXT_STATUS[tog.dataset.status] || "planned"; await api.updateItemsById(tog.dataset.toggle, { status: n }); toast(`Moved to ${n}`); return renderRoadmap(); }
    const ins = e.target.closest("[data-inspect]"); if (ins) return openItemModal(ins.dataset.inspect);
    const pg = e.target.closest("[data-open-issue]"); if (pg) return window.OniyaRouter?.go(`/issue/${pg.dataset.openIssue}`);
  });

  let dragId = null;
  listEl.addEventListener("dragstart", (e) => { const c = e.target.closest("[data-item-id]"); if (c) { dragId = c.dataset.itemId; e.dataTransfer?.setData("text/plain", dragId); } });
  listEl.addEventListener("dragover", (e) => { const col = e.target.closest("[data-drop-status]"); if (col) { e.preventDefault(); col.style.outline = "2px dashed var(--on-accent)"; } });
  listEl.addEventListener("dragleave", (e) => { const col = e.target.closest("[data-drop-status]"); if (col) col.style.outline = ""; });
  listEl.addEventListener("drop", async (e) => {
    const col = e.target.closest("[data-drop-status]");
    if (!col) return;
    e.preventDefault(); col.style.outline = "";
    const id = dragId || e.dataTransfer?.getData("text/plain"); dragId = null;
    if (id) { await api.updateItemsById(id, { status: col.dataset.dropStatus }); toast(`Moved to ${col.dataset.dropStatus}`); renderRoadmap(); }
  });

  $("view-board")?.addEventListener("click", () => { syncMode("board"); renderRoadmap(); });
  $("view-list")?.addEventListener("click", () => { syncMode("list"); renderRoadmap(); });
  for (const [id, val] of [["filter-all", ""], ["filter-planned", "planned"], ["filter-progress", "in-progress"], ["filter-shipped", "shipped"]]) {
    $(id)?.addEventListener("click", () => {
      state.status = val;
      for (const b of ["filter-all", "filter-planned", "filter-progress", "filter-shipped"]) $(b)?.setAttribute("data-variant", b === id ? "primary" : "ghost");
      renderRoadmap();
    });
  }
  const bind = (id, key) => { const el = $(id); if (el) { el.value = state[key]; el.addEventListener(el.tagName === "INPUT" ? "input" : "change", (e) => { state[key] = e.target.value.trim(); renderRoadmap(); }); } };
  bind("search-input", "q"); bind("category-filter", "category"); bind("priority-filter", "priority"); bind("milestone-filter", "milestone"); bind("sort-select", "sort");
  syncMode(state.view);
  renderRoadmap();
}

async function bindIssueDetailView(id) {
  await ensureBootstrapped(); await syncStats();
  const d = await api.getRenderIssueById(id).catch(() => null);
  if (!d?.item) { toast("Issue not found", "danger"); return window.OniyaRouter?.go("/"); }
  const { item, key } = d;
  const ct = document.querySelector("#issue-main-card .on-card-title");
  if (ct) ct.textContent = `${key} — ${item.title}`;
  $("issue-key-badge").textContent = key;
  $("issue-breadcrumb").innerHTML = d.breadcrumbHtml;
  $("issue-stepper").innerHTML = d.stepperHtml;
  $("d-comments").innerHTML = d.commentsHtml;
  $("d-title").value = item.title || ""; $("d-desc").value = item.description || "";
  $("d-requester").value = item.requester || "Internal"; $("d-owner").value = item.owner || "Core Team";
  $("d-cat").value = item.category || "Feature"; $("d-pri").value = item.priority || "medium";
  $("d-status").value = item.status || "planned"; $("d-mile").value = item.milestone || "Q1 2026";
  $("d-meta").textContent = `Key: ${key}`;
  if ($("issue-back-btn")) $("issue-back-btn").innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Roadmap';
  if ($("issue-copy-link")) $("issue-copy-link").innerHTML = '<i class="on-icon on-icon-copy" aria-hidden="true"></i> Copy Link';
  const syncV = (v) => { if ($("issue-upvote-btn")) { $("issue-upvote-btn").innerHTML = `<i class="on-icon on-icon-chevron-up" aria-hidden="true"></i> ${v}`; $("issue-upvote-btn").dataset.variant = getVoted().has(item.id) ? "primary" : ""; } };
  syncV(Number(item.votes) || 0);
  $("issue-upvote-btn")?.addEventListener("click", async () => { syncV((await toggleVote(item.id)).votes); syncStats(); });
  $("issue-copy-link")?.addEventListener("click", () => { navigator.clipboard?.writeText(location.href).catch(() => {}); toast("Permalink copied"); });
  $("issue-detail-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api.updateItemsById(item.id, { title: $("d-title").value.trim(), description: $("d-desc").value.trim(), requester: $("d-requester").value.trim(), owner: $("d-owner").value.trim(), category: $("d-cat").value, priority: $("d-pri").value, status: $("d-status").value, milestone: $("d-mile").value });
    toast("Issue saved"); bindIssueDetailView(item.id);
  });
  $("d-delete-btn")?.addEventListener("click", async () => { await api.deleteItemsById(item.id); toast("Issue deleted"); window.OniyaRouter?.go("/"); });
  $("issue-comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = $("d-comment-input"), text = inp.value.trim(); if (!text) return;
    await api.createItemsByIdComments(item.id, { text }); inp.value = "";
    $("d-comments").innerHTML = (await api.getRenderIssueById(item.id)).commentsHtml;
    toast("Update posted");
  });
}

async function bindReleaseDetailView(rawVer) {
  if ($("release-back-btn")) $("release-back-btn").innerHTML = '<i class="on-icon on-icon-arrow-left" aria-hidden="true"></i> Back to Changelog';
  await ensureBootstrapped(); await syncStats();
  const d = await api.getRenderReleaseByVersion(decodeURIComponent(rawVer || "")).catch(() => null);
  if (!d) return;
  $("release-version-badge").textContent = d.release.version;
  const ct = document.querySelector("#release-summary-card .on-card-title");
  if (ct) ct.textContent = `${d.release.version} — ${d.release.title}`;
  $("release-detail-body").innerHTML = d.bodyHtml;
  $("release-shipped-items").innerHTML = d.shippedHtml;
}

function bindApiView() {
  api.getHealth().then((h) => { const b = $("api-health-badge"); if (b && h?.ok) { b.textContent = `API: Online (${h.version})`; b.dataset.variant = "success"; } }).catch(() => {});
  syncStats();
  $("seed-btn")?.addEventListener("click", async () => { localStorage.removeItem(CLEARED_KEY); await api.createSeed(); toast("Seeded 8 roadmap items!"); syncStats(); });
  $("export-btn")?.addEventListener("click", async () => { const d = await api.getExport(); downloadBlob("shiplog-roadmap.json", JSON.stringify(d, null, 2), "application/json"); toast(`Exported ${d.length} items`); });
  $("export-csv-btn")?.addEventListener("click", async () => { downloadBlob("shiplog-roadmap.csv", await api.request("GET", "/api/export?format=csv"), "text/csv"); toast("Exported CSV"); });
  $("export-feed-btn")?.addEventListener("click", async () => { downloadBlob("shiplog-feed.json", JSON.stringify(await api.getFeed(), null, 2), "application/feed+json"); toast("Exported JSON Feed 1.1"); });
  $("import-btn")?.addEventListener("click", () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/json";
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; try { const r = await api.createImport(JSON.parse(await f.text())); localStorage.removeItem(CLEARED_KEY); toast(`Imported ${r.imported} items`); syncStats(); } catch (err) { toast(`Import failed: ${err.message}`, "danger"); } };
    inp.click();
  });
  $("clear-btn")?.addEventListener("click", async () => { await api.createClear(); saveVoted(new Set()); localStorage.setItem(CLEARED_KEY, "1"); toast("Cleared all roadmap items"); syncStats(); });
  $("api-try-btn")?.addEventListener("click", async () => {
    const ep = $("api-try-select")?.value || "/api/health";
    const out = $("api-try-output");
    if (!out) return;
    const res = await fetch(ep);
    const txt = await res.text();
    let formatted = txt;
    try { formatted = JSON.stringify(JSON.parse(txt), null, 2); } catch {}
    out.innerHTML = `<pre class="on-code on-text-xs" style="max-height:14rem;overflow:auto;margin:0"><code>${formatted.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]))}</code></pre>`;
  });
}

const dt = $("density-toggle"), sb = $("app-sidebar");
if (dt) {
  dt.checked = document.documentElement.getAttribute("data-on-density") === "compact";
  dt.addEventListener("change", () => { if (dt.checked) { document.documentElement.setAttribute("data-on-density", "compact"); localStorage.setItem("on-density", "compact"); } else { document.documentElement.removeAttribute("data-on-density"); localStorage.removeItem("on-density"); } });
}
$("mobile-menu-btn")?.addEventListener("click", () => { if (sb) sb.dataset.open = sb.dataset.open === "true" ? "false" : "true"; });
sb?.addEventListener("click", (e) => { if (e.target.closest("[data-on-link], [data-quick-view], #open-new-modal-btn")) sb.dataset.open = "false"; });
$("open-new-modal-btn")?.addEventListener("click", () => openNewModal());
$("mobile-fab-btn")?.addEventListener("click", () => openNewModal());
document.addEventListener("click", (e) => {
  const qv = e.target.closest("[data-quick-view]"); if (!qv) return;
  const m = qv.dataset.quickView;
  state = { ...state, quick: m === "urgent" || m === "voted" ? m : "", milestone: m === "q1" ? "Q1 2026" : "all", priority: "all", category: "all", status: "" };
  if (window.OniyaRouter?.currentPath() !== "/") window.OniyaRouter?.go("/"); else bindRoadmapView();
});
function openCommandPalette() {
  let dlg = $("cmd-palette");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "cmd-palette";
    dlg.className = "on-cmd";
    dlg.innerHTML = `
      <div class="on-cmd-head" style="display:flex;align-items:center;gap:0.65rem;padding:0 0.95rem;border-bottom:1px solid var(--on-border)"><i class="on-icon on-icon-search" style="color:var(--on-fg-muted);flex-shrink:0" aria-hidden="true"></i><input id="cmd-input" class="on-cmd-input" style="border-bottom:0;padding-left:0;flex:1" placeholder="Jump to page, switch theme, or run action..." /></div>
      <div id="cmd-list" class="on-cmd-list"></div>
    `;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    const actions = [
      { label: "Go to Roadmap", run: () => window.OniyaRouter?.go("/") },
      { label: "Go to Changelog", run: () => window.OniyaRouter?.go("/changelog") },
      { label: "Go to Insights", run: () => window.OniyaRouter?.go("/insights") },
      { label: "Go to API & Data", run: () => window.OniyaRouter?.go("/api") },
      { label: "New Roadmap Request", run: () => openNewModal() },
      { label: "Switch to Kanban Board", run: () => { state.view = "board"; window.OniyaRouter?.go("/"); } },
      { label: "Switch to Table List", run: () => { state.view = "list"; window.OniyaRouter?.go("/"); } },
      { label: "Toggle Light / Dark Theme", run: () => document.querySelector("[data-on-theme-toggle]")?.click() },
      { label: "Apply Preset: Minimal", run: () => window.Oniya?.setPreset("minimal") },
      { label: "Apply Preset: Swiss", run: () => window.Oniya?.setPreset("swiss") },
      { label: "Apply Preset: Obsidian", run: () => window.Oniya?.setPreset("obsidian") },
      { label: "Apply Preset: Blueprint", run: () => window.Oniya?.setPreset("blueprint") },
      { label: "Apply Preset: Platinum", run: () => window.Oniya?.setPreset("platinum") },
    ];
    let selIdx = 0;
    const renderCmds = (q = "") => {
      const list = $("cmd-list");
      const filtered = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
      selIdx = Math.max(0, Math.min(selIdx, Math.max(0, filtered.length - 1)));
      list.innerHTML = filtered.map((a, i) => `<button class="on-cmd-item" type="button" data-cmd-idx="${actions.indexOf(a)}" style="${i === selIdx ? "background:var(--on-surface-muted)" : ""}">${a.label}</button>`).join("") || '<div class="on-text-xs on-muted" style="padding:0.75rem">No matching commands</div>';
      list.children[selIdx]?.scrollIntoView({ block: "nearest" });
    };
    $("cmd-input").addEventListener("input", (e) => { selIdx = 0; renderCmds(e.target.value); });
    $("cmd-input").addEventListener("keydown", (e) => {
      const items = $("cmd-list")?.querySelectorAll("[data-cmd-idx]");
      if (!items?.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); selIdx = (selIdx + 1) % items.length; renderCmds($("cmd-input").value); }
      else if (e.key === "ArrowUp") { e.preventDefault(); selIdx = (selIdx - 1 + items.length) % items.length; renderCmds($("cmd-input").value); }
      else if (e.key === "Enter") { e.preventDefault(); items[selIdx]?.click(); }
    });
    $("cmd-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (!btn) return;
      dlg.close();
      actions[Number(btn.dataset.cmdIdx)]?.run();
    });
    dlg._render = () => { selIdx = 0; renderCmds(""); };
  }
  $("cmd-input").value = "";
  dlg._render("");
  dlg.showModal();
  $("cmd-input").focus();
}

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openCommandPalette();
    return;
  }
  if (e.target.matches("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); $("search-input")?.focus(); }
  else if (e.key.toLowerCase() === "n") { e.preventDefault(); openNewModal(); }
  else if (e.key.toLowerCase() === "b") { state.view = "board"; bindRoadmapView(); }
  else if (e.key.toLowerCase() === "l") { state.view = "list"; bindRoadmapView(); }
  else if (e.key.toLowerCase() === "o") { window.open("./openapi.json", "_blank"); }
});

(function startRouter() {
  const router = window.OniyaRouter, view = $("router-view");
  if (!router || !view) return setTimeout(startRouter, 20);
  for (const [p, pg] of Object.entries(routes)) if (p !== "/issue" && p !== "/release") router.register(p, () => { document.title = pg.title; return pg.html; });
  if (routes["/issue"]) router.register("/issue/:id", () => { document.title = routes["/issue"].title; return routes["/issue"].html; });
  if (routes["/release"]) router.register("/release/:id", () => { document.title = routes["/release"].title; return routes["/release"].html; });
  window.addEventListener("oniya:route", (e) => {
    const p = e.detail?.path || "/";
    if (p === "/") bindRoadmapView(); else if (p === "/changelog") renderChangelog(); else if (p === "/insights") renderInsights();
    else if (p === "/api") bindApiView(); else if (p.startsWith("/issue/")) bindIssueDetailView(p.slice(7)); else if (p.startsWith("/release/")) bindReleaseDetailView(p.slice(9));
  });
  router.start({ view, mode: "hash", transition: "fade", fetchFallback: false, notFound: (p) => { const k = p.startsWith("/issue/") ? "/issue" : p.startsWith("/release/") ? "/release" : "/"; document.title = routes[k].title; return routes[k].html; } });
})();
