// ── Constants ─────────────────────────────────────────────
const STAGES = [
  { id: 1, label: 'Wedding Shot',       location: 'FR', actor: 'Photographer',     icon: '📸', desc: 'Photographer captures all wedding event photos.' },
  { id: 2, label: 'Designer Editing',   location: 'IN', actor: 'Designer',          icon: '🎨', desc: 'Designer selects and edits all images from the shoot.' },
  { id: 3, label: 'Client Selection',   location: 'FR', actor: 'Client',            icon: '💍', desc: 'Wedding couple reviews and selects images from the edited gallery.' },
  { id: 4, label: 'Album Designed',     location: 'IN', actor: 'Designer',          icon: '📐', desc: 'Designer formats selected images into album-ready print layout.' },
  { id: 5, label: 'Print Press',        location: 'IN', actor: 'Print Press',       icon: '🖨️', desc: 'Album files sent to print press and physically printed.' },
  { id: 6, label: 'Validation',         location: 'IN', actor: 'Validation Agent',  icon: '✔️', desc: 'Validation agent inspects printed albums at the press.' },
  { id: 7, label: 'Delivered',          location: 'FR', actor: 'FedEx Agent',       icon: '📦', desc: 'FedEx collects validated albums and delivers to France.' },
];

const ROLE_STAGE_MAP = {
  admin:        [1,2,3,4,5,6,7],
  photographer: [1],
  designer:     [2,4],
  client:       [3],
  press:        [5],
  validator:    [6],
  fedex:        [7],
};

// ── State (data now lives in PostgreSQL, served by /api) ──
let projects = [];
let currentView        = 'all';
let currentStageFilter = 'all';
let activeProjectId    = null;
let activeTab          = 'timeline';

// ── API helper ────────────────────────────────────────────
async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}

async function loadProjects() {
  try {
    projects = await api('/projects');
  } catch (e) {
    alert('Could not load projects: ' + e.message);
  }
  render();
}

// ── Helpers ───────────────────────────────────────────────
// Escape anything that came from the database before putting it in innerHTML
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function today() {
  return new Date().toISOString().split('T')[0];
}
function fmtDate(s) {
  if (!s) return '—';
  const d = new Date(s + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
}
function daysSince(s) {
  if (!s) return 0;
  return Math.floor((Date.now() - new Date(s + 'T00:00:00')) / 86400000);
}
function stageLocation(stageId) {
  return STAGES[stageId - 1]?.location || '??';
}
function getRole() {
  return document.getElementById('roleSelect').value;
}

function stageBadgeHTML(stageId) {
  const s = STAGES[stageId - 1];
  const cls = stageId === 7 ? 'stage-done' : 'stage-' + stageId;
  return `<span class="stage-badge ${cls}"><span class="stage-dot"></span>${s.icon} ${s.label}</span>`;
}

function pipelineHTML(currentStage) {
  let html = '<div class="pipeline">';
  for (let i = 1; i <= 7; i++) {
    const cls = i < currentStage ? 'done' : (i === currentStage ? 'active' : '');
    html += `<div class="pip-step ${cls}" title="Stage ${i}: ${STAGES[i-1].label}"></div>`;
    if (i < 7) html += '<div class="pip-sep"></div>';
  }
  html += `<span class="pip-label">${currentStage}/7</span></div>`;
  return html;
}

function locChip(loc) {
  return loc === 'FR'
    ? '<span class="loc-chip loc-fr">🇫🇷 France</span>'
    : '<span class="loc-chip loc-in">🇮🇳 India</span>';
}

// ── Filter & view logic ───────────────────────────────────
function getFilteredProjects() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const role   = getRole();
  let list = projects;

  if (currentView === 'active')    list = list.filter(p => p.stage < 7);
  if (currentView === 'delivered') list = list.filter(p => p.stage === 7);
  if (currentView === 'france')    list = list.filter(p => stageLocation(p.stage) === 'FR');
  if (currentView === 'india')     list = list.filter(p => stageLocation(p.stage) === 'IN');
  if (currentView === 'myaction')  list = list.filter(p => ROLE_STAGE_MAP[role]?.includes(p.stage));

  if (currentStageFilter !== 'all') list = list.filter(p => p.stage === currentStageFilter);

  if (search) list = list.filter(p =>
    p.name.toLowerCase().includes(search) ||
    p.client.toLowerCase().includes(search) ||
    p.company.toLowerCase().includes(search) ||
    p.id.toLowerCase().includes(search)
  );

  const sort = document.getElementById('sortSelect').value;
  list = [...list];
  if (sort === 'date_desc')  list.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  if (sort === 'date_asc')   list.sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  if (sort === 'stage_asc')  list.sort((a,b) => a.stage - b.stage);
  if (sort === 'stage_desc') list.sort((a,b) => b.stage - a.stage);
  if (sort === 'name_asc')   list.sort((a,b) => a.name.localeCompare(b.name));

  return list;
}

