const express = require('express');
const fs = require('fs');
const path = require('path');
const http = require('http');

// Load environment variables from .env (zero-dependency, keeps GitHub credentials out of source code)
function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JAVA_HOST = process.env.JAVA_HOST || '127.0.0.1';
const JAVA_PORT = Number(process.env.JAVA_PORT) || 8081;

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const STORE_PATH = path.join(__dirname, 'data', 'store.json');

app.use(express.json({ limit: '4mb' }));
app.use((req, res, next) => {
  if (req.path === '/' || req.path === '/dashboard' || req.path.endsWith('.html') || req.path.endsWith('.js') || req.path.endsWith('.css')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});
app.use(express.static(PUBLIC_DIR));

// Serve local React 18 UMD bundles (zero CDN dependency)
app.get('/vendor/react.min.js', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'node_modules', 'react', 'umd', 'react.production.min.js'));
});
app.get('/vendor/react-dom.min.js', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'node_modules', 'react-dom', 'umd', 'react-dom.production.min.js'));
});

function readStore() {
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.savedIssues)) {
    parsed.savedIssues = [];
  }
  return parsed;
}

function writeStore(data) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function sortAndPaginateIssues(items, { sort = 'match', page = 1, limit = 6 } = {}) {
  const sorted = [...items];
  if (sort === 'updated') {
    sorted.sort((a, b) => (b.updatedTimestamp || 0) - (a.updatedTimestamp || 0));
  } else if (sort === 'comments') {
    sorted.sort((a, b) => (b.comments || 0) - (a.comments || 0));
  } else if (sort === 'title') {
    sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else {
    sorted.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
  }

  const totalItems = sorted.length;
  const pageSize = Math.max(1, Math.min(50, Number(limit) || 6));
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const start = (currentPage - 1) * pageSize;
  const paged = sorted.slice(start, start + pageSize);

  return {
    issues: paged,
    pagination: {
      page: currentPage,
      limit: pageSize,
      totalItems,
      totalPages,
      hasPrev: currentPage > 1,
      hasNext: currentPage < totalPages,
    },
  };
}

function callJavaService(endpoint, method = 'GET', payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : null;
    const req = http.request(
      {
        hostname: JAVA_HOST,
        port: JAVA_PORT,
        path: endpoint,
        method,
        timeout: 2000,
        headers: body
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
            }
          : {},
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(new Error('Invalid JSON from Java service'));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Java service timeout'));
    });
    req.on('error', reject);

    if (body) req.write(body);
    req.end();
  });
}

const ALLOWLIST_LANGUAGES = ['Java', 'HTML', 'CSS', 'JavaScript', 'React.js'];
const githubCache = new Map();
const CACHE_TTL_MS = 2 * 60 * 1000;

function normalizeLanguages(input) {
  if (!input) return [];
  const list = Array.isArray(input) ? input : String(input).split(',');
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))];
}

function buildLanguageQuery(languages) {
  const mapped = [];
  for (const lang of languages) {
    const lower = lang.toLowerCase();
    if (lower === 'react.js' || lower === 'react') {
      mapped.push('react');
    } else if (['java', 'html', 'css', 'javascript'].includes(lower)) {
      mapped.push(`language:${lang}`);
    }
  }
  return mapped;
}

