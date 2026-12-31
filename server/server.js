const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFile } = require('child_process');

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

function inferDifficulty(labels, title = '', body = '') {
  const lower = (labels || []).map((l) => String(l).toLowerCase());
  const text = `${title} ${body}`.toLowerCase();
  if (lower.some((l) => l.includes('good first') || l.includes('beginner') || l.includes('easy') || l.includes('first-timers'))) {
    return 'Beginner';
  }
  if (
    lower.some((l) => l.includes('advanced') || l.includes('hard') || l.includes('expert') || l.includes('complex') || l.includes('performance') || l.includes('security') || l.includes('architecture')) ||
    /\b(refactor architecture|memory leak|concurrency|race condition|performance regression|migration)\b/.test(text)
  ) {
    return 'Advanced';
  }
  return 'Intermediate';
}

function isEnglishText(text = '') {
  const s = String(text || '').trim();
  if (!s) return true;
  // Strictly exclude Chinese/CJK, fullwidth punctuation, Hiragana/Katakana, Hangul, Cyrillic, Arabic, Devanagari, Thai, Hebrew
  if (/[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(s)) {
    return false;
  }
  const letters = s.match(/\p{L}/gu) || [];
  if (!letters.length) return true;
  const latinLetters = s.match(/[A-Za-z]/g) || [];
  return latinLetters.length / letters.length >= 0.85;
}

async function fetchGitHubJsonWithRetry(url, headers, { timeoutMs = 18000, retries = 1 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`GitHub API ${res.status}: ${errText.slice(0, 140)}`);
        err.status = res.status;
        // Do not retry client errors (400/403/404/422/429)
        if (res.status >= 400 && res.status < 500) {
          throw err;
        }
        lastErr = err;
      } else {
        return await res.json();
      }
    } catch (err) {
      lastErr = err;
      if (err.status && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
  }
  throw lastErr || new Error('GitHub API request failed');
}

