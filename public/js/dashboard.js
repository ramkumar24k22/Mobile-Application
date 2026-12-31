const VIEW_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Track your open-source progress and next PR',
  },
  issues: {
    title: 'Explore Issues',
    subtitle: 'Search, filter, sort, paginate, and save GitHub issues',
  },
  'project-guide': {
    title: 'Project Guide',
    subtitle: 'Quickstart commands and architecture maps for starter repos',
  },
  'contribution-guide': {
    title: 'Contribution Guide',
    subtitle: 'Step-by-step Git workflow and Java-powered PR readiness checker',
  },
  'my-contribution': {
    title: 'My Contribution',
    subtitle: 'Log, update, and manage your open-source pull requests',
  },
  profile: {
    title: 'Profile',
    subtitle: 'Manage your developer identity and preferred languages',
  },
};

const AVAILABLE_LANGUAGES = ['Java', 'HTML', 'CSS', 'JavaScript', 'React.js'];

const state = {
  profile: null,
  stats: null,
  issues: [],
  contributions: [],
  preferredLanguages: ['Java', 'JavaScript', 'React.js'],
  issueSource: 'github', // 'github' | 'local' | 'saved'
  page: 1,
  limit: 6,
  sort: 'match',
  pagination: null,
  savedCount: 0,
};

let searchDebounceTimer = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getInitials(name = 'FP') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'FP';
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('Copied command to clipboard'));
  } else {
    showToast('Copy: ' + text);
  }
}

function updateSavedCountBadges(count) {
  state.savedCount = Number(count ?? state.savedCount ?? 0);
  const pill = document.getElementById('saved-tab-count');
  if (pill) pill.textContent = state.savedCount;
  const kpi = document.getElementById('kpi-bookmarked');
  if (kpi) kpi.textContent = state.savedCount;
}

/* ---------- Language Preference Chips ---------- */
function renderLanguageChips() {
  const buildHtml = (context) =>
    AVAILABLE_LANGUAGES.map((lang) => {
      const selected = state.preferredLanguages.includes(lang);
      return `
        <button
          type="button"
          class="lang-chip ${selected ? 'selected' : ''}"
          data-lang="${escapeHtml(lang)}"
          data-context="${context}"
          aria-pressed="${selected}"
        >
          <span class="lang-chip-dot"></span>
          <span>${escapeHtml(lang)}</span>
        </button>
      `;
    }).join('');

  const issuesEl = document.getElementById('issues-lang-chips');
  const profileEl = document.getElementById('profile-lang-chips');
  if (issuesEl) issuesEl.innerHTML = buildHtml('issues');
  if (profileEl) profileEl.innerHTML = buildHtml('profile');

  document.querySelectorAll('.lang-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      if (state.preferredLanguages.includes(lang)) {
        if (state.preferredLanguages.length === 1) {
          showToast('Keep at least one preferred language selected.');
          return;
        }
        state.preferredLanguages = state.preferredLanguages.filter((l) => l !== lang);
      } else {
        state.preferredLanguages = [...state.preferredLanguages, lang];
      }
      renderLanguageChips();
      if (btn.dataset.context === 'issues') {
        state.page = 1;
        loadIssues();
      }
    });
  });
}

async function saveLanguagePreferences() {
  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      preferredLanguages: state.preferredLanguages,
    }),
  });
  if (res.ok) {
    showToast(`Saved languages: ${state.preferredLanguages.join(', ')}`);
    state.page = 1;
    await Promise.all([loadProfile(), loadIssues()]);
  }
}

/* ---------- Navigation ---------- */
function switchView(viewId) {
  if (!VIEW_META[viewId]) viewId = 'dashboard';

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewId);
  });

  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${viewId}`);
  });

  document.getElementById('topbar-title').textContent = VIEW_META[viewId].title;
  document.getElementById('topbar-subtitle').textContent = VIEW_META[viewId].subtitle;

  if (window.location.hash !== `#${viewId}`) {
    history.replaceState(null, '', `#${viewId}`);
  }

  closeMobileSidebar();
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('open');
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jump));
  });

  document.getElementById('menu-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-overlay').classList.add('open');
  });

  document.getElementById('sidebar-close').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-overlay').addEventListener('click', closeMobileSidebar);

  const initialHash = window.location.hash.replace('#', '');
  if (VIEW_META[initialHash]) {
    switchView(initialHash);
  }
}