// ── Render stats ──────────────────────────────────────────
function renderStats() {
  const total     = projects.length;
  const active    = projects.filter(p => p.stage < 7).length;
  const delivered = projects.filter(p => p.stage === 7).length;
  const role = getRole();
  const myAction  = projects.filter(p => ROLE_STAGE_MAP[role]?.includes(p.stage)).length;

  document.getElementById('statsRow').innerHTML = `
    <div class="stat-card highlight">
      <div class="stat-label">Total Projects</div>
      <div class="stat-value">${total}</div>
      <div class="stat-sub">All time</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">In Progress</div>
      <div class="stat-value">${active}</div>
      <div class="stat-sub">Across all stages</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Delivered</div>
      <div class="stat-value text-done">${delivered}</div>
      <div class="stat-sub">To France ✓</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Needs My Action</div>
      <div class="stat-value text-accent">${myAction}</div>
      <div class="stat-sub">For your role</div>
    </div>
  `;

  document.getElementById('badge-all').textContent = total;
  const badgeActive = document.getElementById('badge-active');
  if (active > 0) { badgeActive.style.display = ''; badgeActive.textContent = active; } else { badgeActive.style.display = 'none'; }
  const badgeMy = document.getElementById('badge-myaction');
  if (myAction > 0) { badgeMy.style.display = ''; badgeMy.textContent = myAction; } else { badgeMy.style.display = 'none'; }
}