async function fetchGitHubIssues({ languages, label = 'both', q = '', perPage = 40 }) {
  const selectedLangs = languages.length ? languages : ['Java', 'JavaScript'];
  const langKey = selectedLangs.slice().sort().join('|');
  const cacheKey = `en-strict::${langKey}::${label}::${q.trim().toLowerCase()}`;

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

  // Query languages sequentially with retry + generous timeout to avoid bursting
  // GitHub search and triggering "The operation was aborted due to timeout".
  const langQueries = buildLanguageQuery(selectedLangs);
  const activeLangs = (langQueries.length ? langQueries : ['']).slice(0, 2);
  const perRequestCount = Math.max(10, Math.min(25, Math.ceil(perPage / Math.max(1, activeLangs.length))));

  const results = [];
  let lastErr = null;

  for (const langClause of activeLangs) {
    const parts = langClause ? [...queryClauses, langClause] : [...queryClauses];
    const searchQuery = encodeURIComponent(parts.join(' '));
    const url = `https://api.github.com/search/issues?q=${searchQuery}&sort=updated&order=desc&per_page=${perRequestCount}`;
    try {
      const json = await fetchGitHubJsonWithRetry(url, headers, { timeoutMs: 18000, retries: 1 });
      results.push({ items: json.items || [], totalCount: json.total_count || 0 });
    } catch (err) {
      lastErr = err;
    }
  }

  if (!results.length) {
    throw lastErr || new Error('GitHub API request failed');
  }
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
      const labelNames = (item.labels || []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean);
      const authorLogin = item.user?.login || 'community';
      // Strictly keep only English-language repositories, titles, descriptions, labels, and authors
      if (
        !isEnglishText(repoName) ||
        !isEnglishText(item.title) ||
        !isEnglishText(rawBody) ||
        !isEnglishText(authorLogin) ||
        labelNames.some((lb) => !isEnglishText(lb))
      ) {
        continue;
      }
      mergedItems.push({
        id: `GH-${item.number}`,
        githubId: item.id,
        repo: repoName,
        title: item.title,
        language: detectIssueLanguage(item, selectedLangs),
        difficulty: inferDifficulty(labelNames, item.title, rawBody),
        labels: labelNames.slice(0, 5),
        comments: item.comments || 0,
        stars: null,
        updatedAt: formatRelativeTime(item.updated_at),
        updatedTimestamp: item.updated_at ? new Date(item.updated_at).getTime() : Date.now(),
        description: rawBody ? (rawBody.length > 180 ? rawBody.slice(0, 180) + '…' : rawBody) : 'Open issue available on GitHub. Click to view full details and discussion.',
        estimatedMinutes: inferDifficulty(labelNames, item.title, rawBody) === 'Beginner' ? 30 : inferDifficulty(labelNames, item.title, rawBody) === 'Advanced' ? 90 : 45,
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

  let items = [...map.values()].filter(
    (i) => isEnglishText(i.repo) && isEnglishText(i.title) && isEnglishText(i.description)
  );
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

const githubReposCache = new Map();

function inferRepoSkills(repo) {
  const skills = new Set();
  if (repo.language) skills.add(repo.language);
  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  for (const t of topics.slice(0, 6)) {
    const clean = String(t).toLowerCase();
    if (clean.includes('react')) skills.add('React.js');
    else if (clean.includes('spring')) skills.add('Spring Boot');
    else if (clean.includes('node')) skills.add('Node.js');
    else if (clean.includes('express')) skills.add('Express.js');
    else if (clean.includes('tailwind')) skills.add('Tailwind CSS');
    else if (clean.includes('html')) skills.add('HTML');
    else if (clean.includes('css')) skills.add('CSS');
    else if (clean.includes('java') && !clean.includes('javascript')) skills.add('Java');
    else if (clean.includes('javascript') || clean === 'js') skills.add('JavaScript');
    else if (clean.includes('typescript') || clean === 'ts') skills.add('TypeScript');
    else if (clean.includes('git')) skills.add('Git');
    else if (clean.includes('docker')) skills.add('Docker');
    else if (clean.includes('api') || clean.includes('rest')) skills.add('REST API');
    else if (clean.includes('test') || clean.includes('junit')) skills.add('Testing');
  }
  skills.add('Git');
  if (skills.size < 3) skills.add('GitHub PR Workflow');
  return [...skills].slice(0, 5);
}

function inferRepoDifficulty(repo) {
  const stars = Number(repo.stargazers_count || 0);
  const topics = (repo.topics || []).map((t) => String(t).toLowerCase());
  if (topics.some((t) => t.includes('beginner') || t.includes('first-timers') || t.includes('starter') || t.includes('good-first'))) {
    return 'Beginner';
  }
  if (stars > 40000) return 'Intermediate';
  return 'Beginner';
}

function buildAiRepoReason(repo, difficulty, skills) {
  const starsFmt = Number(repo.stargazers_count || 0).toLocaleString();
  const topSkills = skills.slice(0, 3).join(', ');
  if (difficulty === 'Beginner') {
    return `AI Pick: Active English repo (${starsFmt} stars) with beginner-friendly issues matching ${topSkills}.`;
  }
  return `AI Pick: High-impact project (${starsFmt} stars) ideal for leveling up in ${topSkills}.`;
}

// API: Real GitHub Repository Explorer with Stars, Forks & AI-Powered Recommendations
app.get('/api/github/repositories', async (req, res) => {
  const store = readStore();
  const requested = normalizeLanguages(req.query.languages);
  const languages = requested.length
    ? requested
    : store.profile.preferredLanguages || ['Java', 'JavaScript', 'React.js'];
  const q = String(req.query.q || '').trim();
  const limit = Math.max(2, Math.min(12, Number(req.query.limit) || 6));

  const cacheKey = `repos-en::${languages.slice().sort().join('|')}::${q.toLowerCase()}::${limit}`;
  const cached = githubReposCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 3 * 60 * 1000) {
    return res.json({ ...cached.data, cached: true });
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
    const langClauses = buildLanguageQuery(languages);
    const activeClauses = (langClauses.length ? langClauses : ['language:JavaScript']).slice(0, 2);
    const perReq = Math.max(8, Math.ceil((limit * 2) / activeClauses.length));

    const fulfilled = [];
    let lastErr = null;
    for (const clause of activeClauses) {
      const parts = ['good-first-issues:>0', 'archived:false', clause];
      if (q) parts.push(q);
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(parts.join(' '))}&sort=stars&order=desc&per_page=${perReq}`;
      try {
        fulfilled.push(await fetchGitHubJsonWithRetry(url, headers, { timeoutMs: 18000, retries: 1 }));
      } catch (err) {
        lastErr = err;
      }
    }
    if (!fulfilled.length) {
      throw lastErr || new Error('GitHub Repositories API request failed');
    }

    const seen = new Set();
    let repos = [];
    for (const batch of fulfilled) {
      for (const item of batch.items || []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        const desc = (item.description || '').trim();
        if (!isEnglishText(item.full_name) || !isEnglishText(desc)) continue;

        const difficulty = inferRepoDifficulty(item);
        const requiredSkills = inferRepoSkills(item);
        repos.push({
          id: `REPO-${item.id}`,
          fullName: item.full_name,
          description: desc || 'Open-source repository welcoming beginner contributions.',
          url: item.html_url,
          cloneUrl: item.clone_url || `https://github.com/${item.full_name}.git`,
          language: item.language || languages[0] || 'JavaScript',
          stars: item.stargazers_count || 0,
          forks: item.forks_count || 0,
          openIssues: item.open_issues_count || 0,
          topics: (item.topics || []).filter(isEnglishText).slice(0, 4),
          license: item.license?.spdx_id || 'Open Source',
          updatedAt: formatRelativeTime(item.updated_at),
          difficulty,
          requiredSkills,
          aiReason: buildAiRepoReason(item, difficulty, requiredSkills),
        });
      }
    }

    // Rank repositories with modular Java 17 IssueMatchRanker
    try {
      const rec = await callJavaService('/java/recommend', 'POST', {
        skills: [...new Set([...(store.profile.skills || []), ...languages])],
        issues: repos.map((r) => `${r.id}|${r.language}|${r.difficulty}`),
      });
      const scoreMap = new Map((rec.recommendations || []).map((x) => [x.id, x.matchScore]));
      repos = repos.map((repo) => ({
        ...repo,
        matchScore: scoreMap.get(repo.id) ?? 82,
        rankedBy: rec.computedBy || 'Java IssueMatchRanker',
      }));
    } catch {
      repos = repos.map((repo) => ({
        ...repo,
        matchScore: 84,
        rankedBy: 'Node.js fallback',
      }));
    }

    repos.sort((a, b) => b.matchScore - a.matchScore || b.stars - a.stars);
    repos = repos.slice(0, limit);

    const payload = {
      source: 'github',
      languages,
      count: repos.length,
      repositories: repos,
      fetchedAt: new Date().toISOString(),
    };
    githubReposCache.set(cacheKey, { ts: Date.now(), data: payload });
    res.json({ ...payload, cached: false });
  } catch (err) {
    const isRateLimit = /403|429/.test(err.message);
    res.status(isRateLimit ? 429 : 503).json({
      source: 'github',
      error: err.message,
      hint: isRateLimit
        ? 'GitHub API rate limit reached. Add GITHUB_TOKEN in .env and restart the server.'
        : 'Unable to reach GitHub Repositories API right now. Check your connection and click Retry.',
    });
  }
});