/* ---------- API Loaders ---------- */
async function loadHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const pill = document.getElementById('java-status-pill');
    if (data.java?.status === 'ok') {
      pill.textContent = `Java ${data.java.javaVersion} + Node`;
      pill.className = 'badge badge-green hide-xs';
    } else {
      pill.textContent = 'Node API Active';
      pill.className = 'badge badge-yellow hide-xs';
    }
  } catch {
    document.getElementById('java-status-pill').textContent = 'Offline';
  }
}

async function loadStats() {
  const res = await fetch('/api/stats');
  const stats = await res.json();
  state.stats = stats;

  document.getElementById('kpi-prs').textContent = stats.totalContributions;
  document.getElementById('kpi-prs-sub').textContent = `Goal: ${stats.goalPrs} pull requests`;
  document.getElementById('kpi-merged').textContent = stats.mergedPrs;
  document.getElementById('kpi-xp').textContent = stats.metrics.xp;
  document.getElementById('kpi-tier').textContent = stats.metrics.tier;
  updateSavedCountBadges(stats.bookmarkedIssues);
  document.getElementById('kpi-claimed-sub').textContent = `${stats.claimedIssues} currently claimed`;

  document.getElementById('xp-progress-label').textContent = `${stats.metrics.progressPercent}%`;
  document.getElementById('xp-progress-bar').style.width = `${stats.metrics.progressPercent}%`;
  document.getElementById('xp-progress-text').textContent =
    `${stats.metrics.xp} / ${stats.metrics.nextTierXp} XP toward next contributor tier.`;
  document.getElementById('streak-days').textContent = `${stats.metrics.streakDays} days`;
  document.getElementById('engine-source').textContent = stats.metrics.computedBy;

  document.getElementById('sidebar-tier').textContent = stats.metrics.tier;
  document.getElementById('profile-card-tier').textContent = stats.metrics.tier;
  document.getElementById('nav-contrib-count').textContent = stats.totalContributions;
}

function renderIssueCard(issue) {
  const githubUrl = issue.url || `https://github.com/${issue.repo}`;
  const labelBadges = (issue.labels || [])
    .map((lb) => {
      const lower = String(lb).toLowerCase();
      const cls = lower.includes('good first')
        ? 'badge-green'
        : lower.includes('help wanted')
          ? 'badge-purple'
          : '';
      return `<span class="badge ${cls}">${escapeHtml(lb)}</span>`;
    })
    .join('');

  return `
    <article class="issue-card">
      <div class="issue-top">
        <div style="min-width:0;">
          <div class="issue-repo">
            <a href="https://github.com/${escapeHtml(issue.repo)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-muted);">${escapeHtml(issue.repo)}</a>
            · ${escapeHtml(issue.id)}
            ${issue.updatedAt ? `· updated ${escapeHtml(issue.updatedAt)}` : ''}
          </div>
          <div class="issue-title">
            <a href="${escapeHtml(githubUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);">
              ${escapeHtml(issue.title)}
            </a>
          </div>
        </div>
        <span class="badge badge-green">${escapeHtml(issue.matchScore ?? 85)}% match</span>
      </div>

      <p style="font-size:0.9rem; color:var(--text-muted);">${escapeHtml(issue.description)}</p>

      <div class="issue-meta">
        <div class="tag-row">
          <span class="badge badge-blue">${escapeHtml(issue.language)}</span>
          ${labelBadges || `<span class="badge badge-purple">${escapeHtml(issue.difficulty || 'Beginner')}</span>`}
          <span class="badge">💬 ${issue.comments ?? 0}</span>
          ${issue.stars ? `<span class="badge">★ ${issue.stars}</span>` : ''}
        </div>
        <div class="issue-link-row">
          <button
            type="button"
            class="btn btn-sm ${issue.bookmarked ? 'btn-blue' : 'btn-secondary'}"
            onclick="toggleSaveIssue('${escapeHtml(issue.id)}')"
          >
            ${issue.bookmarked ? '★ Saved' : '☆ Save'}
          </button>
          <a
            class="btn btn-sm btn-primary"
            href="${escapeHtml(githubUrl)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open on GitHub ↗
          </a>
        </div>
      </div>
    </article>
  `;
}

function showSourceBanner(type, html) {
  const banner = document.getElementById('issues-source-banner');
  if (!banner) return;
  banner.style.display = 'flex';
  banner.className = `status-banner ${type}`;
  banner.innerHTML = html;
}