function formatRelativeTime(isoDate) {
  if (!isoDate) return 'recently';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function repoFromApiUrl(repositoryUrl = '') {
  const parts = repositoryUrl.split('/repos/');
  return parts.length > 1 ? parts[1] : 'github/open-source';
}

function detectIssueLanguage(item, requestedLanguages) {
  const labels = (item.labels || []).map((l) => (typeof l === 'string' ? l : l.name || '').toLowerCase());
  const text = `${item.title || ''} ${item.body || ''}`.toLowerCase();
  for (const lang of requestedLanguages) {
    const l = lang.toLowerCase();
    if (l === 'react.js' && (text.includes('react') || labels.some((lb) => lb.includes('react')))) {
      return 'React.js';
    }
    if (labels.some((lb) => lb === l || lb.includes(l))) {
      return lang;
    }
  }
  return requestedLanguages[0] || 'JavaScript';
}

function inferDifficulty(labels) {
  const lower = labels.map((l) => l.toLowerCase());
  if (lower.some((l) => l.includes('good first') || l.includes('beginner') || l.includes('easy'))) {
    return 'Beginner';
  }
  return 'Intermediate';
}

function isEnglishText(text = '') {
  const s = String(text || '').trim();
  if (!s) return true;
  // Exclude common non-English scripts (CJK, Hiragana/Katakana, Hangul, Cyrillic, Arabic, Devanagari, Thai, Hebrew, Greek)
  if (/[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(s)) {
    return false;
  }
  const letters = s.match(/\p{L}/gu) || [];
  if (!letters.length) return true;
  const latinLetters = s.match(/[A-Za-z]/g) || [];
  return latinLetters.length / letters.length >= 0.8;
}

async function fetchGitHubIssues({ languages, label = 'both', q = '', perPage = 18 }) {
  const selectedLangs = languages.length ? languages : ['Java', 'JavaScript'];
  const langKey = selectedLangs.slice().sort().join('|');
  const cacheKey = `en::${langKey}::${label}::${q.trim().toLowerCase()}`;

  const cached = githubCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return { ...cached.data, cached: true };
  }

  const labelParts = [];
  if (label === 'good first issue') {
    labelParts.push('label:"good first issue"');
  } else if (label === 'help wanted') {
    labelParts.push('label:"help wanted"');
  } else {
    labelParts.push('label:"good first issue","help wanted"');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'FirstPR-WebApp',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const queryClauses = ['is:issue', 'is:open', ...labelParts];
  if (q.trim()) {
    queryClauses.push(q.trim());
  }

  // Query each selected language using Promise.allSettled so one slow/rate-limited
  // request never breaks the entire live GitHub feed.
  const langQueries = buildLanguageQuery(selectedLangs);
  const activeLangs = (langQueries.length ? langQueries : ['']).slice(0, 3);
  const perRequestCount = Math.max(5, Math.min(20, Math.ceil(perPage / Math.max(1, activeLangs.length))));

  const perLangRequests = activeLangs.map(async (langClause) => {
    const parts = langClause ? [...queryClauses, langClause] : [...queryClauses];
    const searchQuery = encodeURIComponent(parts.join(' '));
    const url = `https://api.github.com/search/issues?q=${searchQuery}&sort=updated&order=desc&per_page=${perRequestCount}`;

    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`GitHub API ${res.status}: ${errText.slice(0, 140)}`);
    }
    const json = await res.json();
    return { items: json.items || [], totalCount: json.total_count || 0 };
  });

  const settled = await Promise.allSettled(perLangRequests);
  const fulfilled = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!fulfilled.length) {
    const firstErr = settled.find((r) => r.status === 'rejected')?.reason;
    throw firstErr || new Error('GitHub API request failed');
  }
  const results = fulfilled;
  const seen = new Set();
  const mergedItems = [];
  let totalCount = 0;

  for (const r of results) {
    totalCount += r.totalCount;
    for (const item of r.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const repoName = repoFromApiUrl(item.repository_url);
      const rawBody = (item.body || '').replace(/\s+/g, ' ').trim();
      // Keep only English-language repositories and issues
      if (!isEnglishText(repoName) || !isEnglishText(item.title) || !isEnglishText(rawBody.slice(0, 240))) {
        continue;
      }
      const labelNames = (item.labels || []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean);
      mergedItems.push({
        id: `GH-${item.number}`,
        githubId: item.id,
        repo: repoName,
        title: item.title,
        language: detectIssueLanguage(item, selectedLangs),
        difficulty: inferDifficulty(labelNames),
        labels: labelNames.slice(0, 5),
        comments: item.comments || 0,
        stars: null,
        updatedAt: formatRelativeTime(item.updated_at),
        updatedTimestamp: item.updated_at ? new Date(item.updated_at).getTime() : Date.now(),
        description: rawBody ? (rawBody.length > 180 ? rawBody.slice(0, 180) + '…' : rawBody) : 'Open issue available on GitHub. Click to view full details and discussion.',
        estimatedMinutes: inferDifficulty(labelNames) === 'Beginner' ? 30 : 45,
        url: item.html_url,
        author: item.user?.login || 'community',
        source: 'github',
        claimed: false,
        bookmarked: false,
      });
    }
  }

  const data = {
    source: 'github',
    totalCount,
    languages: selectedLangs,
    label,
    issues: mergedItems,
    fetchedAt: new Date().toISOString(),
  };

  githubCache.set(cacheKey, { ts: Date.now(), data });
  return { ...data, cached: false };
}

function fallbackAnalyzePr({ title = '', branch = '', description = '', testsAdded = false, issueLinked = false }) {
  let score = 0;
  const passed = [];
  const suggestions = [];

  if (/^(feat|fix|docs|style|refactor|perf|test|chore)(\([a-zA-Z0-9_-]+\))?:\s+.{5,}/.test(title)) {
    score += 25;
    passed.push('PR title follows Conventional Commits format');
  } else {
    suggestions.push("Prefix PR title with a type like 'feat:', 'fix:', or 'docs:'.");
  }
  if (/^(feat|fix|docs|refactor|test|chore)\/[a-z0-9][a-z0-9-]{2,}$/.test(branch)) {
    score += 20;
    passed.push('Branch name follows clean kebab-case convention');
  } else {
    suggestions.push("Use a branch name like 'fix/navbar-overflow' or 'docs/setup-guide'.");
  }
  if (description.trim().length >= 40) {
    score += 20;
    passed.push('PR description clearly explains the change');
  } else {
    suggestions.push('Expand description to at least 40 characters.');
  }
  if (issueLinked || /fixes #|closes #/i.test(description)) {
    score += 20;
    passed.push('Related issue is linked for automatic closing');
  } else {
    suggestions.push("Include 'Closes #<id>' to link the issue.");
  }
  if (testsAdded) {
    score += 15;
    passed.push('Includes tests or verification steps');
  } else {
    suggestions.push('Add tests or note manual verification steps.');
  }

  return {
    score,
    grade: score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'Needs Work',
    readyToOpen: score >= 70,
    suggestedBranch: 'feat/' + (title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 28) || 'my-first-pr'),
    suggestedCommit: title.trim() || 'docs: update contributor guide',
    passed,
    suggestions,
    analyzedBy: 'Node.js fallback',
  };
}

