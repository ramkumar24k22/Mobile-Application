async function loadLandingData() {
  try {
    const [statsRes, issuesRes, healthRes] = await Promise.all([
      fetch('/api/stats'),
      fetch('/api/issues'),
      fetch('/api/health'),
    ]);

    if (statsRes.ok) {
      const stats = await statsRes.json();
      document.getElementById('stat-issues').textContent = stats.totalIssues;
      document.getElementById('stat-projects').textContent = stats.totalProjects;
      document.getElementById('stat-prs').textContent = stats.totalContributions;
    }

    if (healthRes.ok) {
      const health = await healthRes.json();
      const badge = document.getElementById('live-status-badge');
      if (health.java && health.java.status === 'ok') {
        badge.textContent = 'Java + Node Online';
      } else {
        badge.textContent = 'API Online';
      }
    }

    if (issuesRes.ok) {
      const { issues } = await issuesRes.json();
      const container = document.getElementById('landing-issues-grid');
      const featured = (issues || []).slice(0, 4);
      container.innerHTML = featured
        .map(
          (issue) => `
          <article class="card card-hover">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
              <span class="issue-repo">${escapeHtml(issue.repo)}</span>
              <span class="badge badge-green">${escapeHtml(issue.matchScore)}% match</span>
            </div>
            <h3 style="margin-bottom:8px;">${escapeHtml(issue.title)}</h3>
            <p style="margin-bottom:14px;">${escapeHtml(issue.description)}</p>
            <div class="tag-row">
              <span class="badge badge-blue">${escapeHtml(issue.language)}</span>
              <span class="badge badge-purple">${escapeHtml(issue.difficulty)}</span>
              <span class="badge">~${issue.estimatedMinutes} min</span>
            </div>
          </article>
        `
        )
        .join('');
    }
  } catch (err) {
    console.error('Failed to load landing preview:', err);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', loadLandingData);
