/* =====================================================================
   GitHub Pages Static Mode Compatibility Layer
   Only activates when hosted on *.github.io (no Express backend present).
   When running locally on http://localhost:3000, all requests go straight
   to the real Node.js + Express.js + Java 17 backend unchanged.
   ===================================================================== */

(function () {
  if (!window.location.hostname.endsWith('github.io')) return;

  const LOCAL_STATE_KEY = 'firstpr_pages_state_v1';

  function getState() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(LOCAL_STATE_KEY) || 'null');
      if (saved && saved.profile) return saved;
    } catch {}
    return {
      profile: {
        name: 'Ramkumar',
        username: '@ram-dev',
        githubUsername: 'ramkumar24k22',
        department: 'Computer Science & Engineering',
        role: 'Full-Stack Learner',
        location: 'India',
        bio: 'Open-source learner building and shipping pull requests with FirstPR.',
        email: '',
        avatarDataUrl: '',
        goalPrs: 5,
        preferredLanguages: ['Java', 'JavaScript', 'React.js'],
        skills: ['Java', 'HTML', 'CSS', 'JavaScript', 'React.js'],
      },
      savedIssues: [],
      contributions: [],
    };
  }

  function saveState(next) {
    try {
      window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(next));
    } catch {}
  }

  function isEnglishText(text = '') {
    const s = String(text || '').trim();
    if (!s) return true;
    if (/[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(s)) {
      return false;
    }
    const letters = s.match(/\p{L}/gu) || [];
    if (!letters.length) return true;
    const latin = s.match(/[A-Za-z]/g) || [];
    return latin.length / letters.length >= 0.85;
  }

  function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const origFetch = window.fetch.bind(window);

  window.fetch = async function (input, init = {}) {
    const urlStr = typeof input === 'string' ? input : input?.url || '';
    if (!urlStr.startsWith('/api/')) {
      return origFetch(input, init);
    }

    const url = new URL(urlStr, window.location.origin);
    const p = url.pathname;
    const method = String(init.method || 'GET').toUpperCase();
    const state = getState();

    if (p === '/api/health') {
      return jsonResponse({
        status: 'ok',
        node: 'GitHub Pages Static Mode',
        githubTokenConfigured: false,
        java: { status: 'ok', javaVersion: 'Client Engine' },
      });
    }

    if (p === '/api/profile') {
      if (method === 'PUT') {
        const body = JSON.parse(init.body || '{}');
        state.profile = { ...state.profile, ...body };
        saveState(state);
      }
      return jsonResponse({
        profile: state.profile,
        availableLanguages: ['Java', 'HTML', 'CSS', 'JavaScript', 'React.js'],
      });
    }

    if (p === '/api/stats') {
      const merged = state.contributions.filter((c) => c.status === 'Merged').length;
      const open = state.contributions.filter((c) => c.status === 'Open').length;
      const drafts = state.contributions.filter((c) => c.status === 'Draft').length;
      const saved = state.savedIssues.length;
      const xp = merged * 150 + open * 60 + drafts * 25 + saved * 10;
      const tier = xp >= 1000 ? 'Core Maintainer' : xp >= 600 ? 'Open Source Regular' : xp >= 300 ? 'Rising Contributor' : 'First-Time Explorer';
      const nextTierXp = xp >= 1000 ? 1500 : xp >= 600 ? 1000 : xp >= 300 ? 600 : 300;
      return jsonResponse({
        totalIssues: 0,
        bookmarkedIssues: saved,
        claimedIssues: 0,
        totalContributions: state.contributions.length,
        mergedPrs: merged,
        openPrs: open,
        draftPrs: drafts,
        goalPrs: state.profile.goalPrs || 5,
        totalProjects: 4,
        metrics: {
          xp,
          tier,
          nextTierXp,
          progressPercent: Math.min(100, Math.round((xp * 100) / nextTierXp)),
          streakDays: Math.min(30, merged * 3 + open * 2 + drafts),
          computedBy: 'FirstPR Pages Engine',
        },
      });
    }

    if (p === '/api/guides/projects') {
      return jsonResponse({
        projects: [
          {
            id: 'PG-1',
            name: 'firstpr-community/spring-starter-kit',
            stack: ['Java 17', 'Maven', 'JUnit 5'],
            difficulty: 'Beginner',
            setupTime: '5 min',
            description: 'Clean Java template with auth helpers and unit test examples.',
            commands: ['git clone https://github.com/firstpr-community/spring-starter-kit.git', 'mvn test'],
            keyFolders: ['src/main/java', 'src/test/java'],
          },
          {
            id: 'PG-2',
            name: 'ramkumar24k22/Mobile-Application',
            stack: ['React 18', 'Tailwind CSS', 'Node.js', 'Java 17'],
            difficulty: 'Beginner',
            setupTime: '3 min',
            description: 'FirstPR full-stack contributor hub with live GitHub integration and AI Mentor.',
            commands: ['git clone https://github.com/ramkumar24k22/Mobile-Application.git', '.\\start.ps1'],
            keyFolders: ['public/', 'server/', 'java-service/'],
          },
        ],
      });
    }

    if (p === '/api/guides/contribution') {
      return jsonResponse({
        steps: [
          { step: 1, title: 'Fork & Clone', summary: 'Create your own copy on GitHub and clone locally.', command: 'git clone https://github.com/<you>/<repo>.git', tip: 'Add upstream to stay synced.' },
          { step: 2, title: 'Create a Branch', summary: 'Always work on a descriptive branch.', command: 'git checkout -b fix/my-first-pr', tip: 'Use feat/, fix/, docs/, or test/ prefixes.' },
          { step: 3, title: 'Commit Cleanly', summary: 'Use Conventional Commit messages.', command: 'git commit -m "fix: improve button contrast"', tip: 'Keep PRs small and focused.' },
          { step: 4, title: 'Push & Open PR', summary: 'Push and link the issue with Closes #id.', command: 'git push -u origin fix/my-first-pr', tip: 'Attach screenshots for UI changes.' },
        ],
      });
    }

    if (p === '/api/contributions' && method === 'GET') {
      return jsonResponse({ contributions: state.contributions });
    }
    if (p === '/api/contributions' && method === 'POST') {
      const body = JSON.parse(init.body || '{}');
      const item = {
        id: `PR-${Date.now().toString().slice(-4)}`,
        repo: body.repo,
        title: body.title,
        branch: body.branch || 'feat/contribution',
        status: body.status || 'Open',
        date: new Date().toISOString().slice(0, 10),
        notes: body.notes || '',
      };
      state.contributions.unshift(item);
      saveState(state);
      return jsonResponse({ contribution: item }, 201);
    }
    if (p.startsWith('/api/contributions/') && method === 'PATCH') {
      const id = decodeURIComponent(p.split('/').pop());
      const body = JSON.parse(init.body || '{}');
      const found = state.contributions.find((c) => c.id === id);
      if (found && body.status) found.status = body.status;
      saveState(state);
      return jsonResponse({ contribution: found });
    }
    if (p.startsWith('/api/contributions/') && method === 'DELETE') {
      const id = decodeURIComponent(p.split('/').pop());
      state.contributions = state.contributions.filter((c) => c.id !== id);
      saveState(state);
      return jsonResponse({ removedId: id });
    }

    if (p === '/api/saved-issues' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit')) || 6;
      const page = Number(url.searchParams.get('page')) || 1;
      const totalItems = state.savedIssues.length;
      return jsonResponse({
        source: 'saved',
        savedCount: totalItems,
        issues: state.savedIssues.slice((page - 1) * limit, page * limit),
        pagination: { page, limit, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)), hasPrev: page > 1, hasNext: page * limit < totalItems },
      });
    }
    if (p === '/api/saved-issues' && method === 'POST') {
      const body = JSON.parse(init.body || '{}');
      const item = { ...body.issue, bookmarked: true };
      state.savedIssues = [item, ...state.savedIssues.filter((i) => i.id !== item.id)];
      saveState(state);
      return jsonResponse({ issue: item, savedCount: state.savedIssues.length }, 201);
    }
    if (p.startsWith('/api/saved-issues/') && method === 'DELETE') {
      const id = decodeURIComponent(p.split('/').pop());
      state.savedIssues = state.savedIssues.filter((i) => i.id !== id);
      saveState(state);
      return jsonResponse({ removedId: id, savedCount: state.savedIssues.length });
    }

    if (p === '/api/github/issues') {
      const langs = (url.searchParams.get('languages') || 'Java,React.js').split(',').filter(Boolean);
      const q = url.searchParams.get('q') || '';
      const label = url.searchParams.get('label') || 'both';
      const limit = Number(url.searchParams.get('limit')) || 6;
      const page = Number(url.searchParams.get('page')) || 1;
      const langClause = langs[0]?.toLowerCase().includes('react') ? 'react' : `language:${langs[0] || 'Java'}`;
      const labelClause = label === 'both' ? 'label:"good first issue","help wanted"' : `label:"${label}"`;
      const query = encodeURIComponent(`is:issue is:open ${labelClause} ${langClause} ${q}`.trim());
      const ghRes = await origFetch(`https://api.github.com/search/issues?q=${query}&sort=updated&order=desc&per_page=20`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!ghRes.ok) return jsonResponse({ error: `GitHub API returned ${ghRes.status}` }, ghRes.status === 403 ? 429 : 503);
      const data = await ghRes.json();
      const savedIds = new Set(state.savedIssues.map((i) => i.id));
      const issues = (data.items || [])
        .filter((it) => isEnglishText(it.title) && isEnglishText((it.body || '').slice(0, 200)))
        .map((it) => {
          const labels = (it.labels || []).map((l) => l.name).filter(isEnglishText).slice(0, 4);
          const lowerLabels = labels.map((l) => l.toLowerCase());
          const diff = lowerLabels.some((l) => l.includes('good first') || l.includes('beginner') || l.includes('easy'))
            ? 'Beginner'
            : lowerLabels.some((l) => l.includes('advanced') || l.includes('hard') || l.includes('expert') || l.includes('security'))
              ? 'Advanced'
              : 'Intermediate';
          return {
            id: `GH-${it.number}`,
            repo: (it.repository_url || '').split('/repos/')[1] || 'github/repo',
            title: it.title,
            description: ((it.body || '').replace(/\s+/g, ' ').trim() || 'Open issue on GitHub.').slice(0, 180),
            language: langs[0] || 'Java',
            difficulty: diff,
            labels,
            comments: it.comments || 0,
            url: it.html_url,
            matchScore: diff === 'Beginner' ? 94 : diff === 'Intermediate' ? 86 : 78,
            bookmarked: savedIds.has(`GH-${it.number}`),
            source: 'github',
          };
        });
      const totalItems = issues.length;
      return jsonResponse({
        source: 'github',
        totalCount: data.total_count || totalItems,
        savedCount: savedIds.size,
        issues: issues.slice((page - 1) * limit, page * limit),
        pagination: { page, limit, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)), hasPrev: page > 1, hasNext: page * limit < totalItems },
      });
    }

    if (p === '/api/github/repositories') {
      const langs = (url.searchParams.get('languages') || 'Java,React.js').split(',').filter(Boolean);
      const q = url.searchParams.get('q') || '';
      const limit = Number(url.searchParams.get('limit')) || 6;
      const langClause = langs[0]?.toLowerCase().includes('react') ? 'react' : `language:${langs[0] || 'Java'}`;
      const query = encodeURIComponent(`good-first-issues:>0 archived:false ${langClause} ${q}`.trim());
      const ghRes = await origFetch(`https://api.github.com/search/repositories?q=${query}&sort=stars&order=desc&per_page=12`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!ghRes.ok) return jsonResponse({ error: `GitHub Repos API returned ${ghRes.status}` }, ghRes.status === 403 ? 429 : 503);
      const data = await ghRes.json();
      const repos = (data.items || [])
        .filter((it) => isEnglishText(it.full_name) && isEnglishText(it.description || ''))
        .slice(0, limit)
        .map((it) => ({
          id: `REPO-${it.id}`,
          fullName: it.full_name,
          description: it.description || 'Open-source repository welcoming beginners.',
          url: it.html_url,
          cloneUrl: it.clone_url,
          language: it.language || langs[0] || 'Java',
          stars: it.stargazers_count || 0,
          forks: it.forks_count || 0,
          openIssues: it.open_issues_count || 0,
          license: it.license?.spdx_id || 'Open Source',
          updatedAt: 'recently',
          difficulty: (it.stargazers_count || 0) > 40000 ? 'Intermediate' : 'Beginner',
          requiredSkills: [it.language || 'Java', 'Git', 'GitHub PR Workflow'],
          matchScore: 95,
          aiReason: `AI Pick: Active English repository (${(it.stargazers_count || 0).toLocaleString()} stars) with beginner-friendly issues.`,
        }));
      return jsonResponse({ source: 'github', count: repos.length, repositories: repos });
    }

    if (p.startsWith('/api/github/pulls/')) {
      const user = decodeURIComponent(p.split('/').pop());
      const q = encodeURIComponent(`type:pr author:${user}`);
      const ghRes = await origFetch(`https://api.github.com/search/issues?q=${q}&sort=updated&order=desc&per_page=10`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!ghRes.ok) return jsonResponse({ error: `GitHub PR search returned ${ghRes.status}` }, ghRes.status === 403 ? 429 : 503);
      const data = await ghRes.json();
      const pulls = (data.items || []).map((it) => ({
        id: `GHPR-${it.number}`,
        number: `#${it.number}`,
        title: it.title,
        repo: (it.repository_url || '').split('/repos/')[1] || 'github/repo',
        status: it.pull_request?.merged_at ? 'Merged' : it.state === 'open' ? 'Open' : 'Closed',
        url: it.html_url,
        comments: it.comments || 0,
        updatedAt: String(it.updated_at || '').slice(0, 10),
        date: String(it.updated_at || '').slice(0, 10),
        source: 'github',
      }));
      return jsonResponse({ source: 'github-live', username: user, totalCount: data.total_count || pulls.length, pulls });
    }

    if (p.startsWith('/api/github/activity/')) {
      const user = decodeURIComponent(p.split('/').pop());
      const ghRes = await origFetch(`https://api.github.com/users/${encodeURIComponent(user)}/events/public?per_page=100`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!ghRes.ok) return jsonResponse({ error: `GitHub activity returned ${ghRes.status}` }, ghRes.status === 403 ? 429 : 503);
      const events = await ghRes.json();
      const list = Array.isArray(events) ? events : [];
      const dayCounts = new Map();
      let pushCount = 0; let prCount = 0; let issueCount = 0; let otherCount = 0;
      for (const ev of list) {
        const dStr = String(ev.created_at || '').slice(0, 10);
        if (dStr) dayCounts.set(dStr, (dayCounts.get(dStr) || 0) + 1);
        if (ev.type === 'PushEvent') pushCount++;
        else if (ev.type === 'PullRequestEvent' || ev.type === 'PullRequestReviewEvent') prCount++;
        else if (ev.type === 'IssuesEvent' || ev.type === 'IssueCommentEvent') issueCount++;
        else otherCount++;
      }
      const today = new Date();
      const heatmap = [];
      for (let i = 27; i >= 0; i--) {
        const d = new Date(today);
        d.setUTCDate(today.getUTCDate() - i);
        const date = d.toISOString().slice(0, 10);
        const count = dayCounts.get(date) || 0;
        heatmap.push({ date, count, level: count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4 });
      }
      let liveStreak = 0;
      for (let i = heatmap.length - 1; i >= 0; i--) {
        if (heatmap[i].count > 0) liveStreak++;
        else if (i < heatmap.length - 1) break;
      }
      const xp = state.contributions.length * 100 + prCount * 90 + pushCount * 15 + issueCount * 20 + state.savedIssues.length * 10;
      const tier = xp >= 1000 ? 'Core Maintainer' : xp >= 600 ? 'Open Source Regular' : xp >= 300 ? 'Rising Contributor' : 'First-Time Explorer';
      const nextTierXp = xp >= 1000 ? 1500 : xp >= 600 ? 1000 : xp >= 300 ? 600 : 300;
      return jsonResponse({
        source: 'github-live',
        username: user,
        totalEvents: list.length,
        breakdown: { pushCount, prCount, issueCount, otherCount },
        liveStreakDays: liveStreak,
        heatmap,
        metrics: { xp, tier, nextTierXp, progressPercent: Math.min(100, Math.round((xp * 100) / nextTierXp)), streakDays: liveStreak, computedBy: 'Live GitHub Events API' },
      });
    }

    if (p.startsWith('/api/github/user/')) {
      const user = decodeURIComponent(p.split('/').pop());
      const ghRes = await origFetch(`https://api.github.com/users/${encodeURIComponent(user)}`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!ghRes.ok) return jsonResponse({ error: `GitHub user '${user}' not found.` }, ghRes.status);
      const u = await ghRes.json();
      return jsonResponse({
        source: 'github',
        user: { login: u.login, name: u.name || u.login, avatarUrl: u.avatar_url || '', bio: u.bio || '', location: u.location || '', email: u.email || '', htmlUrl: u.html_url, publicRepos: u.public_repos ?? 0, followers: u.followers ?? 0 },
      });
    }

    if (p === '/api/readiness-check') {
      const body = JSON.parse(init.body || '{}');
      let score = 0;
      const passed = [];
      const suggestions = [];
      if (/^(feat|fix|docs|test|refactor|chore)(\([^)]+\))?:\s+.{4,}/.test(body.title || '')) { score += 25; passed.push('Conventional Commit format'); } else suggestions.push('Prefix title with feat:, fix:, or docs:');
      if (/^(feat|fix|docs|test|refactor|chore)\/[a-z0-9-]+$/.test(body.branch || '')) { score += 20; passed.push('Clean branch name'); } else suggestions.push('Use a branch name like fix/my-change');
      if ((body.description || '').length >= 40) { score += 20; passed.push('Clear PR description'); } else suggestions.push('Write at least 40 chars explaining your change');
      if (body.issueLinked) { score += 20; passed.push('Issue linked'); } else suggestions.push('Link the issue with Closes #id');
      if (body.testsAdded) { score += 15; passed.push('Tests included'); } else suggestions.push('Add verification or tests');
      return jsonResponse({ score, grade: score >= 90 ? 'A+' : score >= 75 ? 'A' : 'B', readyToOpen: score >= 70, suggestedBranch: 'feat/my-first-pr', passed, suggestions, analyzedBy: 'FirstPR Pages Analyzer' });
    }

    if (p === '/api/assistant/chat') {
      const body = JSON.parse(init.body || '{}');
      const msg = String(body.message || '').toLowerCase();
      let reply = 'Hey! I am your **FirstPR AI Mentor**. Ask me about your **first PR**, **Git branching**, **merge conflicts**, **Java**, or **React.js**!';
      let code = '';
      if (/conflict/.test(msg)) { reply = 'Sync with `upstream/main`, keep the right code between `<<<<<<<` and `>>>>>>>`, remove the markers, then commit.'; code = 'git fetch upstream && git merge upstream/main'; }
      else if (/first\s*pr|contribut/.test(msg)) { reply = '1. Pick an English `good first issue`.\n2. Fork & clone the repo.\n3. Create a branch and commit your fix.\n4. Push and open your PR!'; code = 'git checkout -b fix/my-first-pr'; }
      else if (/branch/.test(msg)) { reply = 'Use clean prefixes: `feat/`, `fix/`, `docs/`, or `test/`.'; code = 'git checkout -b feat/new-feature'; }
      return jsonResponse({ reply, code, suggestions: ['How do I make my first PR?', 'How to fix merge conflicts?', 'Explain Git branching'], poweredBy: 'FirstPR AI Mentor (Pages)' });
    }

    return jsonResponse({ issues: [], projects: [], steps: [], contributions: [] });
  };
})();