// API: Live GitHub Pull Requests for a student's GitHub username
app.get('/api/github/pulls/:username', async (req, res) => {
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
    const query = encodeURIComponent(`type:pr author:${cleanUser}`);
    const data = await fetchGitHubJsonWithRetry(
      `https://api.github.com/search/issues?q=${query}&sort=updated&order=desc&per_page=10`,
      headers,
      { timeoutMs: 15000, retries: 1 }
    );

    const pulls = (data.items || []).map((it) => {
      const repo = repoFromApiUrl(it.repository_url);
      const isMerged = Boolean(it.pull_request?.merged_at);
      const status = isMerged ? 'Merged' : it.state === 'open' ? 'Open' : 'Closed';
      return {
        id: `GHPR-${it.number}`,
        number: `#${it.number}`,
        title: it.title,
        repo,
        status,
        url: it.html_url,
        comments: it.comments || 0,
        updatedAt: formatRelativeTime(it.updated_at),
        date: String(it.updated_at || '').slice(0, 10),
        source: 'github',
      };
    });

    res.json({
      source: 'github-live',
      username: cleanUser,
      totalCount: data.total_count || pulls.length,
      pulls,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      error: `Unable to load live pull requests for @${cleanUser}: ${err.message}`,
    });
  }
});

// API: Real Live GitHub Contribution Activity & Level Progress
app.get('/api/github/activity/:username', async (req, res) => {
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
    const events = await fetchGitHubJsonWithRetry(
      `https://api.github.com/users/${encodeURIComponent(cleanUser)}/events/public?per_page=100`,
      headers,
      { timeoutMs: 15000, retries: 1 }
    );

    const store = readStore();
    const list = Array.isArray(events) ? events : [];
    const dayCounts = new Map();

    let pushCount = 0;
    let prCount = 0;
    let issueCount = 0;
    let otherCount = 0;

    for (const ev of list) {
      const dateStr = String(ev.created_at || '').slice(0, 10);
      if (dateStr) {
        dayCounts.set(dateStr, (dayCounts.get(dateStr) || 0) + 1);
      }
      if (ev.type === 'PushEvent') pushCount++;
      else if (ev.type === 'PullRequestEvent' || ev.type === 'PullRequestReviewEvent') prCount++;
      else if (ev.type === 'IssuesEvent' || ev.type === 'IssueCommentEvent') issueCount++;
      else otherCount++;
    }

    // Build real 28-day heatmap array (oldest -> today)
    const today = new Date();
    const heatmap = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const count = dayCounts.get(dateStr) || 0;
      const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      heatmap.push({ date: dateStr, count, level });
    }

    // Compute real current streak from heatmap
    let liveStreak = 0;
    for (let i = heatmap.length - 1; i >= 0; i--) {
      if (heatmap[i].count > 0) liveStreak++;
      else if (i < heatmap.length - 1) break; // allow today to be 0 if yesterday was active
    }

    // Combine real local contributions + live GitHub events through Java ContributorMetricsEngine
    const localMerged = store.contributions.filter((c) => c.status === 'Merged').length;
    const localOpen = store.contributions.filter((c) => c.status === 'Open').length;
    const localDrafts = store.contributions.filter((c) => c.status === 'Draft').length;
    const saved = new Set([
      ...store.issues.filter((i) => i.bookmarked).map((i) => i.id),
      ...(store.savedIssues || []).map((i) => i.id),
    ]).size;

    const mergedTotal = localMerged + Math.floor(prCount / 2);
    const openTotal = localOpen + (prCount - Math.floor(prCount / 2)) + Math.min(5, Math.floor(pushCount / 5));
    const draftTotal = localDrafts + issueCount;

    let metrics;
    try {
      metrics = await callJavaService('/java/streak', 'POST', {
        merged: mergedTotal,
        open: openTotal,
        drafts: draftTotal,
        bookmarked: saved,
      });
    } catch {
      metrics = fallbackStreak({
        merged: mergedTotal,
        open: openTotal,
        drafts: draftTotal,
        bookmarked: saved,
      });
    }

    res.json({
      source: 'github-live',
      username: cleanUser,
      totalEvents: list.length,
      breakdown: { pushCount, prCount, issueCount, otherCount },
      liveStreakDays: liveStreak,
      heatmap,
      metrics: {
        ...metrics,
        streakDays: Math.max(liveStreak, metrics.streakDays || 0),
      },
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      error: `Unable to load live GitHub activity for @${cleanUser}: ${err.message}`,
    });
  }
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