function fallbackStreak({ merged = 0, open = 0, drafts = 0, bookmarked = 0 }) {
  const xp = merged * 150 + open * 60 + drafts * 25 + bookmarked * 10;
  let tier = 'First-Time Explorer';
  let nextTierXp = 300;
  if (xp >= 1000) {
    tier = 'Core Maintainer';
    nextTierXp = 1500;
  } else if (xp >= 600) {
    tier = 'Open Source Regular';
    nextTierXp = 1000;
  } else if (xp >= 300) {
    tier = 'Rising Contributor';
    nextTierXp = 600;
  }
  return {
    xp,
    tier,
    nextTierXp,
    progressPercent: Math.min(100, Math.round((xp * 100) / nextTierXp)),
    streakDays: Math.min(30, Math.max(1, merged * 3 + open * 2 + drafts)),
    computedBy: 'Node.js fallback',
  };
}

// Page routes
app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'dashboard.html'));
});

// API: Health
app.get('/api/health', async (req, res) => {
  let java = { status: 'offline' };
  try {
    java = await callJavaService('/java/health', 'GET');
  } catch (err) {
    java = { status: 'offline', message: err.message };
  }
  res.json({
    status: 'ok',
    node: process.version,
    express: '4.x',
    githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()),
    java,
  });
});

// API: Stats (powered by Java streak/XP engine)
app.get('/api/stats', async (req, res) => {
  const store = readStore();
  const merged = store.contributions.filter((c) => c.status === 'Merged').length;
  const open = store.contributions.filter((c) => c.status === 'Open').length;
  const drafts = store.contributions.filter((c) => c.status === 'Draft').length;
  const savedIds = new Set([
    ...store.issues.filter((i) => i.bookmarked).map((i) => i.id),
    ...(store.savedIssues || []).map((i) => i.id),
  ]);
  const bookmarked = savedIds.size;
  const claimed = store.issues.filter((i) => i.claimed).length;

  let metrics;
  try {
    metrics = await callJavaService('/java/streak', 'POST', { merged, open, drafts, bookmarked });
  } catch (err) {
    metrics = fallbackStreak({ merged, open, drafts, bookmarked });
  }

  res.json({
    totalIssues: store.issues.length,
    beginnerIssues: store.issues.filter((i) => i.difficulty === 'Beginner').length,
    bookmarkedIssues: bookmarked,
    claimedIssues: claimed,
    totalContributions: store.contributions.length,
    mergedPrs: merged,
    openPrs: open,
    draftPrs: drafts,
    goalPrs: store.profile.goalPrs || 5,
    totalProjects: store.projectGuides.length,
    metrics,
  });
});

// API: Issues with Java-powered skill match ranking, sorting & pagination
app.get('/api/issues', async (req, res) => {
  const store = readStore();
  const { q = '', language = 'all', difficulty = 'all', filter = 'all', sort = 'match', page = 1, limit = 6, label = 'both' } = req.query;

  const savedIds = new Set([
    ...store.issues.filter((i) => i.bookmarked).map((i) => i.id),
    ...(store.savedIssues || []).map((i) => i.id),
  ]);

  let issues = store.issues.map((i, idx) => ({
    ...i,
    url: i.url || `https://github.com/${i.repo}/issues`,
    updatedTimestamp: i.updatedTimestamp || Date.now() - idx * 3600000,
    bookmarked: savedIds.has(i.id),
  }));

  // Get match scores from Java recommendation service
  try {
    const rec = await callJavaService('/java/recommend', 'POST', {
      skills: [...new Set([...(store.profile.skills || []), ...(store.profile.preferredLanguages || [])])],
      issues: issues.map((i) => `${i.id}|${i.language}|${i.difficulty}`),
    });
    const scoreMap = new Map((rec.recommendations || []).map((r) => [r.id, r.matchScore]));
    issues = issues.map((issue) => ({
      ...issue,
      matchScore: scoreMap.get(issue.id) ?? 72,
      rankedBy: rec.computedBy || 'Java',
    }));
  } catch (err) {
    const skills = (store.profile.skills || []).map((s) => s.toLowerCase());
    issues = issues.map((issue) => ({
      ...issue,
      matchScore: skills.includes(issue.language.toLowerCase()) ? 92 : 68,
      rankedBy: 'Node.js fallback',
    }));
  }

  if (language !== 'all') {
    issues = issues.filter((i) => i.language.toLowerCase() === language.toLowerCase());
  }
  if (difficulty !== 'all') {
    issues = issues.filter((i) => i.difficulty.toLowerCase() === difficulty.toLowerCase());
  }
  if (label && label !== 'both') {
    const targetLabel = label.toLowerCase();
    issues = issues.filter((i) => (i.labels || []).some((l) => l.toLowerCase().includes(targetLabel)));
  }
  if (filter === 'bookmarked' || filter === 'saved') {
    issues = issues.filter((i) => i.bookmarked);
  } else if (filter === 'claimed') {
    issues = issues.filter((i) => i.claimed);
  }
  if (q.trim()) {
    const query = q.trim().toLowerCase();
    issues = issues.filter(
      (i) =>
        String(i.id || '').toLowerCase().includes(query) ||
        i.title.toLowerCase().includes(query) ||
        i.description.toLowerCase().includes(query) ||
        i.repo.toLowerCase().includes(query) ||
        i.language.toLowerCase().includes(query) ||
        (i.labels || []).some((l) => l.toLowerCase().includes(query))
    );
  }

  const paged = sortAndPaginateIssues(issues, { sort, page, limit });
  res.json({
    ...paged,
    savedCount: savedIds.size,
  });
});