function renderPagination(pagination) {
  const bar = document.getElementById('issues-pagination');
  if (!bar) return;
  if (!pagination || pagination.totalItems === 0) {
    bar.style.display = 'none';
    return;
  }

  const start = (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.totalItems, pagination.page * pagination.limit);

  const pageButtons = [];
  for (let p = 1; p <= pagination.totalPages; p++) {
    pageButtons.push(
      `<button type="button" class="page-btn ${p === pagination.page ? 'active' : ''}" data-page="${p}">${p}</button>`
    );
  }

  bar.style.display = 'flex';
  bar.innerHTML = `
    <div class="pagination-info">
      Showing <strong>${start}–${end}</strong> of <strong>${pagination.totalItems}</strong> issues · Page ${pagination.page} of ${pagination.totalPages}
    </div>
    <div class="pagination-controls">
      <button type="button" class="page-btn" data-page="${pagination.page - 1}" ${pagination.hasPrev ? '' : 'disabled'}>← Prev</button>
      ${pageButtons.join('')}
      <button type="button" class="page-btn" data-page="${pagination.page + 1}" ${pagination.hasNext ? '' : 'disabled'}>Next →</button>
    </div>
  `;

  bar.querySelectorAll('.page-btn[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPage = Number(btn.dataset.page);
      if (targetPage >= 1 && targetPage <= pagination.totalPages && targetPage !== state.page) {
        state.page = targetPage;
        loadIssues();
      }
    });
  });
}

async function loadIssues() {
  const q = document.getElementById('issues-search').value.trim();
  const label = document.getElementById('issues-label').value;
  const difficulty = document.getElementById('issues-difficulty').value;
  state.sort = document.getElementById('issues-sort').value;
  state.limit = Number(document.getElementById('issues-limit').value) || 6;

  const listEl = document.getElementById('issues-list-container');
  listEl.innerHTML = `<div class="card"><p>Loading ${
    state.issueSource === 'github'
      ? 'live open issues from GitHub REST API'
      : state.issueSource === 'saved'
        ? 'your saved issues'
        : 'curated starter issues'
  }...</p></div>`;

  let endpoint = '';
  const params = new URLSearchParams({
    q,
    sort: state.sort,
    page: String(state.page),
    limit: String(state.limit),
  });

  if (state.issueSource === 'github') {
    params.set('languages', state.preferredLanguages.join(','));
    params.set('label', label);
    params.set('difficulty', difficulty);
    endpoint = `/api/github/issues?${params.toString()}`;
  } else if (state.issueSource === 'saved') {
    endpoint = `/api/saved-issues?${params.toString()}`;
  } else {
    params.set('label', label);
    params.set('difficulty', difficulty);
    endpoint = `/api/issues?${params.toString()}`;
  }

  try {
    const res = await fetch(endpoint);
    const data = await res.json();
    const issues = data.issues || [];

    state.issues = issues;
    state.pagination = data.pagination || null;
    if (data.savedCount !== undefined) {
      updateSavedCountBadges(data.savedCount);
    }
    document.getElementById('nav-issues-count').textContent = state.pagination?.totalItems ?? issues.length;

    if (state.issueSource === 'github') {
      if (data.source === 'github') {
        showSourceBanner(
          'success',
          `<span><strong>Live GitHub REST API</strong> · ${state.pagination?.totalItems || issues.length} loaded (${data.totalCount?.toLocaleString?.() || issues.length} matching on GitHub) for <strong>${escapeHtml(state.preferredLanguages.join(', '))}</strong></span>
           <span class="badge badge-green">${data.cached ? 'Cached' : 'Fresh'}</span>`
        );
      } else {
        showSourceBanner(
          'warning',
          `<span><strong>Fallback Mode:</strong> GitHub REST API unavailable (${escapeHtml(data.error || 'timeout/rate limit')}). Showing local curated issues with full search, sort &amp; pagination.</span>
           <span class="badge badge-yellow">Offline Fallback</span>`
        );
      }
    } else if (state.issueSource === 'saved') {
      showSourceBanner(
        '',
        `<span><strong>Saved Issues</strong> · Your bookmarked open-source issues stored via Express API.</span>
         <span class="badge badge-blue">${state.savedCount} saved</span>`
      );
    } else {
      showSourceBanner(
        '',
        `<span><strong>Curated Starter Issues</strong> · Beginner-friendly repositories with full search, sort &amp; pagination.</span>
         <span class="badge badge-blue">Local Store</span>`
      );
    }

    listEl.innerHTML = issues.length
      ? issues.map(renderIssueCard).join('')
      : `<div class="card"><p>${
          state.issueSource === 'saved'
            ? 'No saved issues yet. Click "☆ Save" on any issue in Live GitHub API or Curated Starter to bookmark it here.'
            : 'No issues matched your filters. Try adjusting your search, labels, or languages.'
        }</p></div>`;

    renderPagination(state.pagination);

    const recEl = document.getElementById('dashboard-recommended-issues');
    if (recEl && state.page === 1 && !q && issues.length) {
      recEl.innerHTML = issues.slice(0, 3).map(renderIssueCard).join('');
    }
  } catch (err) {
    showSourceBanner('warning', `<span>Failed to load issues: ${escapeHtml(err.message)}</span>`);
    listEl.innerHTML = `<div class="card"><p>Unable to load issues right now. Please try again.</p></div>`;
    renderPagination(null);
  }
}