// API: Real Java Code Execution (local JDK 17 javac + java with strict timeout)
app.post('/api/code/run-java', (req, res) => {
  const code = String(req.body?.code || '');
  if (!code.trim()) {
    return res.status(400).json({ error: 'Code cannot be empty.' });
  }
  if (code.length > 20000) {
    return res.status(400).json({ error: 'Code is too large (max 20,000 characters).' });
  }

  const classMatch = code.match(/public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  const className = classMatch ? classMatch[1] : 'Solution';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'firstpr-java-'));
  const filePath = path.join(tempDir, `${className}.java`);

  const cleanup = () => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  };

  try {
    fs.writeFileSync(filePath, code, 'utf8');
  } catch (err) {
    cleanup();
    return res.status(500).json({ error: `Failed to write temp file: ${err.message}` });
  }

  execFile('javac', [filePath], { timeout: 8000, cwd: tempDir }, (compileErr, _cOut, cStderr) => {
    if (compileErr) {
      cleanup();
      return res.json({
        ok: false,
        stage: 'compile',
        output: cStderr || compileErr.message,
      });
    }

    execFile('java', ['-cp', tempDir, className], { timeout: 5000, cwd: tempDir }, (runErr, stdout, stderr) => {
      cleanup();
      if (runErr) {
        return res.json({
          ok: false,
          stage: 'runtime',
          output: stderr || stdout || (runErr.killed ? 'Execution timed out (5s limit).' : runErr.message),
        });
      }
      return res.json({
        ok: true,
        stage: 'success',
        output: stdout || stderr || '(Program exited with no output — add System.out.println(...) to display results.)',
      });
    });
  });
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