// API: Saved Issues (works for both live GitHub issues and curated starter issues)
app.get('/api/saved-issues', (req, res) => {
  const store = readStore();
  const { q = '', sort = 'match', page = 1, limit = 6 } = req.query;

  const map = new Map();
  for (const local of store.issues.filter((i) => i.bookmarked)) {
    map.set(local.id, {
      ...local,
      url: local.url || `https://github.com/${local.repo}/issues`,
      bookmarked: true,
      matchScore: local.matchScore || 85,
      updatedTimestamp: local.updatedTimestamp || Date.now(),
    });
  }
  for (const saved of store.savedIssues || []) {
    map.set(saved.id, { ...saved, bookmarked: true });
  }

  let items = [...map.values()];
  if (q.trim()) {
    const query = q.trim().toLowerCase();
    items = items.filter(
      (i) =>
        String(i.id || '').toLowerCase().includes(query) ||
        String(i.title || '').toLowerCase().includes(query) ||
        String(i.description || '').toLowerCase().includes(query) ||
        String(i.repo || '').toLowerCase().includes(query) ||
        String(i.language || '').toLowerCase().includes(query) ||
        (i.labels || []).some((l) => String(l).toLowerCase().includes(query))
    );
  }

  const paged = sortAndPaginateIssues(items, { sort, page, limit });
  res.json({
    source: 'saved',
    savedCount: map.size,
    ...paged,
  });
});

app.post('/api/saved-issues', (req, res) => {
  const store = readStore();
  const incoming = req.body?.issue;
  if (!incoming || !incoming.id || !incoming.title) {
    return res.status(400).json({ error: 'Valid issue object with id and title is required.' });
  }

  const normalized = {
    id: String(incoming.id),
    repo: String(incoming.repo || 'github/open-source'),
    title: String(incoming.title),
    description: String(incoming.description || ''),
    language: String(incoming.language || 'JavaScript'),
    difficulty: String(incoming.difficulty || 'Beginner'),
    labels: Array.isArray(incoming.labels) ? incoming.labels.slice(0, 6) : [],
    comments: Number(incoming.comments || 0),
    stars: incoming.stars ?? null,
    updatedAt: String(incoming.updatedAt || 'saved'),
    updatedTimestamp: Number(incoming.updatedTimestamp || Date.now()),
    url: String(incoming.url || `https://github.com/${incoming.repo || ''}`),
    source: String(incoming.source || 'github'),
    matchScore: Number(incoming.matchScore || 85),
    bookmarked: true,
    savedAt: new Date().toISOString(),
  };

  store.savedIssues = (store.savedIssues || []).filter((i) => i.id !== normalized.id);
  store.savedIssues.unshift(normalized);

  const localMatch = store.issues.find((i) => i.id === normalized.id);
  if (localMatch) localMatch.bookmarked = true;

  writeStore(store);
  res.status(201).json({ issue: normalized, savedCount: store.savedIssues.length });
});

app.delete('/api/saved-issues/:id', (req, res) => {
  const store = readStore();
  const id = req.params.id;
  store.savedIssues = (store.savedIssues || []).filter((i) => i.id !== id);
  const localMatch = store.issues.find((i) => i.id === id);
  if (localMatch) localMatch.bookmarked = false;
  writeStore(store);
  res.json({ removedId: id, savedCount: store.savedIssues.length });
});