async function toggleSaveIssue(id) {
  const issue = state.issues.find((i) => String(i.id) === String(id));
  if (!issue) return;

  if (issue.bookmarked) {
    const res = await fetch(`/api/saved-issues/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      updateSavedCountBadges(data.savedCount);
      showToast(`Removed ${id} from Saved Issues`);
    }
  } else {
    const res = await fetch('/api/saved-issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issue }),
    });
    if (res.ok) {
      const data = await res.json();
      updateSavedCountBadges(data.savedCount);
      showToast(`Saved ${id} to Saved Issues`);
    }
  }

  await Promise.all([loadIssues(), loadStats()]);
}

async function loadProjectGuides() {
  const res = await fetch('/api/guides/projects');
  const { projects } = await res.json();
  const grid = document.getElementById('project-guides-grid');

  grid.innerHTML = projects
    .map(
      (proj) => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
          <h3 style="font-family:var(--font-mono); font-size:0.96rem;">${escapeHtml(proj.name)}</h3>
          <span class="badge badge-purple">${escapeHtml(proj.difficulty)}</span>
        </div>
        <p style="margin-bottom:14px;">${escapeHtml(proj.description)}</p>
        <div class="tag-row" style="margin-bottom:14px;">
          ${proj.stack.map((tech) => `<span class="badge badge-blue">${escapeHtml(tech)}</span>`).join('')}
          <span class="badge">Setup: ${escapeHtml(proj.setupTime)}</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">
          ${proj.commands
            .map(
              (cmd) => `
              <div class="code-box">
                <code>${escapeHtml(cmd)}</code>
                <button class="btn btn-ghost btn-sm" onclick="copyText('${escapeHtml(cmd).replace(/'/g, "\\'")}')">Copy</button>
              </div>
            `
            )
            .join('')}
        </div>
        <div style="font-size:0.82rem; color:var(--text-muted);">
          Key folders: ${proj.keyFolders.map((f) => `<code style="color:var(--accent-blue);">${escapeHtml(f)}</code>`).join(', ')}
        </div>
      </article>
    `
    )
    .join('');
}

async function loadContributionGuide() {
  const res = await fetch('/api/guides/contribution');
  const { steps } = await res.json();
  const list = document.getElementById('contribution-steps-list');

  list.innerHTML = steps
    .map(
      (s) => `
      <article class="card">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
          <span class="step-num" style="margin-bottom:0;">${s.step}</span>
          <h3 style="margin-bottom:0;">${escapeHtml(s.title)}</h3>
        </div>
        <p style="margin-bottom:12px;">${escapeHtml(s.summary)}</p>
        <div class="code-box" style="margin-bottom:10px;">
          <code>${escapeHtml(s.command)}</code>
          <button class="btn btn-ghost btn-sm" onclick="copyText('${escapeHtml(s.command).replace(/'/g, "\\'")}')">Copy</button>
        </div>
        <div style="font-size:0.82rem; color:var(--accent-green);">Tip: ${escapeHtml(s.tip)}</div>
      </article>
    `
    )
    .join('');
}

function statusBadge(status) {
  if (status === 'Merged') return '<span class="badge badge-purple">Merged</span>';
  if (status === 'Open') return '<span class="badge badge-green">Open</span>';
  return '<span class="badge badge-yellow">Draft</span>';
}