// ── Render table ──────────────────────────────────────────
function renderTable() {
  const list  = getFilteredProjects();
  const tbody = document.getElementById('projectTableBody');
  const empty = document.getElementById('emptyState');

  if (list.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = list.map(p => {
    const loc = stageLocation(p.stage);
    const lastHist = p.history.filter(h => h.date).slice(-1)[0];
    const lastDate = lastHist ? fmtDate(lastHist.date) : '—';
    const days = daysSince(p.createdAt);
    return `
      <tr onclick="openProject('${esc(p.id)}')">
        <td>
          <div class="proj-name">${esc(p.name)}</div>
          <div class="proj-client">${esc(p.client)} · <span style="color:var(--muted)">${esc(p.company)}</span></div>
        </td>
        <td class="proj-date">${fmtDate(p.weddingDate)}</td>
        <td>${stageBadgeHTML(p.stage)}</td>
        <td>${pipelineHTML(p.stage)}</td>
        <td>${locChip(loc)}</td>
        <td class="proj-date">${lastDate}</td>
        <td><span style="font-size:12px;color:var(--muted)">${days}d</span></td>
      </tr>`;
  }).join('');
}

function render() {
  renderStats();
  renderTable();
}

// ── View switching ────────────────────────────────────────
const VIEW_TITLES = {
  all: 'All Projects', active: 'Active Projects', delivered: 'Delivered Albums',
  france: 'France Stage', india: 'India Stage', myaction: 'Needs My Action'
};
function setView(v) {
  currentView = v;
  document.getElementById('viewTitle').textContent = VIEW_TITLES[v] || v;
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  event.currentTarget.classList.add('active');
  render();
}

function setStageFilter(v, el) {
  currentStageFilter = v;
  document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  renderTable();
}

function onRoleChange() { render(); }

// ── New project ───────────────────────────────────────────
function openNewProject() {
  document.getElementById('np_weddingDate').value = today();
  document.getElementById('newProjModal').style.display = 'flex';
}
function closeDetailModal2(e) {
  if (e.target === document.getElementById('newProjModal')) closeModal('newProjModal');
}
async function createProject() {
  const name   = document.getElementById('np_name').value.trim();
  const client = document.getElementById('np_client').value.trim();
  const wDate  = document.getElementById('np_weddingDate').value;
  if (!name || !client || !wDate) { alert('Please fill in Project Name, Client Name, and Wedding Date.'); return; }

  const body = {
    name,
    client,
    weddingDate:  wDate,
    company:      document.getElementById('np_company').value.trim(),
    photographer: document.getElementById('np_photographer').value.trim(),
    location:     document.getElementById('np_location').value.trim(),
    albumType:    document.getElementById('np_albumType').value,
    qty:          parseInt(document.getElementById('np_qty').value) || 1,
    notes:        document.getElementById('np_notes').value.trim(),
  };

  try {
    const created = await api('/projects', { method: 'POST', body: JSON.stringify(body) });
    projects.unshift(created);
  } catch (e) {
    alert('Could not create project: ' + e.message);
    return;
  }
  closeModal('newProjModal');
  ['np_name', 'np_client', 'np_company', 'np_photographer', 'np_location', 'np_notes']
    .forEach(id => { document.getElementById(id).value = ''; });
  render();
}

// ── Project detail modal ──────────────────────────────────
function openProject(id) {
  activeProjectId = id;
  activeTab = 'timeline';
  renderDetailModal();
  switchTabUI('timeline');
  document.getElementById('detailModal').style.display = 'flex';
}
function closeDetailModal(e) {
  if (e.target === document.getElementById('detailModal')) closeModal('detailModal');
}
function closeModal(id) {
  document.getElementById(id).style.display = 'none';
}

function switchTabUI(tab) {
  activeTab = tab;
  const order = ['timeline', 'details', 'action'];
  document.querySelectorAll('.modal-tab').forEach((t, i) => t.classList.toggle('active', order[i] === tab));
  order.forEach(n => { document.getElementById('tab-' + n).style.display = n === tab ? '' : 'none'; });
}
function switchTab(tab) { switchTabUI(tab); }

function renderDetailModal() {
  const p = projects.find(x => x.id === activeProjectId);
  if (!p) return;
  const role = getRole();

  document.getElementById('dTitle').textContent = p.name;
  document.getElementById('dSub').innerHTML = `${esc(p.client)} &nbsp;·&nbsp; ${esc(p.company)} &nbsp;·&nbsp; ${esc(p.id)}`;
  document.getElementById('deleteBtn').style.display = (p.stage === 7 || role === 'admin') ? '' : 'none';

  // Timeline tab
  let tl = '<div class="timeline">';
  STAGES.forEach((s, idx) => {
    const stageNum  = s.id;
    const histEntry = p.history.find(h => h.stage === stageNum);
    const isDone    = p.stage > stageNum;
    const isActive  = p.stage === stageNum;
    const isPending = p.stage < stageNum;
    const dotCls    = isDone ? 'done' : (isActive ? 'active' : 'pending');
    const lineCls   = isDone ? 'done' : '';
    const nameCls   = isPending ? 'pending' : '';
    const loc       = s.location === 'FR' ? '🇫🇷 France' : '🇮🇳 India';

    tl += `<div class="tl-item">
      <div class="tl-left">
        <div class="tl-dot ${dotCls}">${isDone ? '✓' : stageNum}</div>
        ${idx < 6 ? `<div class="tl-line ${lineCls}"></div>` : ''}
      </div>
      <div class="tl-content">
        <div class="tl-stage-name ${nameCls}">
          ${s.icon} ${s.label}
          <span style="font-size:10px;color:var(--muted);font-weight:400">${loc}</span>
          ${isActive ? '<span style="font-size:10px;background:var(--accent-lt);color:var(--accent);border-radius:10px;padding:1px 8px;font-weight:600">● Current</span>' : ''}
        </div>
        <div class="tl-actor">${s.actor}</div>
        ${histEntry && histEntry.date
          ? `<div class="tl-meta">Completed ${fmtDate(histEntry.date)}${histEntry.actor ? ' by ' + esc(histEntry.actor) : ''}</div>`
          : (isActive ? `<div class="tl-meta" style="color:var(--accent)">In progress…</div>` : `<div class="tl-meta">Pending</div>`)
        }
        ${histEntry && histEntry.note ? `<div class="tl-note">${esc(histEntry.note)}</div>` : ''}
        <div style="font-size:11px;color:var(--muted);margin-top:2px">${s.desc}</div>
      </div>
    </div>`;
  });
  tl += '</div>';
  document.getElementById('tab-timeline').innerHTML = tl;

  // Details tab
  document.getElementById('tab-details').innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="info-key">Project ID</div><div class="info-val">${esc(p.id)}</div></div>
      <div class="info-item"><div class="info-key">Created</div><div class="info-val">${fmtDate(p.createdAt)}</div></div>
      <div class="info-item"><div class="info-key">Client</div><div class="info-val">${esc(p.client)}</div></div>
      <div class="info-item"><div class="info-key">Photography Co.</div><div class="info-val">${esc(p.company)}</div></div>
      <div class="info-item"><div class="info-key">Photographer</div><div class="info-val">${esc(p.photographer)}</div></div>
      <div class="info-item"><div class="info-key">Wedding Date</div><div class="info-val">${fmtDate(p.weddingDate)}</div></div>
      <div class="info-item"><div class="info-key">Wedding Location</div><div class="info-val">${esc(p.location)}</div></div>
      <div class="info-item"><div class="info-key">Album Type</div><div class="info-val">${esc(p.albumType)}</div></div>
      <div class="info-item"><div class="info-key">Quantity</div><div class="info-val">${p.qty} album${p.qty > 1 ? 's' : ''}</div></div>
      <div class="info-item"><div class="info-key">Days Active</div><div class="info-val">${daysSince(p.createdAt)} days</div></div>
      ${p.notes ? `<div class="info-item" style="grid-column:1/-1"><div class="info-key">Notes</div><div class="info-val">${esc(p.notes)}</div></div>` : ''}
    </div>
  `;

  buildActionTab(p, role);
}

function buildActionTab(p, role) {
  const canAct = ROLE_STAGE_MAP[role]?.includes(p.stage) || role === 'admin';
  const s = STAGES[p.stage - 1];
  let html = '';

  if (p.stage === 7) {
    html = `<div class="alert alert-success">✅ This project is fully completed and delivered.</div>`;
  } else if (!canAct) {
    html = `<div class="alert alert-info">ℹ️ The current stage (<strong>${s.label}</strong>) is handled by <strong>${s.actor}</strong>. Switch your role or wait for the next stage.</div>`;
  } else {
    html = `
      <div class="alert alert-warn">⚡ Action needed: <strong>${s.label}</strong> — This is your stage to advance.</div>
      <div class="action-panel">
        <h3>Mark Stage ${p.stage} as Complete</h3>
        <div class="action-row">
          <div class="form-group">
            <label>Your Name</label>
            <input type="text" id="act_actor" placeholder="${s.actor}"/>
          </div>
          <div class="form-group">
            <label>Completion Date</label>
            <input type="date" id="act_date" value="${today()}"/>
          </div>
        </div>
        <div class="form-group mt8">
          <label>Notes / Remarks</label>
          <textarea id="act_note" rows="2" placeholder="Optional notes for this stage…"></textarea>
        </div>
        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn btn-primary" onclick="advanceStage()">✓ Mark Complete & Advance</button>
        </div>
      </div>
    `;
  }
  document.getElementById('tab-action').innerHTML = html;
}

async function advanceStage() {
  const p = projects.find(x => x.id === activeProjectId);
  if (!p || p.stage >= 7) return;

  const body = {
    actor:    document.getElementById('act_actor')?.value.trim() || STAGES[p.stage - 1].actor,
    date:     document.getElementById('act_date')?.value || today(),
    note:     document.getElementById('act_note')?.value.trim() || '',
    tracking: document.getElementById('act_tracking')?.value.trim() || '',
  };

  try {
    const updated = await api(`/projects/${encodeURIComponent(p.id)}/advance`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    projects = projects.map(x => (x.id === updated.id ? updated : x));
  } catch (e) {
    alert('Could not advance stage: ' + e.message);
    return;
  }

  render();
  renderDetailModal();
  switchTabUI('timeline');
}

async function deleteProject() {
  const p = projects.find(x => x.id === activeProjectId);
  if (!p) return;
  const label = p.stage === 7 ? 'delivered project' : 'project';
  if (!confirm(`Delete "${p.name}"?\n\nThis ${label} will be permanently removed and cannot be undone.`)) return;

  try {
    await api(`/projects/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
  } catch (e) {
    alert('Could not delete project: ' + e.message);
    return;
  }
  projects = projects.filter(x => x.id !== activeProjectId);
  closeModal('detailModal');
  render();
}

// ── Keyboard close ────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal('detailModal');
    closeModal('newProjModal');
  }
});

// ── Init ──────────────────────────────────────────────────
loadProjects();