app.post('/api/issues/:id/claim', (req, res) => {
  const store = readStore();
  const issue = store.issues.find((i) => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  issue.claimed = !issue.claimed;
  writeStore(store);
  res.json({ issue });
});

app.post('/api/issues/:id/bookmark', (req, res) => {
  const store = readStore();
  const issue = store.issues.find((i) => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  issue.bookmarked = !issue.bookmarked;
  writeStore(store);
  res.json({ issue });
});

// API: Guides
app.get('/api/guides/projects', (req, res) => {
  const store = readStore();
  res.json({ projects: store.projectGuides });
});

app.get('/api/guides/contribution', (req, res) => {
  const store = readStore();
  res.json({ steps: store.contributionSteps });
});

// API: Contributions CRUD
app.get('/api/contributions', (req, res) => {
  const store = readStore();
  res.json({ contributions: store.contributions });
});

app.post('/api/contributions', (req, res) => {
  const store = readStore();
  const { repo, title, branch, status = 'Open', issueId = '', notes = '' } = req.body || {};
  if (!repo || !title) {
    return res.status(400).json({ error: 'Repository and PR title are required.' });
  }
  const newItem = {
    id: `PR-${Math.floor(210 + Math.random() * 780)}`,
    repo: repo.trim(),
    title: title.trim(),
    branch: (branch || 'feat/first-contribution').trim(),
    status: ['Draft', 'Open', 'Merged'].includes(status) ? status : 'Open',
    date: new Date().toISOString().slice(0, 10),
    issueId: issueId.trim(),
    prNumber: `#${Math.floor(420 + Math.random() * 200)}`,
    notes: notes.trim(),
  };
  store.contributions.unshift(newItem);
  writeStore(store);
  res.status(201).json({ contribution: newItem });
});

app.patch('/api/contributions/:id', (req, res) => {
  const store = readStore();
  const item = store.contributions.find((c) => c.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Contribution not found' });
  const { status, notes } = req.body || {};
  if (status && ['Draft', 'Open', 'Merged'].includes(status)) {
    item.status = status;
  }
  if (typeof notes === 'string') {
    item.notes = notes.trim();
  }
  writeStore(store);
  res.json({ contribution: item });
});

app.delete('/api/contributions/:id', (req, res) => {
  const store = readStore();
  const index = store.contributions.findIndex((c) => c.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Contribution not found' });
  const [removed] = store.contributions.splice(index, 1);
  writeStore(store);
  res.json({ removed });
});

// API: Profile
app.get('/api/profile', (req, res) => {
  const store = readStore();
  res.json({
    profile: {
      ...store.profile,
      preferredLanguages: store.profile.preferredLanguages || ['Java', 'JavaScript', 'React.js'],
    },
    availableLanguages: ALLOWLIST_LANGUAGES,
  });
});

app.put('/api/profile', (req, res) => {
  const store = readStore();
  const allowed = [
    'name',
    'username',
    'githubUsername',
    'department',
    'role',
    'location',
    'bio',
    'githubUrl',
    'email',
    'avatarDataUrl',
    'goalPrs',
    'skills',
    'preferredLanguages',
    'preferredDifficulty',
  ];
  for (const key of allowed) {
    if (req.body && req.body[key] !== undefined) {
      if (key === 'avatarDataUrl') {
        const val = String(req.body[key] || '');
        const isBase64Img = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val);
        const isGitHubAvatar = /^https:\/\/avatars\.githubusercontent\.com\//i.test(val);
        if (val && !isBase64Img && !isGitHubAvatar) {
          return res.status(400).json({ error: 'Profile photo must be a PNG, JPG, WebP, GIF image, or GitHub avatar URL.' });
        }
        store.profile.avatarDataUrl = val;
      } else {
        store.profile[key] = req.body[key];
      }
    }
  }
  if (req.body?.githubUsername !== undefined) {
    const cleanGh = String(req.body.githubUsername).trim().replace(/^@+/, '');
    store.profile.githubUsername = cleanGh;
    store.profile.username = cleanGh ? `@${cleanGh}` : store.profile.username;
    store.profile.githubUrl = cleanGh ? `https://github.com/${cleanGh}` : '';
  }
  if (Array.isArray(req.body?.preferredLanguages)) {
    const mergedSkills = new Set([...(store.profile.skills || []), ...req.body.preferredLanguages]);
    store.profile.skills = [...mergedSkills];
  }
  writeStore(store);
  res.json({ profile: store.profile, availableLanguages: ALLOWLIST_LANGUAGES });
});

// API: Real GitHub User Profile lookup (for syncing student GitHub details & avatar)
app.get('/api/github/user/:username', async (req, res) => {
  const cleanUser = String(req.params.username || '').trim().replace(/^@+/, '');
  if (!cleanUser || !/^[a-zA-Z0-9-]+$/.test(cleanUser)) {
    return res.status(400).json({ error: 'Invalid GitHub username format.' });
  }
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'FirstPR-WebApp',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  try {
    const ghRes = await fetch(`https://api.github.com/users/${encodeURIComponent(cleanUser)}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (!ghRes.ok) {
      const status = ghRes.status === 404 ? 404 : ghRes.status === 403 ? 429 : 502;
      return res.status(status).json({
        error: ghRes.status === 404 ? `GitHub user '${cleanUser}' not found.` : `GitHub API returned status ${ghRes.status}.`,
      });
    }
    const u = await ghRes.json();
    res.json({
      source: 'github',
      user: {
        login: u.login,
        name: u.name || u.login,
        avatarUrl: u.avatar_url || '',
        bio: u.bio || '',
        location: u.location || '',
        email: u.email || '',
        htmlUrl: u.html_url,
        publicRepos: u.public_repos ?? 0,
        followers: u.followers ?? 0,
      },
    });
  } catch (err) {
    res.status(503).json({
      error: `Unable to reach GitHub Users API: ${err.message}`,
      hint: 'Check internet access or set GITHUB_TOKEN in .env for higher rate limits.',
    });
  }
});

// API: Live GitHub REST API Issues Search ("good first issue" & "help wanted")
// Returns real GitHub API results only — no dummy fallback masking.
app.get('/api/github/issues', async (req, res) => {
  const store = readStore();
  const requested = normalizeLanguages(req.query.languages);
  const languages = requested.length
    ? requested
    : store.profile.preferredLanguages || ['Java', 'JavaScript', 'React.js'];
  const label = req.query.label || 'both';
  const q = String(req.query.q || '');
  const difficulty = String(req.query.difficulty || 'all');
  const sort = String(req.query.sort || 'match');
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 6;

  const savedIds = new Set([
    ...store.issues.filter((i) => i.bookmarked).map((i) => i.id),
    ...(store.savedIssues || []).map((i) => i.id),
  ]);

  try {
    const result = await fetchGitHubIssues({ languages, label, q, perPage: 30 });

    // Rank GitHub issues with the modular Java 17 IssueMatchRanker utility
    let rankedIssues = result.issues.map((i) => ({ ...i, bookmarked: savedIds.has(i.id) }));
    try {
      const rec = await callJavaService('/java/recommend', 'POST', {
        skills: [...new Set([...(store.profile.skills || []), ...languages])],
        issues: rankedIssues.map((i) => `${i.id}|${i.language}|${i.difficulty}`),
      });
      const scoreMap = new Map((rec.recommendations || []).map((r) => [r.id, r.matchScore]));
      rankedIssues = rankedIssues.map((issue) => ({
        ...issue,
        matchScore: scoreMap.get(issue.id) ?? 80,
        rankedBy: rec.computedBy || 'Java',
      }));
    } catch {
      const lowerLangs = languages.map((l) => l.toLowerCase());
      rankedIssues = rankedIssues.map((issue) => ({
        ...issue,
        matchScore: lowerLangs.includes(issue.language.toLowerCase()) ? 92 : 76,
        rankedBy: 'Node.js fallback',
      }));
    }

    if (difficulty !== 'all') {
      rankedIssues = rankedIssues.filter((i) => i.difficulty.toLowerCase() === difficulty.toLowerCase());
    }

    const paged = sortAndPaginateIssues(rankedIssues, { sort, page, limit });
    res.json({
      source: result.source,
      cached: result.cached,
      totalCount: result.totalCount,
      languages,
      label,
      savedCount: savedIds.size,
      ...paged,
    });
  } catch (err) {
    const isRateLimit = /403|429/.test(err.message);
    res.status(isRateLimit ? 429 : 503).json({
      source: 'github',
      error: err.message,
      hint: isRateLimit
        ? 'GitHub API rate limit reached. Add GITHUB_TOKEN in your .env file and restart the server.'
        : 'Unable to fetch live issues from api.github.com right now. Check your network connection and click Retry.',
      languages,
      label,
    });
  }
});

// API: PR Readiness Check (delegates to Java service)
app.post('/api/readiness-check', async (req, res) => {
  const payload = {
    title: String(req.body?.title || ''),
    branch: String(req.body?.branch || ''),
    description: String(req.body?.description || ''),
    testsAdded: Boolean(req.body?.testsAdded),
    issueLinked: Boolean(req.body?.issueLinked),
  };

  try {
    const result = await callJavaService('/java/analyze-pr', 'POST', payload);
    res.json(result);
  } catch (err) {
    res.json(fallbackAnalyzePr(payload));
  }
});

// API: Student-Friendly AI Mentor Assistant Chatbot
app.post('/api/assistant/chat', async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message) {
    return res.status(400).json({ error: 'Please type a question for the AI Mentor.' });
  }

  const store = readStore();
  const studentName = (store.profile?.name || 'there').split(/\s+/)[0];
  const preferredLangs = store.profile?.preferredLanguages || ['Java', 'JavaScript', 'React.js'];
  const q = message.toLowerCase();

  let reply = '';
  let code = '';
  let suggestions = [
    'How do I make my first PR?',
    'How to fix merge conflicts?',
    'Suggest a branch name',
    'How does PR XP work?',
  ];
  let poweredBy = 'FirstPR AI Mentor';

  // Detect PR title check intent and delegate to Java PrReadinessAnalyzer
  const prTitleMatch = message.match(/(?:check|analyze|review)\s+(?:my\s+)?pr(?:\s+title)?[:\s]+(.+)/i);
  if (prTitleMatch && prTitleMatch[1]) {
    const prTitle = prTitleMatch[1].trim();
    const payload = {
      title: prTitle,
      branch: '',
      description: 'Updated change and linked related issue.',
      testsAdded: false,
      issueLinked: false,
    };
    let analysis;
    try {
      analysis = await callJavaService('/java/analyze-pr', 'POST', payload);
    } catch {
      analysis = fallbackAnalyzePr(payload);
    }
    poweredBy = analysis.analyzedBy || 'Java PrReadinessAnalyzer';
    reply = `I ran your PR title through the **Java PR Analyzer**!\n\n• **Score:** ${analysis.score}/100 (${analysis.grade})\n• **Suggested Commit:** \`${analysis.suggestedCommit}\`\n• **Suggested Branch:** \`${analysis.suggestedBranch}\`\n\nTip: ${(analysis.suggestions && analysis.suggestions[0]) || 'Looks great — ready to push!'}`;
    code = `git checkout -b ${analysis.suggestedBranch}`;
    suggestions = ['Explain Conventional Commits', 'How to push my branch?', 'How to write a good PR description?'];
  } else if (/first\s*pr|first\s*pull|start\s*contribut|how\s+to\s+contribut/.test(q)) {
    reply = `Awesome choice, ${studentName}! Here's the easiest 4-step path to ship your first PR:\n\n1. Open **Explore Issues** and pick a \`good first issue\` matching ${preferredLangs.join(', ')}.\n2. **Fork** the repo on GitHub and **clone** your fork locally.\n3. Create a clean branch, make one small focused fix, and commit with a clear message.\n4. **Push** your branch and click **Compare & pull request** on GitHub (add \`Closes #issue-number\`).`;
    code = 'git checkout -b fix/my-first-pr && git push -u origin fix/my-first-pr';
    suggestions = ['Explain Git branching', 'Check my PR title: feat: add dark mode', 'How to write a good PR description?'];
  } else if (/merge\s*conflict|conflict/.test(q)) {
    reply = `Don't panic — merge conflicts happen to every developer! Here's the calm 3-step fix:\n\n1. Sync your fork with upstream \`main\` so you have the latest code.\n2. Open the conflicted file and look for \`<<<<<<<\`, \`=======\`, and \`>>>>>>>\` markers.\n3. Keep the correct code, remove the markers, then stage and commit!`;
    code = 'git fetch upstream && git merge upstream/main';
    suggestions = ['What is git stash?', 'Explain Git branching', 'How to sync my fork?'];
  } else if (/branch|checkout|switch/.test(q)) {
    reply = `Branches keep your changes safely separated from \`main\`!\n\nUse clean kebab-case prefixes:\n• \`feat/\` for new features\n• \`fix/\` for bug fixes\n• \`docs/\` for documentation\n• \`test/\` for unit tests`;
    code = 'git checkout -b feat/student-profile-card';
    suggestions = ['How to push my branch?', 'Check my PR title: docs: improve setup guide', 'How to fix merge conflicts?'];
  } else if (/commit|conventional/.test(q)) {
    reply = `Maintainers love **Conventional Commits** because they make history super readable:\n\n• \`feat: add language filter chips\`\n• \`fix: resolve button contrast on mobile\`\n• \`docs: clarify Node.js installation steps\`\n• \`test: add edge case checks for Trie\``;
    code = 'git commit -m "feat(ui): add responsive issue cards"';
    suggestions = ['Check my PR title: feat: add search bar', 'How to push my branch?', 'What should my PR description say?'];
  } else if (/stash/.test(q)) {
    reply = `\`git stash\` temporarily saves your uncommitted edits so you can switch branches or pull updates without losing work. Bring them back anytime with \`git stash pop\`.`;
    code = 'git stash && git pull origin main && git stash pop';
    suggestions = ['How to fix merge conflicts?', 'Explain Git branching'];
  } else if (/sync|upstream|pull|fetch/.test(q)) {
    reply = `To keep your fork up to date with the original project:\n\n1. Add the original repo as \`upstream\` (once).\n2. Fetch and merge \`upstream/main\` into your local \`main\`.`;
    code = 'git remote add upstream https://github.com/ORIGINAL/REPO.git && git fetch upstream && git merge upstream/main';
    suggestions = ['How to fix merge conflicts?', 'How do I make my first PR?'];
  } else if (/java|spring|maven|junit|oop/.test(q)) {
    reply = `Great Java tip for open source, ${studentName}! Beginner-friendly Java PRs are often:\n\n• Adding clear **Javadoc** comments to public methods\n• Writing **JUnit** tests for edge cases (null/empty inputs)\n• Improving input validation and readable exception messages\n\nRemember to run \`mvn test\` or \`javac\` before pushing!`;
    code = 'javac -d out src/*.java && java -cp out Main';
    suggestions = ['How do I make my first PR?', 'React.js starter ideas', 'Explain Conventional Commits'];
  } else if (/react|hook|usestate|useeffect|jsx|component/.test(q)) {
    reply = `React.js tip! Keep components small, focused, and easy to review:\n\n• Use \`useState\` for UI state and \`useEffect\` for side effects/API calls\n• Always handle **loading**, **error**, and **empty** states\n• Keep props descriptive and add \`key\` props to mapped lists`;
    code = 'const [loading, setLoading] = useState(false);';
    suggestions = ['HTML & CSS accessibility tips', 'JavaScript tip for beginners', 'How to write a good PR description?'];
  } else if (/html|css|tailwind|responsive|a11y|accessibility/.test(q)) {
    reply = `UI & Accessibility PRs are one of the best ways to earn your first merge!\n\n• Use semantic tags (\`<main>\`, \`<nav>\`, \`<article>\`, \`<button>\`)\n• Always include \`aria-label\` on icon buttons and \`alt\` on images\n• Test mobile (\`375px\`), tablet (\`768px\`), and desktop (\`1280px\`) layouts with Tailwind utilities (\`sm:\`, \`md:\`, \`lg:\`).`;
    code = '<button aria-label="Save issue" class="px-3 py-1.5 rounded-md">Save</button>';
    suggestions = ['React.js starter ideas', 'How do I make my first PR?'];
  } else if (/javascript|node|express|api|async|fetch/.test(q)) {
    reply = `JavaScript / Express tip:\n\n• Always wrap \`await fetch(...)\` in \`try / catch\` and check \`res.ok\`\n• Never expose API keys or \`GITHUB_TOKEN\` in frontend code — keep them in \`.env\` on the Express backend\n• Validate user inputs on the server before saving!`;
    code = 'if (!res.ok) throw new Error(`HTTP ${res.status}`);';
    suggestions = ['How to set GITHUB_TOKEN?', 'React.js starter ideas', 'Explain Conventional Commits'];
  } else if (/token|env|rate\s*limit|github\s*api|503|429/.test(q)) {
    reply = `To avoid GitHub API rate limits (60 req/hr unauthenticated → 5,000 req/hr authenticated):\n\n1. Copy \`.env.example\` to \`.env\` in the \`FirstPR/\` folder.\n2. Create a read-only Personal Access Token on GitHub.\n3. Add \`GITHUB_TOKEN=your_token\` inside \`.env\` and restart with \`.\\start.ps1\`.\n\nYour token stays strictly server-side and is never sent to the browser!`;
    code = 'Copy-Item .env.example .env';
    suggestions = ['How do I make my first PR?', 'Explain Git branching'];
  } else if (/xp|tier|streak|badge|score|level/.test(q)) {
    reply = `FirstPR's **Java ContributorMetricsEngine** calculates your progress automatically:\n\n• **Merged PR:** +150 XP\n• **Open PR:** +60 XP\n• **Draft PR:** +25 XP\n• **Saved Issue:** +10 XP\n\nTiers: Explorer (0) → Rising Contributor (300) → Open Source Regular (600) → Core Maintainer (1000+).`;
    suggestions = ['How do I make my first PR?', 'Check my PR title: feat: add profile photo'];
  } else if (/description|write\s+.*pr|template/.test(q)) {
    reply = `A great PR description helps maintainers review in 2 minutes:\n\n• **What changed:** 1–2 concise sentences\n• **Why:** reference the issue (\`Closes #123\`)\n• **How tested:** mention browser/unit tests you ran\n• **Screenshots:** attach before/after images for UI edits!`;
    code = 'Closes #123\n\n- Fixed focus ring contrast on dark buttons\n- Tested on desktop & mobile Chrome';
    suggestions = ['Check my PR title: fix: button contrast', 'How to push my branch?'];
  } else if (/push/.test(q)) {
    reply = `Once your changes are committed, push your branch to your fork with \`-u\` so Git remembers the upstream tracking branch:`;
    code = 'git add . && git commit -m "fix: update docs" && git push -u origin fix/update-docs';
    suggestions = ['How to write a good PR description?', 'How to fix merge conflicts?'];
  } else if (/hi|hello|hey|help|who\s+are\s+you/.test(q)) {
    reply = `Hey ${studentName}! 👋 I'm your **FirstPR AI Mentor**. Ask me anything about:\n\n• Making your first Pull Request\n• Git commands, branches, & merge conflicts\n• **Java**, **HTML**, **CSS**, **JavaScript**, or **React.js** doubts\n• Checking a PR title (try: \`check my PR title: feat: add dark mode\`)!`;
    suggestions = ['How do I make my first PR?', 'Explain Git branching', 'Java open source tips', 'React.js starter ideas'];
  } else {
    reply = `Great question, ${studentName}! While I specialize in open source, Git, PR reviews, and **Java / HTML / CSS / JavaScript / React.js**, here's a quick tip for **"${message.slice(0, 60)}"**:\n\nBreak the problem into the smallest testable step, check the repository's \`README.md\` or \`CONTRIBUTING.md\`, and verify your change locally before opening your PR. Try asking me to review a PR title or explain a Git command!`;
    suggestions = ['Check my PR title: feat: add search', 'How do I make my first PR?', 'How to fix merge conflicts?', 'React.js starter ideas'];
  }

  res.json({
    reply,
    code,
    suggestions,
    poweredBy,
    timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`[FirstPR Express Server] Running at http://localhost:${PORT}`);
  console.log(`[FirstPR Express Server] Connected Java target: http://${JAVA_HOST}:${JAVA_PORT}`);
});