async function loadContributions() {
  const res = await fetch('/api/contributions');
  const { contributions } = await res.json();
  state.contributions = contributions;

  document.getElementById('contrib-table-count').textContent = `${contributions.length} items`;

  const tbody = document.getElementById('contributions-tbody');
  tbody.innerHTML = contributions
    .map(
      (c) => `
      <tr>
        <td>
          <div style="color:var(--text-primary); font-weight:600;">${escapeHtml(c.title)}</div>
          <div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(c.prNumber || c.id)} ${c.notes ? '· ' + escapeHtml(c.notes) : ''}</div>
        </td>
        <td style="font-family:var(--font-mono); font-size:0.82rem;">${escapeHtml(c.repo)}</td>
        <td style="font-family:var(--font-mono); font-size:0.82rem; color:var(--accent-blue);">${escapeHtml(c.branch)}</td>
        <td>${statusBadge(c.status)}</td>
        <td style="white-space:nowrap;">${escapeHtml(c.date)}</td>
        <td style="white-space:nowrap;">
          <div class="tag-row">
            ${c.status !== 'Merged' ? `<button class="btn btn-sm btn-secondary" onclick="advanceContribution('${escapeHtml(c.id)}', '${c.status === 'Draft' ? 'Open' : 'Merged'}')">${c.status === 'Draft' ? 'Mark Open' : 'Mark Merged'}</button>` : ''}
            <button class="btn btn-sm btn-danger" onclick="deleteContribution('${escapeHtml(c.id)}')">Delete</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  const recentEl = document.getElementById('dashboard-recent-prs');
  recentEl.innerHTML = contributions
    .slice(0, 3)
    .map(
      (c) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-canvas-inset); border:1px solid var(--border-muted); border-radius:var(--radius-sm);">
        <div style="min-width:0;">
          <div style="color:var(--text-primary); font-size:0.86rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.title)}</div>
          <div style="color:var(--text-muted); font-size:0.76rem; font-family:var(--font-mono);">${escapeHtml(c.repo)}</div>
        </div>
        ${statusBadge(c.status)}
      </div>
    `
    )
    .join('');
}