// API: Student-Friendly Context-Aware AI Mentor Assistant Chatbot
app.post('/api/assistant/chat', async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message) {
    return res.status(400).json({ error: 'Please type a question for the AI Mentor.' });
  }

  const context = req.body?.context || {};
  const store = readStore();
  const studentName = (store.profile?.name || 'there').split(/\s+/)[0];
  const preferredLangs = Array.isArray(context.preferredLanguages) && context.preferredLanguages.length
    ? context.preferredLanguages
    : store.profile?.preferredLanguages || ['Java', 'JavaScript', 'React.js'];
  const activeView = String(context.activeView || 'dashboard');
  const q = message.toLowerCase();

  let reply = '';
  let code = '';
  let suggestions = [
    'My progress summary',
    'How do I make my first PR?',
    'Fork vs Clone',
    'Check my PR title: feat: add dark mode',
  ];
  let poweredBy = 'FirstPR AI Mentor';

  const prTitleMatch = message.match(/(?:check|analyze|review|score)\s+(?:my\s+)?pr(?:\s+title)?[:\s]+(.+)/i);
  const branchMatch = message.match(/(?:suggest|generate|make)\s+(?:a\s+)?branch(?:\s+name)?(?:\s+for)?[:\s]+(.+)/i);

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
    reply = `I ran your PR title through the **Java PR Analyzer**!\n\n• **Score:** ${analysis.score}/100 (${analysis.grade})\n• **Suggested Commit:** ${analysis.suggestedCommit}\n• **Suggested Branch:** ${analysis.suggestedBranch}\n\nNext tip: ${(analysis.suggestions && analysis.suggestions[0]) || 'Looks great — ready to push!'}`;
    code = `git checkout -b ${analysis.suggestedBranch}`;
    suggestions = ['Explain Conventional Commits', 'How to write a good PR description?', 'How to push my branch?'];
  } else if (branchMatch && branchMatch[1]) {
    const topic = branchMatch[1].trim();
    const payload = { title: topic, branch: '', description: '', testsAdded: false, issueLinked: false };
    let analysis;
    try {
      analysis = await callJavaService('/java/analyze-pr', 'POST', payload);
    } catch {
      analysis = fallbackAnalyzePr(payload);
    }
    poweredBy = analysis.analyzedBy || 'Java PrReadinessAnalyzer';
    reply = `Here's a clean branch name for **${topic}** generated by our Java utility:`;
    code = `git checkout -b ${analysis.suggestedBranch}`;
    suggestions = [`Check my PR title: ${analysis.suggestedCommit}`, 'How to push my branch?', 'How to fix merge conflicts?'];
  } else if (/progress|my\s+stats|my\s+xp|how\s+am\s+i\s+doing|summary/.test(q)) {
    const merged = store.contributions.filter((c) => c.status === 'Merged').length;
    const open = store.contributions.filter((c) => c.status === 'Open').length;
    const drafts = store.contributions.filter((c) => c.status === 'Draft').length;
    const saved = new Set([
      ...store.issues.filter((i) => i.bookmarked).map((i) => i.id),
      ...(store.savedIssues || []).map((i) => i.id),
    ]).size;
    let metrics;
    try {
      metrics = await callJavaService('/java/streak', 'POST', { merged, open, drafts, bookmarked: saved });
    } catch {
      metrics = fallbackStreak({ merged, open, drafts, bookmarked: saved });
    }
    poweredBy = metrics.computedBy || 'Java ContributorMetricsEngine';
    const goal = store.profile?.goalPrs || 5;
    reply = `Here's your live progress snapshot, **${studentName}**!\n\n• **Tier:** ${metrics.tier} (${metrics.xp} XP · ${metrics.progressPercent}% to next level)\n• **Streak:** ${metrics.streakDays} days\n• **Pull Requests:** ${merged} merged, ${open} open, ${drafts} draft (Goal: ${goal})\n• **Saved Issues:** ${saved} bookmarked\n• **Focus Languages:** ${preferredLangs.join(', ')}`;
    suggestions = ['Recommend an issue for me', 'Check my PR title: feat: update readme', 'How does PR XP work?'];
  } else if (/recommend|which\s+issue|suggest\s+an?\s+issue|best\s+issue/.test(q)) {
    const lowerPref = preferredLangs.map((l) => l.toLowerCase().replace('.js', ''));
    const matching = store.issues.filter((i) =>
      lowerPref.some((l) => i.language.toLowerCase().includes(l))
    );
    const pick = matching[0] || store.issues[0];
    reply = pick
      ? `Based on your preferred languages (**${preferredLangs.join(', ')}**), I recommend starting with:\n\n• **${pick.title}**\n• **Repo:** ${pick.repo} (${pick.language} · ${pick.difficulty})\n• **Est. Time:** ~${pick.estimatedMinutes} min\n\nOpen **Explore Issues** to search live English-only GitHub issues!`
      : 'Head to **Explore Issues** and pick a **good first issue** matching your selected languages.';
    code = `git clone https://github.com/${pick ? pick.repo : 'owner/repo'}.git`;
    suggestions = ['How do I make my first PR?', 'Suggest a branch name for: fix issue', 'My progress summary'];
  } else if (/fork\s+vs\s+clone|difference.*fork.*clone/.test(q)) {
    reply = `Great question, ${studentName}! Here's the simple difference:\n\n• **Fork:** Creates your personal copy of someone else's repo on **GitHub** (in the cloud).\n• **Clone:** Downloads a repository from GitHub onto your **computer** so you can edit it in VS Code.`;
    code = 'git clone https://github.com/<your-username>/<repo-name>.git';
    suggestions = ['How do I sync my fork?', 'Explain Git branching', 'Pull request vs Issue'];
  } else if (/pr\s+vs\s+issue|pull\s+request\s+vs\s+issue/.test(q)) {
    reply = `• **Issue:** A task, bug report, or feature request describing *what* needs to be done.\n• **Pull Request (PR):** Your proposed *code change* that solves an issue — maintainers review it and merge it into the project!`;
    suggestions = ['How do I make my first PR?', 'How to write a good PR description?'];
  } else if (/rebase\s+vs\s+merge|rebase/.test(q)) {
    reply = `Both combine changes from another branch:\n\n• **git merge:** Preserves exact commit history with a merge commit (safest for beginners!).\n• **git rebase:** Replays your commits on top of the latest branch for a clean linear history (never rebase shared branches).`;
    code = 'git fetch upstream && git merge upstream/main';
    suggestions = ['How to fix merge conflicts?', 'Explain Git branching'];
  } else if (/undo|reset|revert|mistake|unstage/.test(q)) {
    reply = `No worries — Git makes undoing mistakes super safe:\n\n• **Undo last commit (keep edits):** \`git reset --soft HEAD~1\`\n• **Unstage a file:** \`git restore --staged <file>\`\n• **Undo edits in a file:** \`git restore <file>\``;
    code = 'git reset --soft HEAD~1';
    suggestions = ['What is git stash?', 'How to fix merge conflicts?'];
  } else if (/status|diff|log/.test(q)) {
    reply = `Three everyday commands every open-source contributor uses:\n\n• **git status:** See modified & staged files\n• **git diff:** Inspect line-by-line changes\n• **git log --oneline -n 5:** View recent commit history`;
    code = 'git status && git diff';
    suggestions = ['Explain Conventional Commits', 'How to push my branch?'];
  } else if (/eaddrinuse|port\s*3000|404|503|429|cors|error|debug|failed/.test(q)) {
    reply = `Quick debugging checklist for **FirstPR**:\n\n• **EADDRINUSE / 404 on new route:** Restart with \`.\\start.ps1\` — it automatically clears stale processes on ports 3000 & 8081.\n• **429 Rate Limit:** Add \`GITHUB_TOKEN\` inside \`.env\` and restart.\n• **503 GitHub unreachable:** Check internet access and hit **Retry**.`;
    code = '.\\start.ps1';
    suggestions = ['How to set GITHUB_TOKEN?', 'My progress summary'];
  } else if (/first\s*pr|first\s*pull|start\s*contribut|how\s+to\s+contribut/.test(q)) {
    reply = `Awesome goal, ${studentName}! Follow this 4-step path:\n\n1. Open **Explore Issues** and pick an English **good first issue** in ${preferredLangs.join(', ')}.\n2. **Fork** the repo on GitHub and **clone** your fork locally.\n3. Create a clean branch, make one focused fix, and commit.\n4. **Push** and open your PR with \`Closes #issue-number\`.`;
    code = 'git checkout -b fix/my-first-pr && git push -u origin fix/my-first-pr';
    suggestions = ['Fork vs Clone', 'Check my PR title: feat: add dark mode', 'How to write a good PR description?'];
  } else if (/merge\s*conflict|conflict/.test(q)) {
    reply = `Don't panic — every developer solves merge conflicts!\n\n1. Sync your fork with \`upstream/main\`.\n2. Open the conflicted file and remove \`<<<<<<<\`, \`=======\`, \`>>>>>>>\` after keeping the right code.\n3. Stage and commit the resolved file.`;
    code = 'git fetch upstream && git merge upstream/main';
    suggestions = ['What is git stash?', 'Undo last commit safely', 'Rebase vs Merge'];
  } else if (/branch|checkout|switch/.test(q)) {
    reply = `Always work on a dedicated branch instead of \`main\`!\n\n• **feat/** new features\n• **fix/** bug fixes\n• **docs/** documentation\n• **test/** unit tests`;
    code = 'git checkout -b feat/student-profile-card';
    suggestions = ['Suggest a branch name for: fix navbar bug', 'How to push my branch?'];
  } else if (/commit|conventional/.test(q)) {
    reply = `Use **Conventional Commits** for clean, maintainer-friendly history:\n\n• **feat:** add language filter chips\n• **fix:** resolve button contrast on mobile\n• **docs:** clarify Node.js setup steps\n• **test:** cover empty input edge cases`;
    code = 'git commit -m "feat(ui): add responsive issue cards"';
    suggestions = ['Check my PR title: feat: add search bar', 'How to push my branch?'];
  } else if (/stash/.test(q)) {
    reply = `**git stash** safely shelves your uncommitted edits so you can switch branches or pull updates, then restores them with **git stash pop**.`;
    code = 'git stash && git pull origin main && git stash pop';
    suggestions = ['Undo last commit safely', 'How to fix merge conflicts?'];
  } else if (/sync|upstream|pull|fetch/.test(q)) {
    reply = `Keep your fork updated with the original project by adding **upstream** once and merging **upstream/main**:`;
    code = 'git remote add upstream https://github.com/ORIGINAL/REPO.git && git fetch upstream && git merge upstream/main';
    suggestions = ['How to fix merge conflicts?', 'Fork vs Clone'];
  } else if (/java|spring|maven|junit|oop/.test(q)) {
    reply = `Great Java open-source tip, ${studentName}! Starter Java PRs often include:\n\n• Adding clear **Javadoc** comments\n• Writing **JUnit** edge-case tests (null / empty inputs)\n• Improving input validation & exception messages\n\nCompile and run checks locally before pushing!`;
    code = 'javac -d out src/*.java && java -cp out Main';
    suggestions = ['Recommend an issue for me', 'React.js starter ideas'];
  } else if (/react|hook|usestate|useeffect|jsx|component/.test(q)) {
    reply = `React.js best practices for clean PRs:\n\n• Keep components small and single-purpose\n• Always handle **loading**, **error**, and **empty** UI states\n• Include stable \`key\` props when rendering lists`;
    code = 'const [loading, setLoading] = useState(false);';
    suggestions = ['HTML & CSS accessibility tips', 'JavaScript tip for beginners'];
  } else if (/html|css|tailwind|responsive|a11y|accessibility/.test(q)) {
    reply = `UI & Accessibility PRs are great first contributions!\n\n• Use semantic tags (\`main\`, \`nav\`, \`article\`, \`button\`)\n• Add \`aria-label\` on icon buttons and \`alt\` on images\n• Check mobile (375px), tablet (768px), and desktop (1280px) views.`;
    code = '<button aria-label="Save issue" class="px-3 py-1.5 rounded-md">Save</button>';
    suggestions = ['React.js starter ideas', 'How do I make my first PR?'];
  } else if (/javascript|node|express|api|async|fetch/.test(q)) {
    reply = `JavaScript & Express best practices:\n\n• Wrap \`await fetch()\` in **try / catch** and verify \`res.ok\`\n• Keep secrets like \`GITHUB_TOKEN\` inside \`.env\` on the server\n• Validate all incoming request payloads before saving.`;
    code = 'if (!res.ok) throw new Error(`HTTP ${res.status}`);';
    suggestions = ['How to set GITHUB_TOKEN?', 'Debug 404 or 503 error'];
  } else if (/token|env|rate\s*limit|github\s*api/.test(q)) {
    reply = `Boost GitHub API limits from **60/hr → 5,000/hr**:\n\n1. Copy \`.env.example\` to \`.env\` inside \`FirstPR/\`.\n2. Add \`GITHUB_TOKEN=your_read_only_token\`.\n3. Restart with \`.\\start.ps1\`.`;
    code = 'Copy-Item .env.example .env';
    suggestions = ['Debug 404 or 503 error', 'How do I make my first PR?'];
  } else if (/xp|tier|streak|badge|level/.test(q)) {
    reply = `FirstPR's **Java ContributorMetricsEngine** awards XP:\n\n• **Merged PR:** +150 XP\n• **Open PR:** +60 XP\n• **Draft PR:** +25 XP\n• **Saved Issue:** +10 XP\n\nTiers: Explorer (0) → Rising (300) → Regular (600) → Maintainer (1000+).`;
    suggestions = ['My progress summary', 'Recommend an issue for me'];
  } else if (/description|write\s+.*pr|template/.test(q)) {
    reply = `Write PR descriptions maintainers love:\n\n• **What changed:** 1–2 crisp sentences\n• **Why:** include \`Closes #123\`\n• **Verification:** note tests or browsers checked\n• **Screenshots:** attach before/after for UI updates.`;
    code = 'Closes #123\n\n- Improved dark mode contrast\n- Verified on desktop & mobile';
    suggestions = ['Check my PR title: fix: button contrast', 'How to push my branch?'];
  } else if (/push/.test(q)) {
    reply = `Push your committed branch to your fork with \`-u\` to set upstream tracking:`;
    code = 'git add . && git commit -m "fix: update docs" && git push -u origin fix/update-docs';
    suggestions = ['How to write a good PR description?', 'Undo last commit safely'];
  } else if (/hi|hello|hey|help|who\s+are\s+you/.test(q)) {
    reply = `Hey **${studentName}**! 👋 I'm your upgraded **FirstPR AI Mentor** (currently watching **${activeView}**).\n\nI can help with:\n• Live **progress summaries** & **issue recommendations**\n• **PR title checks** & **branch name generation** via Java\n• **Git workflows**, **debugging**, and **${preferredLangs.join(', ')}** doubts!`;
    suggestions = ['My progress summary', 'Recommend an issue for me', 'Fork vs Clone', 'Check my PR title: feat: add dark mode'];
  } else {
    reply = `Great question, **${studentName}**! Here's a quick engineering tip for **"${message.slice(0, 60)}"**:\n\nBreak it into one small testable step, check the project's \`README.md\` or \`CONTRIBUTING.md\`, and verify locally before opening a PR. Try asking me for **"My progress summary"**, **"Recommend an issue for me"**, or **"Check my PR title: feat: ..."**.`;
    suggestions = ['My progress summary', 'Recommend an issue for me', 'How do I make my first PR?', 'Debug 404 or 503 error'];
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
