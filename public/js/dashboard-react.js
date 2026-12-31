/* =====================================================================
   FirstPR Dashboard — React.js 18 + JavaScript Frontend
   Features:
   - Sidebar navigation (Dashboard, Explore Issues, Project Guide,
     Contribution Guide, My Contribution, Profile)
   - localStorage persistence for user preferences
   - Loading indicators (spinners & skeleton shimmer cards)
   - Error Boundary + dismissible error banners with Retry
   - Secure env-based GitHub API integration (no secrets in frontend)
   ===================================================================== */

(function () {
  if (!window.React || !window.ReactDOM) {
    const el = document.getElementById('root');
    if (el) {
      el.innerHTML =
        '<div style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#0d1117;color:#c9d1d9;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;">' +
        '<div style="max-width:460px;background:#161b22;border:1px solid #30363d;border-radius:10px;padding:24px;text-align:center;">' +
        '<h2 style="color:#f0f6fc;margin-bottom:10px;">React failed to load</h2>' +
        '<p style="color:#8b949e;margin-bottom:16px;">Please restart the server with <code>.\\start.ps1</code> and refresh <strong>http://localhost:3000/dashboard</strong>.</p>' +
        '<button onclick="location.reload()" style="background:#238636;color:#fff;border:none;border-radius:6px;padding:9px 18px;font-weight:600;cursor:pointer;">Reload Page</button>' +
        '</div></div>';
    }
    return;
  }

  const { useState, useEffect, useCallback, Component, createElement: h } = window.React;

  const PREFS_STORAGE_KEY = 'firstpr_user_preferences_v1';
  const AVAILABLE_LANGUAGES = ['Java', 'HTML', 'CSS', 'JavaScript', 'React.js'];

  const DEFAULT_PREFS = {
    preferredLanguages: ['Java', 'JavaScript', 'React.js'],
    issueSource: 'github',
    label: 'both',
    difficulty: 'all',
    sort: 'match',
    limit: 6,
  };

  const VIEW_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Track your open-source progress and next PR',
    },
    'student-activity': {
      title: 'Student Activity',
      subtitle: 'Saved issues, completed learning topics, Git practice & submissions',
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
    'git-trainer': {
      title: 'Git Command Trainer',
      subtitle: 'Learn every essential Git command and practice in a safe terminal',
    },
    'coding-lab': {
      title: 'Coding Practice Center',
      subtitle: 'Beginner-friendly exercises for Java, HTML, CSS, JavaScript & React.js',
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

  function readLocalPrefs() {
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      const validLangs = Array.isArray(parsed.preferredLanguages)
        ? parsed.preferredLanguages.filter((l) => AVAILABLE_LANGUAGES.includes(l))
        : DEFAULT_PREFS.preferredLanguages;
      return {
        preferredLanguages: validLangs.length ? validLangs : DEFAULT_PREFS.preferredLanguages,
        issueSource: ['github', 'local', 'saved'].includes(parsed.issueSource) ? parsed.issueSource : 'github',
        label: ['both', 'good first issue', 'help wanted'].includes(parsed.label) ? parsed.label : 'both',
        difficulty: ['all', 'Beginner', 'Intermediate', 'Advanced'].includes(parsed.difficulty) ? parsed.difficulty : 'all',
        sort: ['match', 'updated', 'comments', 'title'].includes(parsed.sort) ? parsed.sort : 'match',
        limit: [4, 6, 10].includes(Number(parsed.limit)) ? Number(parsed.limit) : 6,
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function writeLocalPrefs(prefs) {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
      return true;
    } catch {
      return false;
    }
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  function getInitials(name = 'FP') {
    return (
      String(name)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => (p[0] ? p[0].toUpperCase() : ''))
        .join('') || 'FP'
    );
  }

  /* ---------- React Error Boundary ---------- */
  class ErrorBoundary extends Component {
    constructor(props) {
      super(props);
      this.state = { hasError: false, message: '' };
    }
    static getDerivedStateFromError(error) {
      return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
    }
    render() {
      if (this.state.hasError) {
        return h(
          'div',
          { style: { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' } },
          h(
            'div',
            { className: 'card', style: { maxWidth: '480px', textAlign: 'center' } },
            h('h2', { style: { color: 'var(--text-primary)', marginBottom: '10px' } }, 'Something went wrong'),
            h('p', { style: { marginBottom: '18px' } }, this.state.message),
            h(
              'button',
              { className: 'btn btn-primary', onClick: () => window.location.reload() },
              'Reload Dashboard'
            )
          )
        );
      }
      return this.props.children;
    }
  }

  /* ---------- Icons ---------- */
  function NavIcon({ name }) {
    const common = {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    };
    if (name === 'dashboard') {
      return h('svg', common, h('rect', { x: 3, y: 3, width: 7, height: 7, rx: 1 }), h('rect', { x: 14, y: 3, width: 7, height: 7, rx: 1 }), h('rect', { x: 14, y: 14, width: 7, height: 7, rx: 1 }), h('rect', { x: 3, y: 14, width: 7, height: 7, rx: 1 }));
    }
    if (name === 'student-activity') {
      return h('svg', common, h('path', { d: 'M22 12h-4l-3 9L9 3l-3 9H2' }));
    }
    if (name === 'issues') {
      return h('svg', common, h('circle', { cx: 12, cy: 12, r: 9 }), h('line', { x1: 12, y1: 8, x2: 12, y2: 12 }), h('line', { x1: 12, y1: 16, x2: 12.01, y2: 16 }));
    }
    if (name === 'project-guide') {
      return h('svg', common, h('path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }), h('path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }));
    }
    if (name === 'contribution-guide') {
      return h('svg', common, h('circle', { cx: 18, cy: 18, r: 3 }), h('circle', { cx: 6, cy: 6, r: 3 }), h('path', { d: 'M13 6h3a2 2 0 0 1 2 2v7' }), h('line', { x1: 6, y1: 9, x2: 6, y2: 21 }));
    }
    if (name === 'git-trainer') {
      return h('svg', common, h('polyline', { points: '4 17 10 11 4 5' }), h('line', { x1: 12, y1: 19, x2: 20, y2: 19 }));
    }
    if (name === 'coding-lab') {
      return h('svg', common, h('polyline', { points: '16 18 22 12 16 6' }), h('polyline', { points: '8 6 2 12 8 18' }));
    }
    if (name === 'my-contribution') {
      return h('svg', common, h('circle', { cx: 18, cy: 18, r: 3 }), h('circle', { cx: 6, cy: 6, r: 3 }), h('path', { d: 'M6 21V9a9 9 0 0 0 9 9' }));
    }
    return h('svg', common, h('path', { d: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2' }), h('circle', { cx: 12, cy: 7, r: 4 }));
  }

  /* ---------- Reusable UI Components ---------- */
  function ErrorBanner({ message, onRetry, onDismiss }) {
    if (!message) return null;
    return h(
      'div',
      { className: 'error-banner', role: 'alert' },
      h('span', null, h('strong', null, 'Error: '), message),
      h(
        'div',
        { className: 'tag-row' },
        onRetry && h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: onRetry }, 'Retry'),
        onDismiss && h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: onDismiss }, 'Dismiss')
      )
    );
  }

  function IssueSkeleton({ count = 3 }) {
    return h(
      'div',
      { className: 'issues-list', 'aria-busy': 'true', 'aria-label': 'Loading issues' },
      Array.from({ length: count }).map((_, i) =>
        h(
          'div',
          { key: i, className: 'skeleton-card' },
          h('div', { className: 'skeleton-line short' }),
          h('div', { className: 'skeleton-line medium' }),
          h('div', { className: 'skeleton-line full' }),
          h('div', { className: 'skeleton-line short' })
        )
      )
    );
  }

  function LanguageChips({ selected, onToggle }) {
    return h(
      'div',
      { className: 'lang-chips', role: 'group', 'aria-label': 'Preferred Programming Languages' },
      AVAILABLE_LANGUAGES.map((lang) => {
        const isSelected = selected.includes(lang);
        return h(
          'button',
          {
            key: lang,
            type: 'button',
            className: `lang-chip ${isSelected ? 'selected' : ''}`,
            'aria-pressed': isSelected,
            onClick: () => onToggle(lang),
          },
          h('span', { className: 'lang-chip-dot' }),
          h('span', null, lang)
        );
      })
    );
  }

  function difficultyBadge(difficulty = 'Beginner') {
    const d = String(difficulty || 'Beginner').toLowerCase();
    const cls = d === 'advanced' ? 'badge-red' : d === 'intermediate' ? 'badge-yellow' : 'badge-green';
    const label = d === 'advanced' ? 'Advanced' : d === 'intermediate' ? 'Intermediate' : 'Beginner';
    return h('span', { className: `badge ${cls}`, title: `Difficulty: ${label}` }, h('span', { className: 'badge-dot' }), label);
  }

  function IssueCard({ issue, onToggleSave, savingId }) {
    const githubUrl = issue.url || `https://github.com/${issue.repo}`;
    const isSaving = savingId === issue.id;
    return h(
      'article',
      { className: 'issue-card' },
      h(
        'div',
        { className: 'issue-top' },
        h(
          'div',
          { style: { minWidth: 0 } },
          h(
            'div',
            { className: 'issue-repo' },
            h('a', { href: `https://github.com/${issue.repo}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--text-muted)' } }, issue.repo),
            ` · ${issue.id}`,
            issue.updatedAt ? ` · updated ${issue.updatedAt}` : ''
          ),
          h(
            'div',
            { className: 'issue-title' },
            h('a', { href: githubUrl, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--text-primary)' } }, issue.title)
          )
        ),
        h('span', { className: 'badge badge-green' }, `${issue.matchScore ?? 85}% match`)
      ),
      h('p', { style: { fontSize: '0.9rem', color: 'var(--text-muted)' } }, issue.description),
      h(
        'div',
        { className: 'issue-meta' },
        h(
          'div',
          { className: 'tag-row' },
          difficultyBadge(issue.difficulty),
          h('span', { className: 'badge badge-blue' }, issue.language),
          ...(issue.labels || []).map((lb, idx) => {
            const lower = String(lb).toLowerCase();
            const cls = lower.includes('good first') ? 'badge-green' : lower.includes('help wanted') ? 'badge-purple' : '';
            return h('span', { key: `${lb}-${idx}`, className: `badge ${cls}` }, lb);
          }),
          h('span', { className: 'badge' }, `💬 ${issue.comments ?? 0}`),
          issue.stars ? h('span', { className: 'badge' }, `★ ${issue.stars}`) : null
        ),
        h(
          'div',
          { className: 'issue-link-row' },
          h(
            'button',
            {
              type: 'button',
              className: `btn btn-sm ${issue.bookmarked ? 'btn-blue' : 'btn-secondary'}`,
              disabled: isSaving,
              onClick: () => onToggleSave(issue),
            },
            isSaving ? 'Saving...' : issue.bookmarked ? '★ Saved' : '☆ Save'
          ),
          h(
            'a',
            { className: 'btn btn-sm btn-primary', href: githubUrl, target: '_blank', rel: 'noopener noreferrer' },
            'Open on GitHub ↗'
          )
        )
      )
    );
  }

  function PaginationBar({ pagination, onPageChange }) {
    if (!pagination || pagination.totalItems === 0) return null;
    const start = (pagination.page - 1) * pagination.limit + 1;
    const end = Math.min(pagination.totalItems, pagination.page * pagination.limit);
    const pages = Array.from({ length: pagination.totalPages }, (_, i) => i + 1);
    return h(
      'div',
      { className: 'pagination-bar' },
      h(
        'div',
        { className: 'pagination-info' },
        'Showing ',
        h('strong', null, `${start}–${end}`),
        ' of ',
        h('strong', null, pagination.totalItems),
        ` issues · Page ${pagination.page} of ${pagination.totalPages}`
      ),
      h(
        'div',
        { className: 'pagination-controls' },
        h('button', { type: 'button', className: 'page-btn', disabled: !pagination.hasPrev, onClick: () => onPageChange(pagination.page - 1) }, '← Prev'),
        pages.map((p) =>
          h('button', { key: p, type: 'button', className: `page-btn ${p === pagination.page ? 'active' : ''}`, onClick: () => onPageChange(p) }, p)
        ),
        h('button', { type: 'button', className: 'page-btn', disabled: !pagination.hasNext, onClick: () => onPageChange(pagination.page + 1) }, 'Next →')
      )
    );
  }

  function statusBadge(status) {
    if (status === 'Merged') return h('span', { className: 'badge badge-purple' }, 'Merged');
    if (status === 'Open') return h('span', { className: 'badge badge-green' }, 'Open');
    return h('span', { className: 'badge badge-yellow' }, 'Draft');
  }

  /* ---------- Floating Student AI Mentor Chatbot ---------- */
  const CHAT_STORAGE_KEY = 'firstpr_ai_chat_v1';

  function renderRichText(text) {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return h('strong', { key: i, style: { color: 'var(--text-primary)' } }, part.slice(2, -2));
      }
      return part;
    });
  }

  function AIMentorWidget({ studentName, preferredLanguages, activeView, onCopy }) {
    const firstName = String(studentName || 'there').split(/\s+/)[0];
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [thinking, setThinking] = useState(false);
    const [suggestions, setSuggestions] = useState([
      'My progress summary',
      'Recommend an issue for me',
      'Fork vs Clone',
      'Check my PR title: feat: add dark mode',
    ]);
    const [messages, setMessages] = useState(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(CHAT_STORAGE_KEY) || 'null');
        if (Array.isArray(saved) && saved.length) return saved;
      } catch {}
      return [
        {
          id: 'welcome',
          role: 'bot',
          text: `Hey ${firstName}! 👋 I'm your FirstPR AI Mentor.\n\nAsk me any doubt about Git, your first Pull Request, or ${preferredLanguages.join(', ')} — or ask me to check a PR title!`,
          time: 'Now',
          poweredBy: 'FirstPR AI Mentor',
        },
      ];
    });

    const listRef = React.useRef(null);

    useEffect(() => {
      try {
        window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
      } catch {}
    }, [messages]);

    useEffect(() => {
      if (open && listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    }, [messages, thinking, open]);

    const sendQuestion = async (rawText) => {
      const text = String(rawText || input).trim();
      if (!text || thinking) return;

      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const userMsg = { id: `u-${Date.now()}`, role: 'user', text, time: timeLabel };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setThinking(true);

      try {
        const data = await apiJson('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            context: { activeView, preferredLanguages },
          }),
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `b-${Date.now()}`,
            role: 'bot',
            text: data.reply,
            code: data.code || '',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            poweredBy: data.poweredBy || 'FirstPR AI Mentor',
          },
        ]);
        if (Array.isArray(data.suggestions) && data.suggestions.length) {
          setSuggestions(data.suggestions);
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'bot',
            text: `Oops! I couldn't reach the backend (${err.message}). Make sure the Express server is running and try again!`,
            time: timeLabel,
            poweredBy: 'Offline notice',
          },
        ]);
      } finally {
        setThinking(false);
      }
    };

    const clearChat = () => {
      const fresh = [
        {
          id: `w-${Date.now()}`,
          role: 'bot',
          text: `Fresh start, ${firstName}! Ask me anything about open source, Git, or your next Pull Request.`,
          time: 'Now',
          poweredBy: 'FirstPR AI Mentor',
        },
      ];
      setMessages(fresh);
      setSuggestions([
        'How do I make my first PR?',
        'Explain Git branching',
        'React.js starter ideas',
        'How does PR XP work?',
      ]);
    };

    return h(
      React.Fragment,
      null,
      open &&
        h(
          'section',
          { className: 'ai-drawer', 'aria-label': 'FirstPR AI Mentor Chatbot' },
          h(
            'div',
            { className: 'ai-header' },
            h(
              'div',
              { className: 'ai-header-left' },
              h('div', { className: 'ai-avatar' }, 'AI'),
              h(
                'div',
                null,
                h('div', { style: { fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem', lineHeight: 1.2 } }, 'FirstPR AI Mentor'),
                h('div', { style: { fontSize: '0.74rem', color: 'var(--accent-green)' } }, `● Online · ${activeView} · English only`)
              )
            ),
            h(
              'div',
              { className: 'tag-row' },
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: clearChat, title: 'Clear chat' }, 'Clear'),
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => setOpen(false), 'aria-label': 'Close AI Mentor' }, '×')
            )
          ),
          h(
            'div',
            { className: 'ai-messages', ref: listRef },
            messages.map((m) =>
              h(
                'div',
                { key: m.id, className: `ai-msg ${m.role}` },
                h('div', null, renderRichText(m.text)),
                m.code &&
                  h(
                    'div',
                    { className: 'code-box', style: { marginTop: '8px', padding: '8px 10px', fontSize: '0.76rem' } },
                    h('code', null, m.code),
                    h('button', { type: 'button', className: 'btn btn-ghost btn-sm', style: { padding: '2px 8px', fontSize: '0.72rem' }, onClick: () => onCopy(m.code) }, 'Copy')
                  ),
                h('div', { className: 'ai-msg-meta' }, `${m.time}${m.poweredBy ? ' · ' + m.poweredBy : ''}`)
              )
            ),
            thinking && h('div', { className: 'ai-typing', 'aria-label': 'AI is typing' }, h('span'), h('span'), h('span'))
          ),
          h(
            'div',
            { className: 'ai-suggestions' },
            suggestions.slice(0, 4).map((s) =>
              h('button', { key: s, type: 'button', className: 'ai-chip', onClick: () => sendQuestion(s) }, s)
            )
          ),
          h(
            'form',
            {
              className: 'ai-input-bar',
              onSubmit: (e) => {
                e.preventDefault();
                sendQuestion();
              },
            },
            h('input', {
              className: 'input',
              style: { flex: 1, padding: '8px 12px', fontSize: '0.86rem' },
              type: 'text',
              value: input,
              placeholder: 'Ask any doubt (Git, Java, React, PRs)...',
              onChange: (e) => setInput(e.target.value),
            }),
            h('button', { type: 'submit', className: 'btn btn-primary btn-sm', disabled: thinking || !input.trim() }, 'Send')
          )
        ),
      h(
        'button',
        {
          type: 'button',
          className: 'ai-fab',
          onClick: () => setOpen((o) => !o),
          'aria-expanded': open,
          'aria-label': open ? 'Close AI Mentor' : 'Open AI Mentor chatbot',
        },
        h('span', { className: 'ai-fab-pulse' }),
        h('span', null, open ? 'Hide AI Mentor' : 'Ask AI Mentor')
      )
    );
  }

  /* ---------- Main App Component ---------- */
  function FirstPRApp() {
    const initialHash = window.location.hash.replace('#', '');
    const [activeView, setActiveView] = useState(VIEW_META[initialHash] ? initialHash : 'dashboard');
    const [sidebarOpen, setSidebarOpen] = useState(false);

    // User preferences persisted in localStorage
    const [prefs, setPrefs] = useState(() => readLocalPrefs());
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [page, setPage] = useState(1);

    // Server state
    const [health, setHealth] = useState(null);
    const [stats, setStats] = useState(null);
    const [profile, setProfile] = useState(null);
    const [issues, setIssues] = useState([]);
    const [issuesMeta, setIssuesMeta] = useState({ source: 'github', totalCount: 0, cached: false, error: null });
    const [pagination, setPagination] = useState(null);
    const [savedCount, setSavedCount] = useState(0);
    const [projectGuides, setProjectGuides] = useState([]);
    const [contributionSteps, setContributionSteps] = useState([]);
    const [contributions, setContributions] = useState([]);

    // Live GitHub Repository Explorer state
    const [repos, setRepos] = useState([]);
    const [reposLoading, setReposLoading] = useState(false);
    const [reposError, setReposError] = useState('');
    const [repoSearch, setRepoSearch] = useState('');
    const [reposCached, setReposCached] = useState(false);

    // Live GitHub Contribution Activity & Pull Requests state
    const [activity, setActivity] = useState(null);
    const [activityLoading, setActivityLoading] = useState(false);
    const [livePulls, setLivePulls] = useState([]);
    const [pullsLoading, setPullsLoading] = useState(false);

    // Loading & error states
    const [loadingIssues, setLoadingIssues] = useState(true);
    const [issuesError, setIssuesError] = useState('');
    const [savingIssueId, setSavingIssueId] = useState(null);
    const [globalError, setGlobalError] = useState('');
    const [toasts, setToasts] = useState([]);

    // Readiness checker state
    const [checkForm, setCheckForm] = useState({ title: '', branch: '', description: '', testsAdded: false, issueLinked: false });
    const [checkLoading, setCheckLoading] = useState(false);
    const [checkResult, setCheckResult] = useState(null);

    // Contribution form state
    const [contribForm, setContribForm] = useState({ repo: '', title: '', branch: '', status: 'Open', notes: '' });
    const [contribSubmitting, setContribSubmitting] = useState(false);

    // Profile form state
    const [profForm, setProfForm] = useState({
      name: '',
      email: '',
      githubUsername: '',
      department: 'Computer Science & Engineering',
      role: '',
      location: '',
      goalPrs: 5,
      skillsText: '',
      bio: '',
      avatarDataUrl: '',
    });
    const [profSaving, setProfSaving] = useState(false);
    const [syncingGh, setSyncingGh] = useState(false);
    const [ghUserStats, setGhUserStats] = useState(null);
    const [photoError, setPhotoError] = useState('');

    const pushToast = useCallback((message) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    }, []);

    // Persist preferences to localStorage whenever they change
    useEffect(() => {
      writeLocalPrefs(prefs);
    }, [prefs]);

    // Debounce search input
    useEffect(() => {
      const timer = setTimeout(() => {
        setDebouncedQuery(searchQuery);
        setPage(1);
      }, 320);
      return () => clearTimeout(timer);
    }, [searchQuery]);

    const navigate = useCallback((viewId) => {
      const next = VIEW_META[viewId] ? viewId : 'dashboard';
      setActiveView(next);
      setSidebarOpen(false);
      if (window.location.hash !== `#${next}`) {
        window.history.replaceState(null, '', `#${next}`);
      }
    }, []);

    const copyText = useCallback(
      (cmd) => {
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(cmd).then(() => pushToast('Copied command to clipboard'));
        } else {
          pushToast('Copy: ' + cmd);
        }
      },
      [pushToast]
    );

    const fetchCoreData = useCallback(async () => {
      try {
        setGlobalError('');
        const [hData, sData, pData, pgData, csData, cData] = await Promise.all([
          apiJson('/api/health'),
          apiJson('/api/stats'),
          apiJson('/api/profile'),
          apiJson('/api/guides/projects'),
          apiJson('/api/guides/contribution'),
          apiJson('/api/contributions'),
        ]);
        const prof = (pData && pData.profile) || {};
        setHealth(hData || null);
        setStats(sData || null);
        setSavedCount(sData?.bookmarkedIssues || 0);
        setProfile(prof);
        const ghUser = (prof.githubUsername || prof.username || '').replace(/^@+/, '');
        setProfForm({
          name: prof.name || '',
          email: prof.email || '',
          githubUsername: ghUser,
          department: prof.department || 'Computer Science & Engineering',
          role: prof.role || '',
          location: prof.location || '',
          goalPrs: prof.goalPrs || 5,
          skillsText: Array.isArray(prof.skills) ? prof.skills.join(', ') : '',
          bio: prof.bio || '',
          avatarDataUrl: prof.avatarDataUrl || '',
        });
        setProjectGuides(Array.isArray(pgData?.projects) ? pgData.projects : []);
        setContributionSteps(Array.isArray(csData?.steps) ? csData.steps : []);
        setContributions(Array.isArray(cData?.contributions) ? cData.contributions : []);

        // Fetch live GitHub contribution activity & live pull requests automatically
        if (ghUser) {
          setActivityLoading(true);
          setPullsLoading(true);
          Promise.allSettled([
            apiJson(`/api/github/activity/${encodeURIComponent(ghUser)}`),
            apiJson(`/api/github/pulls/${encodeURIComponent(ghUser)}`),
          ]).then(([actRes, prRes]) => {
            setActivity(actRes.status === 'fulfilled' ? actRes.value : null);
            setLivePulls(prRes.status === 'fulfilled' && Array.isArray(prRes.value?.pulls) ? prRes.value.pulls : []);
            setActivityLoading(false);
            setPullsLoading(false);
          });
        }
      } catch (err) {
        setGlobalError(err.message || 'Unable to load dashboard data.');
      }
    }, []);

    const fetchIssues = useCallback(async () => {
      setLoadingIssues(true);
      setIssuesError('');
      try {
        const params = new URLSearchParams({
          q: debouncedQuery,
          sort: prefs.sort,
          page: String(page),
          limit: String(prefs.limit),
        });
        let endpoint = '';
        if (prefs.issueSource === 'github') {
          params.set('languages', prefs.preferredLanguages.join(','));
          params.set('label', prefs.label);
          params.set('difficulty', prefs.difficulty);
          endpoint = `/api/github/issues?${params.toString()}`;
        } else if (prefs.issueSource === 'saved') {
          endpoint = `/api/saved-issues?${params.toString()}`;
        } else {
          params.set('label', prefs.label);
          params.set('difficulty', prefs.difficulty);
          endpoint = `/api/issues?${params.toString()}`;
        }

        const data = await apiJson(endpoint);
        setIssues(data.issues || []);
        setPagination(data.pagination || null);
        if (data.savedCount !== undefined) setSavedCount(data.savedCount);
        setIssuesMeta({
          source: data.source || prefs.issueSource,
          totalCount: data.totalCount ?? (data.pagination?.totalItems || 0),
          cached: Boolean(data.cached),
          error: data.error || null,
        });
      } catch (err) {
        setIssuesError(err.message || 'Failed to fetch issues.');
      } finally {
        setLoadingIssues(false);
      }
    }, [debouncedQuery, page, prefs]);

    const fetchRepos = useCallback(async () => {
      setReposLoading(true);
      setReposError('');
      try {
        const params = new URLSearchParams({
          languages: prefs.preferredLanguages.join(','),
          q: repoSearch.trim(),
          limit: '6',
        });
        const data = await apiJson(`/api/github/repositories?${params.toString()}`);
        setRepos(Array.isArray(data.repositories) ? data.repositories : []);
        setReposCached(Boolean(data.cached));
      } catch (err) {
        setReposError(err.message || 'Unable to load live GitHub repositories.');
      } finally {
        setReposLoading(false);
      }
    }, [prefs.preferredLanguages, repoSearch]);

    useEffect(() => {
      fetchCoreData();
    }, [fetchCoreData]);

    useEffect(() => {
      fetchIssues();
    }, [fetchIssues]);

    useEffect(() => {
      if (activeView === 'project-guide') {
        fetchRepos();
      }
    }, [activeView, fetchRepos]);

    const toggleLanguage = (lang) => {
      setPrefs((prev) => {
        const exists = prev.preferredLanguages.includes(lang);
        if (exists && prev.preferredLanguages.length === 1) {
          pushToast('Keep at least one preferred language selected.');
          return prev;
        }
        const nextLangs = exists
          ? prev.preferredLanguages.filter((l) => l !== lang)
          : [...prev.preferredLanguages, lang];
        return { ...prev, preferredLanguages: nextLangs };
      });
      setPage(1);
    };

    const savePrefsToServer = async () => {
      try {
        await apiJson('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preferredLanguages: prefs.preferredLanguages }),
        });
        pushToast(`Saved preferences (${prefs.preferredLanguages.join(', ')})`);
        fetchCoreData();
      } catch (err) {
        pushToast(`Failed to sync preferences: ${err.message}`);
      }
    };

    const handleToggleSave = async (issue) => {
      setSavingIssueId(issue.id);
      try {
        if (issue.bookmarked) {
          const data = await apiJson(`/api/saved-issues/${encodeURIComponent(issue.id)}`, { method: 'DELETE' });
          setSavedCount(data.savedCount);
          pushToast(`Removed ${issue.id} from Saved Issues`);
        } else {
          const data = await apiJson('/api/saved-issues', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ issue }),
          });
          setSavedCount(data.savedCount);
          pushToast(`Saved ${issue.id} to Saved Issues`);
        }
        await Promise.all([fetchIssues(), apiJson('/api/stats').then(setStats)]);
      } catch (err) {
        setIssuesError(err.message || 'Could not update saved issue.');
      } finally {
        setSavingIssueId(null);
      }
    };

    const handleReadinessSubmit = async (e) => {
      e.preventDefault();
      setCheckLoading(true);
      try {
        const res = await apiJson('/api/readiness-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(checkForm),
        });
        setCheckResult(res);
        pushToast(`PR Readiness Score: ${res.score}/100`);
      } catch (err) {
        pushToast(`Readiness check failed: ${err.message}`);
      } finally {
        setCheckLoading(false);
      }
    };

    const handleContributionSubmit = async (e) => {
      e.preventDefault();
      setContribSubmitting(true);
      try {
        await apiJson('/api/contributions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(contribForm),
        });
        setContribForm({ repo: '', title: '', branch: '', status: 'Open', notes: '' });
        pushToast('Contribution added!');
        const [cData, sData] = await Promise.all([apiJson('/api/contributions'), apiJson('/api/stats')]);
        setContributions(cData.contributions || []);
        setStats(sData);
      } catch (err) {
        pushToast(`Error adding contribution: ${err.message}`);
      } finally {
        setContribSubmitting(false);
      }
    };

    const advanceContribution = async (id, nextStatus) => {
      try {
        await apiJson(`/api/contributions/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });
        pushToast(`Updated to ${nextStatus}`);
        const [cData, sData] = await Promise.all([apiJson('/api/contributions'), apiJson('/api/stats')]);
        setContributions(cData.contributions || []);
        setStats(sData);
      } catch (err) {
        pushToast(`Update failed: ${err.message}`);
      }
    };

    const deleteContribution = async (id) => {
      try {
        await apiJson(`/api/contributions/${encodeURIComponent(id)}`, { method: 'DELETE' });
        pushToast('Contribution removed');
        const [cData, sData] = await Promise.all([apiJson('/api/contributions'), apiJson('/api/stats')]);
        setContributions(cData.contributions || []);
        setStats(sData);
      } catch (err) {
        pushToast(`Delete failed: ${err.message}`);
      }
    };

    const handleSyncFromGitHub = async () => {
      const cleanGh = profForm.githubUsername.trim().replace(/^@+/, '');
      if (!cleanGh) {
        setPhotoError('Enter a GitHub User ID first to sync.');
        return;
      }
      setSyncingGh(true);
      setPhotoError('');
      try {
        const data = await apiJson(`/api/github/user/${encodeURIComponent(cleanGh)}`);
        const u = data.user;
        setProfForm((f) => ({
          ...f,
          name: u.name || f.name,
          bio: u.bio || f.bio,
          location: u.location || f.location,
          email: u.email || f.email,
          githubUsername: u.login || cleanGh,
          avatarDataUrl: u.avatarUrl || f.avatarDataUrl,
        }));
        setGhUserStats({ publicRepos: u.publicRepos, followers: u.followers, htmlUrl: u.htmlUrl });
        pushToast(`Synced real profile from GitHub (@${u.login})`);
      } catch (err) {
        setPhotoError(err.message || 'Could not sync from GitHub API.');
        pushToast(`GitHub sync failed: ${err.message}`);
      } finally {
        setSyncingGh(false);
      }
    };

    const handlePhotoUpload = (e) => {
      setPhotoError('');
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
        setPhotoError('Please select a PNG, JPG, WebP, or GIF image.');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setPhotoError('Image must be 2 MB or smaller.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setProfForm((f) => ({ ...f, avatarDataUrl: String(reader.result || '') }));
        pushToast('Photo loaded — click "Save Profile" to persist it.');
      };
      reader.onerror = () => setPhotoError('Failed to read the selected image.');
      reader.readAsDataURL(file);
      e.target.value = '';
    };

    const handleProfileSubmit = async (e) => {
      e.preventDefault();
      setProfSaving(true);
      setPhotoError('');
      try {
        const cleanGh = profForm.githubUsername.trim().replace(/^@+/, '');
        await apiJson('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: profForm.name.trim(),
            email: profForm.email.trim(),
            githubUsername: cleanGh,
            username: cleanGh ? `@${cleanGh}` : '',
            githubUrl: cleanGh ? `https://github.com/${cleanGh}` : '',
            department: profForm.department.trim(),
            role: profForm.role.trim(),
            location: profForm.location.trim(),
            goalPrs: Number(profForm.goalPrs) || 5,
            avatarDataUrl: profForm.avatarDataUrl,
            preferredLanguages: prefs.preferredLanguages,
            skills: profForm.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
            bio: profForm.bio.trim(),
          }),
        });
        pushToast('Student profile saved successfully');
        await Promise.all([fetchCoreData(), fetchIssues()]);
      } catch (err) {
        setPhotoError(err.message || 'Failed to save profile.');
        pushToast(`Save failed: ${err.message}`);
      } finally {
        setProfSaving(false);
      }
    };

    const navItems = [
      { section: 'Workspace' },
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'student-activity', label: 'Student Activity' },
      { id: 'issues', label: 'Explore Issues', count: pagination?.totalItems ?? issues.length },
      { section: 'Learn & Build' },
      { id: 'project-guide', label: 'Project Guide' },
      { id: 'contribution-guide', label: 'Contribution Guide' },
      { id: 'git-trainer', label: 'Git Trainer' },
      { id: 'coding-lab', label: 'Coding Lab' },
      { section: 'Account' },
      { id: 'my-contribution', label: 'My Contribution', count: contributions.length },
      { id: 'profile', label: 'Profile' },
    ];

    const liveMetrics = activity?.metrics || stats?.metrics || null;
    const liveHeatmap = Array.isArray(activity?.heatmap) && activity.heatmap.length
      ? activity.heatmap
      : Array.from({ length: 28 }, (_, i) => ({ date: `Day ${i + 1}`, count: 0, level: 0 }));

    const renderActiveView = () => {
      if (activeView === 'dashboard') {
        return h(
          'section',
          { className: 'view-panel active' },
          h(
            'div',
            { className: 'stats-grid' },
            h(
              'div',
              { className: 'stat-card' },
              h('div', { className: 'stat-label' }, h('span', null, 'Open / Merged PRs'), h('span', { className: 'badge badge-green' }, 'Active')),
              h('div', { className: 'stat-value' }, stats ? stats.totalContributions : '—'),
              h('div', { className: 'stat-sub' }, `Goal: ${stats?.goalPrs ?? 5} pull requests`)
            ),
            h(
              'div',
              { className: 'stat-card' },
              h('div', { className: 'stat-label' }, h('span', null, 'Merged PRs'), h('span', { className: 'badge badge-purple' }, 'Shipped')),
              h('div', { className: 'stat-value' }, stats ? stats.mergedPrs : '—'),
              h('div', { className: 'stat-sub', style: { color: 'var(--accent-purple)' } }, '+150 XP per merge')
            ),
            h(
              'div',
              { className: 'stat-card' },
              h('div', { className: 'stat-label' }, h('span', null, 'Contributor XP'), h('span', { className: 'badge badge-blue' }, activity ? 'Live GitHub' : 'Java Engine')),
              h('div', { className: 'stat-value' }, liveMetrics?.xp ?? '—'),
              h('div', { className: 'stat-sub', style: { color: 'var(--accent-blue)' } }, liveMetrics?.tier || 'Loading...')
            ),
            h(
              'div',
              { className: 'stat-card' },
              h('div', { className: 'stat-label' }, h('span', null, 'Saved Issues'), h('span', { className: 'badge badge-yellow' }, 'Queue')),
              h('div', { className: 'stat-value' }, savedCount),
              h('div', { className: 'stat-sub', style: { color: 'var(--accent-yellow)' } }, `Prefs: ${prefs.preferredLanguages.length} langs`)
            )
          ),
          h(
            'div',
            { className: 'split-grid' },
            h(
              'div',
              { className: 'card' },
              h(
                'div',
                { className: 'section-card-head' },
                h('h2', null, 'Recommended Issues for You'),
                h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => navigate('issues') }, 'View all →')
              ),
              loadingIssues
                ? h(IssueSkeleton, { count: 2 })
                : h(
                    'div',
                    { className: 'issues-list' },
                    issues.slice(0, 3).map((issue) => h(IssueCard, { key: issue.id, issue, onToggleSave: handleToggleSave, savingId: savingIssueId }))
                  )
            ),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '20px' } },
              h(
                'div',
                { className: 'card' },
                h('div', { className: 'section-card-head' }, h('h2', null, 'Level Progress'), h('span', { className: 'badge badge-green' }, `${liveMetrics?.progressPercent ?? 0}%`)),
                h('p', { style: { marginBottom: '12px' } }, liveMetrics ? `${liveMetrics.xp} / ${liveMetrics.nextTierXp} XP toward next contributor tier.` : 'Calculating XP...'),
                h('div', { className: 'progress-track' }, h('div', { className: 'progress-fill', style: { width: `${liveMetrics?.progressPercent ?? 0}%` } })),
                h(
                  'div',
                  { style: { display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '0.82rem', color: 'var(--text-muted)' } },
                  h('span', null, 'Streak: ', h('strong', { style: { color: 'var(--text-primary)' } }, liveMetrics ? `${liveMetrics.streakDays} days` : '—')),
                  h('span', null, liveMetrics?.computedBy || 'Java 17')
                )
              ),
              h(
                'div',
                { className: 'card' },
                h(
                  'div',
                  { className: 'section-card-head' },
                  h('h2', null, 'Contribution Activity'),
                  h('span', { className: `badge ${activity ? 'badge-green' : ''}` }, activityLoading ? 'Syncing...' : activity ? `${activity.totalEvents} live events` : 'Last 28 days')
                ),
                h(
                  'div',
                  { className: 'contrib-grid', 'aria-label': 'Live GitHub contribution heatmap' },
                  liveHeatmap.map((cell, idx) =>
                    h('div', {
                      key: cell.date || idx,
                      className: `contrib-cell ${cell.level > 0 ? 'l' + cell.level : ''}`,
                      title: `${cell.date}: ${cell.count} GitHub event${cell.count === 1 ? '' : 's'}`,
                    })
                  )
                ),
                activity &&
                  h(
                    'div',
                    { className: 'tag-row', style: { marginTop: '12px', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)' } },
                    h('span', null, `Push: ${activity.breakdown.pushCount}`),
                    h('span', null, `PRs: ${activity.breakdown.prCount}`),
                    h('span', null, `Issues: ${activity.breakdown.issueCount}`),
                    h('span', null, `@${activity.username}`)
                  )
              ),
              h(
                'div',
                { className: 'card' },
                h(
                  'div',
                  { className: 'section-card-head' },
                  h('h2', null, 'Live Pull Requests'),
                  h(
                    'div',
                    { className: 'tag-row' },
                    h('span', { className: `badge ${livePulls.length ? 'badge-green' : ''}` }, pullsLoading ? 'Syncing...' : livePulls.length ? `${livePulls.length} live` : 'GitHub'),
                    h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: fetchCoreData }, 'Refresh')
                  )
                ),
                h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
                  pullsLoading
                    ? h('p', { style: { fontSize: '0.84rem', color: 'var(--text-muted)' } }, 'Fetching live pull requests from GitHub...')
                    : (livePulls.length ? livePulls.slice(0, 4) : contributions.slice(0, 4)).map((pr) =>
                        h(
                          'div',
                          { key: pr.id, style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'var(--bg-canvas-inset)', border: '1px solid var(--border-muted)', borderRadius: 'var(--radius-sm)' } },
                          h(
                            'div',
                            { style: { minWidth: 0 } },
                            pr.url
                              ? h('a', { href: pr.url, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 600, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, `${pr.title} ↗`)
                              : h('div', { style: { color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, pr.title),
                            h('div', { style: { color: 'var(--text-muted)', fontSize: '0.76rem', fontFamily: 'var(--font-mono)' } }, `${pr.repo}${pr.number ? ' · ' + pr.number : ''}${pr.updatedAt ? ' · ' + pr.updatedAt : ''}`)
                          ),
                          statusBadge(pr.status)
                        )
                      )
                ),
                h(
                  'div',
                  { style: { marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
                  h('span', { style: { fontSize: '0.75rem', color: 'var(--text-muted)' } }, livePulls.length ? 'Synced from GitHub REST API' : 'Showing tracked contributions'),
                  h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => navigate('my-contribution') }, 'Manage all →')
                )
              )
            )
          )
        );
      }

      if (activeView === 'student-activity') {
        return window.FirstPRStudentActivity
          ? h(window.FirstPRStudentActivity, { savedCount, contributions, onNavigate: navigate })
          : h('div', { className: 'card' }, h('p', null, 'Student Activity module failed to load. Refresh the page.'));
      }

      if (activeView === 'issues') {
        return h(
          'section',
          { className: 'view-panel active' },
          h(
            'div',
            { className: 'card', style: { marginBottom: '16px' } },
            h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' } },
              h(
                'div',
                null,
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' } },
                  h('span', { style: { fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' } }, 'Preferred Programming Languages'),
                  h('span', { className: 'storage-badge' }, '● Saved in localStorage')
                ),
                h(LanguageChips, { selected: prefs.preferredLanguages, onToggle: toggleLanguage })
              ),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
                h(
                  'div',
                  { className: 'source-toggle', role: 'tablist', 'aria-label': 'Issue source' },
                  ['github', 'local', 'saved'].map((src) =>
                    h(
                      'button',
                      {
                        key: src,
                        type: 'button',
                        className: `source-btn ${prefs.issueSource === src ? 'active' : ''}`,
                        onClick: () => {
                          setPrefs((prev) => ({ ...prev, issueSource: src }));
                          setPage(1);
                        },
                      },
                      src === 'github' ? 'Live GitHub API' : src === 'local' ? 'Curated Starter' : h('span', null, 'Saved ', h('span', { className: 'saved-count-pill' }, savedCount))
                    )
                  )
                ),
                h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: savePrefsToServer }, 'Sync to Profile')
              )
            ),
            h(
              'div',
              { className: 'filter-bar', style: { marginBottom: 0 } },
              h('input', {
                className: 'input input-search',
                type: 'search',
                value: searchQuery,
                placeholder: 'Search title, description, repo, or label...',
                onChange: (e) => setSearchQuery(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setDebouncedQuery(searchQuery);
                    setPage(1);
                  }
                },
              }),
              h(
                'select',
                { className: 'select', value: prefs.label, onChange: (e) => { setPrefs((p) => ({ ...p, label: e.target.value })); setPage(1); } },
                h('option', { value: 'both' }, 'good first issue + help wanted'),
                h('option', { value: 'good first issue' }, 'good first issue'),
                h('option', { value: 'help wanted' }, 'help wanted')
              ),
              h(
                'select',
                { className: 'select', value: prefs.difficulty, onChange: (e) => { setPrefs((p) => ({ ...p, difficulty: e.target.value })); setPage(1); } },
                h('option', { value: 'all' }, 'All Levels'),
                h('option', { value: 'Beginner' }, 'Beginner'),
                h('option', { value: 'Intermediate' }, 'Intermediate'),
                h('option', { value: 'Advanced' }, 'Advanced')
              ),
              h(
                'select',
                { className: 'select', value: prefs.sort, onChange: (e) => { setPrefs((p) => ({ ...p, sort: e.target.value })); setPage(1); } },
                h('option', { value: 'match' }, 'Sort: Best Match'),
                h('option', { value: 'updated' }, 'Sort: Recently Updated'),
                h('option', { value: 'comments' }, 'Sort: Most Discussed'),
                h('option', { value: 'title' }, 'Sort: Title (A–Z)')
              ),
              h(
                'select',
                { className: 'select', value: prefs.limit, onChange: (e) => { setPrefs((p) => ({ ...p, limit: Number(e.target.value) })); setPage(1); } },
                h('option', { value: 4 }, '4 / page'),
                h('option', { value: 6 }, '6 / page'),
                h('option', { value: 10 }, '10 / page')
              ),
              h('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: fetchIssues }, loadingIssues ? 'Loading...' : 'Refresh')
            )
          ),
          h(ErrorBanner, { message: issuesError, onRetry: fetchIssues, onDismiss: () => setIssuesError('') }),
          !loadingIssues &&
            h(
              'div',
              { className: `status-banner ${issuesMeta.source === 'github' ? 'success' : issuesMeta.source === 'local-fallback' ? 'warning' : ''}` },
              h(
                'span',
                null,
                issuesMeta.source === 'github'
                  ? `Live GitHub REST API · ${pagination?.totalItems || issues.length} loaded (${issuesMeta.totalCount} total on GitHub) for ${prefs.preferredLanguages.join(', ')}`
                  : issuesMeta.source === 'local-fallback'
                    ? `Fallback Mode: GitHub REST API unavailable (${issuesMeta.error || 'timeout/rate limit'}). Showing local curated issues.`
                    : issuesMeta.source === 'saved'
                      ? `Saved Issues · ${savedCount} bookmarked issues persisted via Express API.`
                      : `Curated Starter Issues · Beginner-friendly repositories with full search, sort & pagination.`
              ),
              h('span', { className: `badge ${issuesMeta.source === 'github' ? 'badge-green' : issuesMeta.source === 'local-fallback' ? 'badge-yellow' : 'badge-blue'}` }, issuesMeta.source === 'github' ? (issuesMeta.cached ? 'Cached' : 'Fresh') : issuesMeta.source === 'local-fallback' ? 'Offline Fallback' : issuesMeta.source === 'saved' ? `${savedCount} saved` : 'Local Store')
            ),
          loadingIssues
            ? h(IssueSkeleton, { count: Math.min(4, prefs.limit) })
            : issues.length
              ? h('div', { className: 'issues-list' }, issues.map((issue) => h(IssueCard, { key: issue.id, issue, onToggleSave: handleToggleSave, savingId: savingIssueId })))
              : h('div', { className: 'card' }, h('p', null, prefs.issueSource === 'saved' ? 'No saved issues yet. Click "☆ Save" on any issue to bookmark it here.' : 'No issues matched your filters. Try adjusting your search or languages.')),
          !loadingIssues && h(PaginationBar, { pagination, onPageChange: setPage })
        );
      }

      if (activeView === 'project-guide') {
        return h(
          'section',
          { className: 'view-panel active' },
          h(
            'div',
            { className: 'card', style: { marginBottom: '18px' } },
            h(
              'div',
              { className: 'section-card-head', style: { marginBottom: '10px' } },
              h('div', null, h('h2', { style: { color: 'var(--text-primary)', fontSize: '1.15rem' } }, 'Live GitHub Repository Explorer'), h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, 'Real English GitHub repositories with stars, forks, difficulty levels, required skills & AI recommendations.')),
              h('span', { className: 'badge badge-purple' }, reposCached ? 'AI Ranked · Cached' : 'AI Ranked · Live')
            ),
            h('div', { style: { marginBottom: '12px' } }, h(LanguageChips, { selected: prefs.preferredLanguages, onToggle: toggleLanguage })),
            h(
              'form',
              {
                className: 'filter-bar',
                style: { marginBottom: 0 },
                onSubmit: (e) => {
                  e.preventDefault();
                  fetchRepos();
                },
              },
              h('input', {
                className: 'input input-search',
                type: 'search',
                value: repoSearch,
                placeholder: 'Search live repositories (e.g. spring, portfolio, ui)...',
                onChange: (e) => setRepoSearch(e.target.value),
              }),
              h('button', { type: 'submit', className: 'btn btn-primary btn-sm', disabled: reposLoading }, reposLoading ? 'Searching...' : 'Explore GitHub')
            )
          ),
          h(ErrorBanner, { message: reposError, onRetry: fetchRepos, onDismiss: () => setReposError('') }),
          reposLoading
            ? h(IssueSkeleton, { count: 4 })
            : repos.length
              ? h(
                  'div',
                  { className: 'grid-2', style: { marginBottom: '26px' } },
                  repos.map((repo) =>
                    h(
                      'article',
                      { key: repo.id, className: 'card', style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
                      h(
                        'div',
                        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' } },
                        h(
                          'div',
                          { style: { minWidth: 0 } },
                          h('a', { href: repo.url, target: '_blank', rel: 'noopener noreferrer', style: { fontFamily: 'var(--font-mono)', fontSize: '0.98rem', fontWeight: 700, color: 'var(--accent-blue)' } }, `${repo.fullName} ↗`),
                          h('div', { style: { fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' } }, `Updated ${repo.updatedAt} · ${repo.license}`)
                        ),
                        h('span', { className: 'badge badge-green' }, `${repo.matchScore}% AI match`)
                      ),
                      h('p', { style: { fontSize: '0.88rem', color: 'var(--text-secondary)' } }, repo.description),
                      h(
                        'div',
                        { className: 'tag-row' },
                        h('span', { className: 'badge badge-blue' }, repo.language),
                        h('span', { className: `badge ${repo.difficulty === 'Beginner' ? 'badge-green' : 'badge-yellow'}` }, `${repo.difficulty} Level`),
                        h('span', { className: 'badge' }, `★ ${repo.stars.toLocaleString()}`),
                        h('span', { className: 'badge' }, `⑂ ${repo.forks.toLocaleString()}`),
                        h('span', { className: 'badge' }, `${repo.openIssues} issues`)
                      ),
                      h(
                        'div',
                        { style: { fontSize: '0.82rem', color: 'var(--accent-purple)', background: 'var(--accent-purple-bg)', border: '1px solid rgba(163, 113, 247, 0.28)', borderRadius: 'var(--radius-sm)', padding: '8px 10px' } },
                        repo.aiReason
                      ),
                      h(
                        'div',
                        null,
                        h('div', { style: { fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' } }, 'Required Skills'),
                        h('div', { className: 'tag-row' }, repo.requiredSkills.map((sk) => h('span', { key: sk, className: 'badge' }, sk)))
                      ),
                      h(
                        'div',
                        { className: 'code-box', style: { padding: '8px 10px', fontSize: '0.76rem' } },
                        h('code', null, `git clone ${repo.cloneUrl}`),
                        h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => copyText(`git clone ${repo.cloneUrl}`) }, 'Copy')
                      ),
                      h(
                        'div',
                        { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: 'auto' } },
                        h('a', { href: `${repo.url}/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22`, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn-primary btn-sm' }, 'Good First Issues ↗')
                      )
                    )
                  )
                )
              : !reposError && h('div', { className: 'card', style: { marginBottom: '24px' } }, h('p', null, 'No live repositories loaded yet. Click "Explore GitHub" to fetch recommendations.')),
          h('div', { className: 'card', style: { marginBottom: '16px' } }, h('h3', { style: { color: 'var(--text-primary)', marginBottom: '4px' } }, 'Starter Setup Guides'), h('p', { style: { fontSize: '0.86rem' } }, 'Quickstart command checklists for practicing locally.')),
          h(
            'div',
            { className: 'grid-2' },
            projectGuides.map((proj) =>
              h(
                'article',
                { key: proj.id, className: 'card' },
                h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '10px' } }, h('h3', { style: { fontFamily: 'var(--font-mono)', fontSize: '0.96rem' } }, proj.name), h('span', { className: 'badge badge-purple' }, proj.difficulty)),
                h('p', { style: { marginBottom: '14px' } }, proj.description),
                h('div', { className: 'tag-row', style: { marginBottom: '14px' } }, ...proj.stack.map((t) => h('span', { key: t, className: 'badge badge-blue' }, t)), h('span', { className: 'badge' }, `Setup: ${proj.setupTime}`)),
                h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' } },
                  proj.commands.map((cmd) => h('div', { key: cmd, className: 'code-box' }, h('code', null, cmd), h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => copyText(cmd) }, 'Copy')))
                ),
                h('div', { style: { fontSize: '0.82rem', color: 'var(--text-muted)' } }, 'Key folders: ', proj.keyFolders.join(', '))
              )
            )
          )
        );
      }

      if (activeView === 'contribution-guide') {
        return h(
          'section',
          { className: 'view-panel active' },
          h(
            'div',
            { className: 'split-grid' },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
              h('div', { className: 'card' }, h('h2', { style: { color: 'var(--text-primary)', marginBottom: '6px' } }, 'Step-by-Step Open Source Workflow'), h('p', null, 'Follow these four steps to ship your first pull request.')),
              contributionSteps.map((s) =>
                h(
                  'article',
                  { key: s.step, className: 'card' },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' } }, h('span', { className: 'step-num', style: { marginBottom: 0 } }, s.step), h('h3', { style: { marginBottom: 0 } }, s.title)),
                  h('p', { style: { marginBottom: '12px' } }, s.summary),
                  h('div', { className: 'code-box', style: { marginBottom: '10px' } }, h('code', null, s.command), h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => copyText(s.command) }, 'Copy')),
                  h('div', { style: { fontSize: '0.82rem', color: 'var(--accent-green)' } }, `Tip: ${s.tip}`)
                )
              )
            ),
            h(
              'div',
              { className: 'card', style: { height: 'fit-content' } },
              h('div', { className: 'section-card-head' }, h('h2', null, 'PR Readiness Checker'), h('span', { className: 'badge badge-purple' }, 'Java Engine')),
              h('p', { style: { marginBottom: '16px' } }, 'Validate your PR title, branch name, and description before pushing.'),
              h(
                'form',
                { onSubmit: handleReadinessSubmit, style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
                h('div', { className: 'form-field' }, h('label', null, 'PR Title'), h('input', { className: 'input', type: 'text', required: true, value: checkForm.title, placeholder: 'fix(a11y): improve button contrast', onChange: (e) => setCheckForm((f) => ({ ...f, title: e.target.value })) })),
                h('div', { className: 'form-field' }, h('label', null, 'Branch Name'), h('input', { className: 'input', type: 'text', required: true, value: checkForm.branch, placeholder: 'fix/button-contrast', onChange: (e) => setCheckForm((f) => ({ ...f, branch: e.target.value })) })),
                h('div', { className: 'form-field' }, h('label', null, 'Description'), h('textarea', { className: 'textarea', value: checkForm.description, placeholder: 'Explain what changed and include Closes #102', onChange: (e) => setCheckForm((f) => ({ ...f, description: e.target.value })) })),
                h(
                  'div',
                  { className: 'check-row' },
                  h('label', null, h('input', { type: 'checkbox', checked: checkForm.testsAdded, onChange: (e) => setCheckForm((f) => ({ ...f, testsAdded: e.target.checked })) }), 'Tests included'),
                  h('label', null, h('input', { type: 'checkbox', checked: checkForm.issueLinked, onChange: (e) => setCheckForm((f) => ({ ...f, issueLinked: e.target.checked })) }), 'Issue linked')
                ),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: checkLoading }, checkLoading ? 'Analyzing...' : 'Analyze PR Readiness')
              ),
              checkResult &&
                h(
                  'div',
                  { style: { marginTop: '18px', paddingTop: '16px', borderTop: '1px solid var(--border-default)' } },
                  h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' } }, h('strong', { style: { color: 'var(--text-primary)' } }, `Score: ${checkResult.score} / 100 (${checkResult.grade})`), h('span', { className: `badge ${checkResult.readyToOpen ? 'badge-green' : 'badge-yellow'}` }, checkResult.readyToOpen ? 'Ready to Open' : 'Needs Polish')),
                  h('div', { style: { fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' } }, `Analyzed by ${checkResult.analyzedBy}`),
                  (checkResult.passed || []).map((item) => h('div', { key: item, style: { color: 'var(--accent-green)', fontSize: '0.86rem' } }, `✓ ${item}`)),
                  (checkResult.suggestions || []).map((item) => h('div', { key: item, style: { color: 'var(--accent-yellow)', fontSize: '0.86rem' } }, `• ${item}`)),
                  h('div', { className: 'code-box', style: { marginTop: '10px' } }, h('code', null, `Suggested branch: ${checkResult.suggestedBranch}`))
                )
            )
          )
        );
      }

      if (activeView === 'git-trainer') {
        return window.FirstPRGitTrainer
          ? h(window.FirstPRGitTrainer, { onCopy: copyText })
          : h('div', { className: 'card' }, h('p', null, 'Git Trainer module failed to load. Refresh the page.'));
      }

      if (activeView === 'coding-lab') {
        return window.FirstPRCodingCenter
          ? h(window.FirstPRCodingCenter, { onCopy: copyText, onToast: pushToast })
          : h('div', { className: 'card' }, h('p', null, 'Coding Practice Center failed to load. Refresh the page.'));
      }

      if (activeView === 'my-contribution') {
        return h(
          'section',
          { className: 'view-panel active' },
          h(
            'div',
            { className: 'card', style: { marginBottom: '20px' } },
            h('div', { className: 'section-card-head' }, h('h2', null, 'Log a New Contribution'), h('span', { className: 'badge badge-green' }, 'Persisted via Express API')),
            h(
              'form',
              { onSubmit: handleContributionSubmit, className: 'form-grid' },
              h('div', { className: 'form-field' }, h('label', null, 'Repository'), h('input', { className: 'input', type: 'text', required: true, value: contribForm.repo, placeholder: 'owner/repository', onChange: (e) => setContribForm((f) => ({ ...f, repo: e.target.value })) })),
              h('div', { className: 'form-field' }, h('label', null, 'PR Title'), h('input', { className: 'input', type: 'text', required: true, value: contribForm.title, placeholder: 'feat: add health endpoint', onChange: (e) => setContribForm((f) => ({ ...f, title: e.target.value })) })),
              h('div', { className: 'form-field' }, h('label', null, 'Branch'), h('input', { className: 'input', type: 'text', value: contribForm.branch, placeholder: 'feat/health-endpoint', onChange: (e) => setContribForm((f) => ({ ...f, branch: e.target.value })) })),
              h('div', { className: 'form-field' }, h('label', null, 'Status'), h('select', { className: 'select', value: contribForm.status, onChange: (e) => setContribForm((f) => ({ ...f, status: e.target.value })) }, h('option', { value: 'Draft' }, 'Draft'), h('option', { value: 'Open' }, 'Open'), h('option', { value: 'Merged' }, 'Merged'))),
              h('div', { className: 'form-field full' }, h('label', null, 'Notes'), h('input', { className: 'input', type: 'text', value: contribForm.notes, placeholder: 'Short summary or reviewer feedback...', onChange: (e) => setContribForm((f) => ({ ...f, notes: e.target.value })) })),
              h('div', { className: 'form-field full', style: { flexDirection: 'row', justifyContent: 'flex-end' } }, h('button', { type: 'submit', className: 'btn btn-primary', disabled: contribSubmitting }, contribSubmitting ? 'Saving...' : 'Add Contribution'))
            )
          ),
          h(
            'div',
            { className: 'card' },
            h('div', { className: 'section-card-head' }, h('h2', null, 'My Contributions'), h('span', { className: 'badge' }, `${contributions.length} items`)),
            h(
              'div',
              { className: 'table-wrap' },
              h(
                'table',
                { className: 'data-table' },
                h('thead', null, h('tr', null, h('th', null, 'PR'), h('th', null, 'Repository'), h('th', null, 'Branch'), h('th', null, 'Status'), h('th', null, 'Date'), h('th', null, 'Actions'))),
                h(
                  'tbody',
                  null,
                  contributions.map((c) =>
                    h(
                      'tr',
                      { key: c.id },
                      h('td', null, h('div', { style: { color: 'var(--text-primary)', fontWeight: 600 } }, c.title), h('div', { style: { fontSize: '0.78rem', color: 'var(--text-muted)' } }, `${c.prNumber || c.id}${c.notes ? ' · ' + c.notes : ''}`)),
                      h('td', { style: { fontFamily: 'var(--font-mono)', fontSize: '0.82rem' } }, c.repo),
                      h('td', { style: { fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--accent-blue)' } }, c.branch),
                      h('td', null, statusBadge(c.status)),
                      h('td', { style: { whiteSpace: 'nowrap' } }, c.date),
                      h(
                        'td',
                        { style: { whiteSpace: 'nowrap' } },
                        h(
                          'div',
                          { className: 'tag-row' },
                          c.status !== 'Merged' && h('button', { type: 'button', className: 'btn btn-sm btn-secondary', onClick: () => advanceContribution(c.id, c.status === 'Draft' ? 'Open' : 'Merged') }, c.status === 'Draft' ? 'Mark Open' : 'Mark Merged'),
                          h('button', { type: 'button', className: 'btn btn-sm btn-danger', onClick: () => deleteContribution(c.id) }, 'Delete')
                        )
                      )
                    )
                  )
                )
              )
            )
          )
        );
      }

      // Profile View (Student Details + Profile Photo Upload)
      const activeAvatar = profForm.avatarDataUrl || profile?.avatarDataUrl || '';
      const displayGh = (profForm.githubUsername || profile?.githubUsername || profile?.username || '').replace(/^@+/, '');
      const ghProfileUrl = displayGh ? `https://github.com/${displayGh}` : '';

      return h(
        'section',
        { className: 'view-panel active' },
        h(
          'div',
          { className: 'split-grid' },
          h(
            'div',
            { className: 'card profile-form-card' },
            h('div', { className: 'section-card-head' }, h('h2', null, 'Student Profile Details'), h('span', { className: 'badge badge-blue' }, 'Open Source Contribution')),
            h(
              'form',
              { onSubmit: handleProfileSubmit, className: 'form-grid' },
              h(
                'div',
                { className: 'form-field full' },
                h('label', null, 'Profile Photo'),
                h(
                  'div',
                  { className: 'photo-upload-box' },
                  h(
                    'div',
                    { className: 'avatar avatar-lg' },
                    activeAvatar ? h('img', { src: activeAvatar, alt: profForm.name || 'Student profile photo' }) : getInitials(profForm.name || profile?.name)
                  ),
                  h(
                    'div',
                    null,
                    h(
                      'div',
                      { className: 'photo-upload-actions' },
                      h(
                        'label',
                        { className: 'btn btn-secondary btn-sm', style: { cursor: 'pointer', marginBottom: 0 } },
                        'Upload Photo',
                        h('input', {
                          type: 'file',
                          accept: 'image/png,image/jpeg,image/webp,image/gif',
                          onChange: handlePhotoUpload,
                          style: { display: 'none' },
                        })
                      ),
                      activeAvatar &&
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-danger btn-sm',
                            onClick: () => setProfForm((f) => ({ ...f, avatarDataUrl: '' })),
                          },
                          'Remove'
                        )
                    ),
                    h('div', { className: 'photo-upload-hint' }, 'PNG, JPG, WebP, or GIF · Max 2 MB'),
                    photoError && h('div', { style: { color: 'var(--accent-red)', fontSize: '0.8rem', marginTop: '4px' } }, photoError)
                  )
                )
              ),
              h('div', { className: 'form-field' }, h('label', null, 'Student Name'), h('input', { className: 'input', type: 'text', required: true, placeholder: 'Enter full student name', value: profForm.name, onChange: (e) => setProfForm((f) => ({ ...f, name: e.target.value })) })),
              h('div', { className: 'form-field' }, h('label', null, 'Email ID'), h('input', { className: 'input', type: 'email', required: true, placeholder: 'student@college.edu', value: profForm.email, onChange: (e) => setProfForm((f) => ({ ...f, email: e.target.value })) })),
              h(
                'div',
                { className: 'form-field' },
                h('label', null, 'GitHub User ID'),
                h(
                  'div',
                  { className: 'flex gap-2 items-center' },
                  h('input', { className: 'input flex-1', type: 'text', required: true, placeholder: 'e.g. octocat', value: profForm.githubUsername, onChange: (e) => setProfForm((f) => ({ ...f, githubUsername: e.target.value.replace(/^@+/, '') })) }),
                  h('button', { type: 'button', className: 'btn btn-blue btn-sm', disabled: syncingGh, onClick: handleSyncFromGitHub }, syncingGh ? 'Syncing...' : 'Sync GitHub')
                )
              ),
              h(
                'div',
                { className: 'form-field' },
                h('label', null, 'Department'),
                h(
                  'select',
                  { className: 'select', value: profForm.department, onChange: (e) => setProfForm((f) => ({ ...f, department: e.target.value })) },
                  [
                    'Computer Science & Engineering',
                    'Information Technology',
                    'Software Engineering',
                    'Artificial Intelligence & ML',
                    'Data Science',
                    'Electronics & Communication',
                    'Mechanical Engineering',
                    'Other',
                  ].map((dept) => h('option', { key: dept, value: dept }, dept))
                )
              ),
              h('div', { className: 'form-field' }, h('label', null, 'Location'), h('input', { className: 'input', type: 'text', placeholder: 'City, Country', value: profForm.location, onChange: (e) => setProfForm((f) => ({ ...f, location: e.target.value })) })),
              h('div', { className: 'form-field' }, h('label', null, 'PR Goal'), h('input', { className: 'input', type: 'number', min: 1, max: 100, value: profForm.goalPrs, onChange: (e) => setProfForm((f) => ({ ...f, goalPrs: e.target.value })) })),
              h('div', { className: 'form-field full' }, h('label', null, 'Preferred Programming Languages'), h(LanguageChips, { selected: prefs.preferredLanguages, onToggle: toggleLanguage })),
              h('div', { className: 'form-field full' }, h('label', null, 'Additional Skills (comma-separated)'), h('input', { className: 'input', type: 'text', value: profForm.skillsText, onChange: (e) => setProfForm((f) => ({ ...f, skillsText: e.target.value })) })),
              h('div', { className: 'form-field full' }, h('label', null, 'Bio'), h('textarea', { className: 'textarea', value: profForm.bio, onChange: (e) => setProfForm((f) => ({ ...f, bio: e.target.value })) })),
              h('div', { className: 'form-field full', style: { flexDirection: 'row', justifyContent: 'flex-end' } }, h('button', { type: 'submit', className: 'btn btn-primary', disabled: profSaving }, profSaving ? 'Saving...' : 'Save Student Profile'))
            )
          ),
          h(
            'div',
            { className: 'card profile-hero-card', style: { height: 'fit-content' } },
            h(
              'div',
              { className: 'profile-cover' },
              h('span', { className: 'profile-cover-badge' }, stats?.metrics?.tier || 'Contributor')
            ),
            h(
              'div',
              { className: 'profile-body' },
              h(
                'div',
                { className: 'profile-avatar-wrap' },
                h(
                  'div',
                  { className: 'profile-avatar-ring' },
                  h(
                    'div',
                    { className: 'avatar avatar-lg' },
                    activeAvatar ? h('img', { src: activeAvatar, alt: profForm.name || 'Student avatar' }) : getInitials(profForm.name || profile?.name)
                  )
                )
              ),
              h(
                'div',
                { style: { textAlign: 'center', marginBottom: '12px' } },
                h('h2', { style: { color: 'var(--text-primary)', fontSize: '1.25rem', fontWeight: 700 } }, profForm.name || profile?.name || 'Student'),
                ghProfileUrl
                  ? h('a', { href: ghProfileUrl, target: '_blank', rel: 'noopener noreferrer', style: { fontSize: '0.88rem', fontFamily: 'var(--font-mono)' } }, `@${displayGh} ↗`)
                  : h('div', { style: { color: 'var(--text-muted)', fontSize: '0.88rem' } }, '@github-id')
              ),
              h('p', { style: { textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '14px' } }, profForm.bio || profile?.bio || ''),
              h(
                'div',
                { className: 'profile-mini-stats' },
                h('div', { className: 'profile-mini-stat' }, h('strong', null, stats?.metrics?.xp ?? 0), h('span', null, 'XP Points')),
                h('div', { className: 'profile-mini-stat' }, h('strong', null, stats?.mergedPrs ?? 0), h('span', null, 'Merged PRs')),
                h('div', { className: 'profile-mini-stat' }, h('strong', null, prefs.preferredLanguages.length), h('span', null, 'Languages'))
              ),
              h(
                'div',
                { className: 'profile-info-list' },
                h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'Email'), h('span', { className: 'val' }, profForm.email || profile?.email || '—')),
                h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'GitHub ID'), h('span', { className: 'val', style: { fontFamily: 'var(--font-mono)' } }, displayGh || '—')),
                h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'Department'), h('span', { className: 'val' }, profForm.department || profile?.department || '—')),
                h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'Location'), h('span', { className: 'val' }, profForm.location || profile?.location || '—')),
                ghUserStats && h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'GitHub'), h('span', { className: 'val' }, `${ghUserStats.publicRepos} repos · ${ghUserStats.followers} followers`)),
                h('div', { className: 'profile-info-row' }, h('span', { className: 'label' }, 'Env Token'), h('span', { className: 'val', style: { color: health?.githubTokenConfigured ? 'var(--accent-green)' : 'var(--text-muted)' } }, health?.githubTokenConfigured ? 'Configured' : 'Optional'))
              ),
              h('div', { className: 'tag-row', style: { justifyContent: 'center' } }, prefs.preferredLanguages.map((lang) => h('span', { key: lang, className: 'badge badge-blue' }, lang)))
            )
          )
        )
      );
    };

    return h(
      'div',
      { className: 'app-shell' },
      h('div', { className: `sidebar-overlay ${sidebarOpen ? 'open' : ''}`, onClick: () => setSidebarOpen(false) }),
      h(
        'aside',
        { className: `sidebar ${sidebarOpen ? 'open' : ''}`, 'aria-label': 'Sidebar Navigation' },
        h(
          'div',
          { className: 'sidebar-header' },
          h('a', { href: './index.html', className: 'brand' }, h('span', { className: 'brand-mark' }, 'PR'), h('span', null, 'FirstPR')),
          h('button', { className: 'sidebar-close', 'aria-label': 'Close sidebar', onClick: () => setSidebarOpen(false) }, '×')
        ),
        h(
          'nav',
          { className: 'sidebar-nav' },
          navItems.map((item, idx) =>
            item.section
              ? h('div', { key: `sec-${idx}`, className: 'nav-section-label' }, item.section)
              : h(
                  'button',
                  { key: item.id, type: 'button', className: `nav-item ${activeView === item.id ? 'active' : ''}`, onClick: () => navigate(item.id) },
                  h(NavIcon, { name: item.id }),
                  h('span', null, item.label),
                  item.count !== undefined && h('span', { className: 'nav-count' }, item.count)
                )
          )
        ),
        h(
          'div',
          { className: 'sidebar-footer' },
            h(
              'div',
              { className: 'mini-profile' },
              h(
                'div',
                { className: 'avatar' },
                (profForm.avatarDataUrl || profile?.avatarDataUrl)
                  ? h('img', { src: profForm.avatarDataUrl || profile?.avatarDataUrl, alt: profile?.name || 'Student' })
                  : getInitials(profile?.name)
              ),
              h('div', { className: 'mini-profile-info' }, h('strong', null, profile?.name || 'Student'), h('span', null, profile?.department || stats?.metrics?.tier || 'Explorer'))
            ),
          h('a', { href: './index.html', className: 'btn btn-secondary btn-sm', style: { width: '100%' } }, '← Back to Landing')
        )
      ),
      h(
        'div',
        { className: 'main-area' },
        h(
          'header',
          { className: 'topbar' },
          h(
            'div',
            { className: 'topbar-left' },
            h('button', { className: 'menu-toggle', 'aria-label': 'Open menu', onClick: () => setSidebarOpen(true) }, '☰'),
            h('div', { className: 'page-title-wrap' }, h('h1', null, VIEW_META[activeView].title), h('span', null, VIEW_META[activeView].subtitle))
          ),
          h(
            'div',
            { className: 'topbar-right' },
            h('span', { className: `badge ${health?.java?.status === 'ok' ? 'badge-green' : 'badge-yellow'} hide-xs` }, health?.java?.status === 'ok' ? `Open Source · Java ${health.java.javaVersion}` : 'Open Source Contribution'),
            h('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: () => navigate('my-contribution') }, '+ Log PR')
          )
        ),
        h(
          'main',
          { className: 'content-body' },
          h(ErrorBanner, { message: globalError, onRetry: fetchCoreData, onDismiss: () => setGlobalError('') }),
          renderActiveView()
        )
      ),
      h(AIMentorWidget, {
        studentName: profile?.name || 'Student',
        preferredLanguages: prefs.preferredLanguages,
        activeView,
        onCopy: copyText,
      }),
      h(
        'div',
        { className: 'toast-container' },
        toasts.map((t) => h('div', { key: t.id, className: 'toast' }, t.message))
      )
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(h(ErrorBoundary, null, h(FirstPRApp)));
})();