async function advanceContribution(id, nextStatus) {
  await fetch(`/api/contributions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: nextStatus }),
  });
  showToast(`Contribution updated to ${nextStatus}`);
  await Promise.all([loadContributions(), loadStats()]);
}

async function deleteContribution(id) {
  await fetch(`/api/contributions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  showToast('Contribution removed');
  await Promise.all([loadContributions(), loadStats()]);
}

async function loadProfile() {
  const res = await fetch('/api/profile');
  const { profile } = await res.json();
  state.profile = profile;
  state.preferredLanguages = (profile.preferredLanguages && profile.preferredLanguages.length)
    ? profile.preferredLanguages.filter((l) => AVAILABLE_LANGUAGES.includes(l))
    : ['Java', 'JavaScript', 'React.js'];

  if (!state.preferredLanguages.length) {
    state.preferredLanguages = ['Java', 'JavaScript', 'React.js'];
  }

  renderLanguageChips();

  const initials = getInitials(profile.name);
  document.getElementById('sidebar-avatar').textContent = initials;
  document.getElementById('sidebar-name').textContent = profile.name;
  document.getElementById('profile-card-avatar').textContent = initials;
  document.getElementById('profile-card-name').textContent = profile.name;
  document.getElementById('profile-card-handle').textContent = profile.username;
  document.getElementById('profile-card-bio').textContent = profile.bio;
  document.getElementById('profile-card-role').textContent = profile.role;
  document.getElementById('profile-card-location').textContent = profile.location;
  document.getElementById('profile-card-email').textContent = profile.email;
  document.getElementById('profile-card-skills').innerHTML = [...new Set([...state.preferredLanguages, ...(profile.skills || [])])]
    .map((skill) => `<span class="badge badge-blue">${escapeHtml(skill)}</span>`)
    .join('');

  document.getElementById('prof-name').value = profile.name || '';
  document.getElementById('prof-username').value = profile.username || '';
  document.getElementById('prof-role').value = profile.role || '';
  document.getElementById('prof-location').value = profile.location || '';
  document.getElementById('prof-email').value = profile.email || '';
  document.getElementById('prof-goal').value = profile.goalPrs || 5;
  document.getElementById('prof-skills').value = (profile.skills || []).join(', ');
  document.getElementById('prof-bio').value = profile.bio || '';
}

function renderHeatmap() {
  const el = document.getElementById('contrib-heatmap');
  const levels = [0, 1, 2, 0, 1, 3, 2, 4, 1, 0, 2, 3, 1, 4, 2, 1, 0, 3, 2, 1, 4, 2, 3, 1, 0, 2, 3, 4];
  el.innerHTML = levels
    .map((lvl) => `<div class="contrib-cell ${lvl > 0 ? 'l' + lvl : ''}" title="Activity level ${lvl}"></div>`)
    .join('');
}

/* ---------- Forms & Event Bindings ---------- */
function bindEvents() {
  document.getElementById('refresh-issues-btn').addEventListener('click', () => {
    state.page = 1;
    loadIssues();
  });
  document.getElementById('save-lang-prefs-btn').addEventListener('click', saveLanguagePreferences);

  document.querySelectorAll('.source-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.source-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.issueSource = btn.dataset.source;
      state.page = 1;
      loadIssues();
    });
  });

  ['issues-label', 'issues-difficulty', 'issues-sort', 'issues-limit'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      state.page = 1;
      loadIssues();
    });
  });

  document.getElementById('issues-search').addEventListener('input', () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      state.page = 1;
      loadIssues();
    }, 300);
  });

  document.getElementById('issues-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchDebounceTimer);
      state.page = 1;
      loadIssues();
    }
  });

  document.getElementById('readiness-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById('pr-check-title').value,
      branch: document.getElementById('pr-check-branch').value,
      description: document.getElementById('pr-check-desc').value,
      testsAdded: document.getElementById('pr-check-tests').checked,
      issueLinked: document.getElementById('pr-check-issue').checked,
    };

    const res = await fetch('/api/readiness-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    const resultEl = document.getElementById('readiness-result');
    resultEl.style.display = 'block';
    resultEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="color:var(--text-primary);">Score: ${data.score} / 100 (${escapeHtml(data.grade)})</strong>
        <span class="badge ${data.readyToOpen ? 'badge-green' : 'badge-yellow'}">${data.readyToOpen ? 'Ready to Open' : 'Needs Polish'}</span>
      </div>
      <div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:10px;">Analyzed by ${escapeHtml(data.analyzedBy)}</div>
      <div style="display:flex; flex-direction:column; gap:6px; font-size:0.86rem; margin-bottom:12px;">
        ${(data.passed || []).map((item) => `<div style="color:var(--accent-green);">✓ ${escapeHtml(item)}</div>`).join('')}
        ${(data.suggestions || []).map((item) => `<div style="color:var(--accent-yellow);">• ${escapeHtml(item)}</div>`).join('')}
      </div>
      <div class="code-box"><code>Suggested branch: ${escapeHtml(data.suggestedBranch)}</code></div>
    `;
    showToast(`PR Readiness Score: ${data.score}/100`);
  });

  document.getElementById('contribution-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      repo: document.getElementById('contrib-repo').value,
      title: document.getElementById('contrib-title').value,
      branch: document.getElementById('contrib-branch').value,
      status: document.getElementById('contrib-status').value,
      notes: document.getElementById('contrib-notes').value,
    };

    const res = await fetch('/api/contributions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      e.target.reset();
      showToast('Contribution added!');
      await Promise.all([loadContributions(), loadStats()]);
    }
  });

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById('prof-name').value.trim(),
      username: document.getElementById('prof-username').value.trim(),
      role: document.getElementById('prof-role').value.trim(),
      location: document.getElementById('prof-location').value.trim(),
      email: document.getElementById('prof-email').value.trim(),
      goalPrs: Number(document.getElementById('prof-goal').value) || 5,
      preferredLanguages: state.preferredLanguages,
      skills: document
        .getElementById('prof-skills')
        .value.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      bio: document.getElementById('prof-bio').value.trim(),
    };

    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      showToast('Profile & language preferences saved');
      state.page = 1;
      await Promise.all([loadProfile(), loadIssues(), loadStats()]);
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  renderHeatmap();
  bindEvents();
  await loadProfile();
  await Promise.all([
    loadHealth(),
    loadStats(),
    loadIssues(),
    loadProjectGuides(),
    loadContributionGuide(),
    loadContributions(),
  ]);
});
