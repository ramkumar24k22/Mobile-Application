/* =====================================================================
   FirstPR — Student Activity Dashboard
   Shows:
   - Saved Issues & Bookmarked count
   - Completed Learning Topics (interactive checklist, localStorage)
   - Git Practice Progress (synced with Git Command Trainer)
   - Project Submissions (synced with My Contribution / Express API)
   ===================================================================== */

(function () {
  const { useState, useEffect, createElement: h } = window.React;

  const TOPICS_STORAGE_KEY = 'firstpr_learning_topics_v1';
  const TRAINER_STORAGE_KEY = 'firstpr_git_trainer_v1';
  const TOTAL_GIT_CHALLENGES = 6;

  const LEARNING_TOPICS = [
    { id: 't1', title: 'Git Basics & Configuration', desc: 'Configure user.name, user.email, and initialize repositories.' },
    { id: 't2', title: 'Forking & Cloning Projects', desc: 'Create your fork on GitHub and clone it locally.' },
    { id: 't3', title: 'Branching & Clean Naming', desc: 'Use feat/, fix/, docs/, and test/ branch conventions.' },
    { id: 't4', title: 'Conventional Commits', desc: 'Write clear commit messages maintainers love.' },
    { id: 't5', title: 'Opening Your First Pull Request', desc: 'Link issues with Closes #id and verify changes.' },
    { id: 't6', title: 'Code Reviews & Feedback', desc: 'Respond politely and push follow-up review fixes.' },
    { id: 't7', title: 'Resolving Merge Conflicts', desc: 'Sync upstream/main and clean conflict markers safely.' },
    { id: 't8', title: 'Open Source Etiquette', desc: 'Follow CONTRIBUTING.md and Code of Conduct guidelines.' },
  ];

  function StudentActivityView({ savedCount, contributions, onNavigate }) {
    const [completedTopics, setCompletedTopics] = useState(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(TOPICS_STORAGE_KEY) || '["t1","t2"]');
        return Array.isArray(saved) ? saved : [];
      } catch {
        return ['t1', 't2'];
      }
    });

    const [savedIssues, setSavedIssues] = useState([]);
    const [loadingSaved, setLoadingSaved] = useState(true);
    const [gitDoneCount, setGitDoneCount] = useState(0);

    useEffect(() => {
      try {
        window.localStorage.setItem(TOPICS_STORAGE_KEY, JSON.stringify(completedTopics));
      } catch {}
    }, [completedTopics]);

    useEffect(() => {
      try {
        const gitSaved = JSON.parse(window.localStorage.getItem(TRAINER_STORAGE_KEY) || '[]');
        setGitDoneCount(Array.isArray(gitSaved) ? gitSaved.length : 0);
      } catch {
        setGitDoneCount(0);
      }

      fetch('/api/saved-issues?limit=6')
        .then((r) => (r.ok ? r.json() : { issues: [] }))
        .then((d) => setSavedIssues(Array.isArray(d.issues) ? d.issues : []))
        .catch(() => setSavedIssues([]))
        .finally(() => setLoadingSaved(false));
    }, [savedCount]);

    const toggleTopic = (id) => {
      setCompletedTopics((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    };

    const topicPct = Math.round((completedTopics.length / LEARNING_TOPICS.length) * 100);
    const gitPct = Math.min(100, Math.round((gitDoneCount / TOTAL_GIT_CHALLENGES) * 100));
    const list = Array.isArray(contributions) ? contributions : [];
    const mergedCount = list.filter((c) => c.status === 'Merged').length;
    const openCount = list.filter((c) => c.status === 'Open').length;

    return h(
      'section',
      { className: 'view-panel active' },
      // KPI Strip
      h(
        'div',
        { className: 'stats-grid' },
        h(
          'div',
          { className: 'stat-card' },
          h('div', { className: 'stat-label' }, h('span', null, 'Saved / Bookmarked'), h('span', { className: 'badge badge-blue' }, 'Queue')),
          h('div', { className: 'stat-value' }, savedCount),
          h('div', { className: 'stat-sub', style: { color: 'var(--accent-blue)' } }, 'Issues bookmarked to solve')
        ),
        h(
          'div',
          { className: 'stat-card' },
          h('div', { className: 'stat-label' }, h('span', null, 'Learning Topics'), h('span', { className: 'badge badge-purple' }, `${topicPct}%`)),
          h('div', { className: 'stat-value' }, `${completedTopics.length}/${LEARNING_TOPICS.length}`),
          h('div', { className: 'stat-sub', style: { color: 'var(--accent-purple)' } }, 'Completed milestones')
        ),
        h(
          'div',
          { className: 'stat-card' },
          h('div', { className: 'stat-label' }, h('span', null, 'Git Practice'), h('span', { className: 'badge badge-green' }, `${gitPct}%`)),
          h('div', { className: 'stat-value' }, `${gitDoneCount}/${TOTAL_GIT_CHALLENGES}`),
          h('div', { className: 'stat-sub' }, 'Trainer challenges done')
        ),
        h(
          'div',
          { className: 'stat-card' },
          h('div', { className: 'stat-label' }, h('span', null, 'Project Submissions'), h('span', { className: 'badge badge-yellow' }, 'PRs')),
          h('div', { className: 'stat-value' }, list.length),
          h('div', { className: 'stat-sub', style: { color: 'var(--accent-yellow)' } }, `${mergedCount} merged · ${openCount} open`)
        )
      ),

      h(
        'div',
        { className: 'split-grid' },
        // Completed Learning Topics Checklist
        h(
          'div',
          { className: 'card' },
          h(
            'div',
            { className: 'section-card-head' },
            h('h2', null, 'Completed Learning Topics'),
            h('span', { className: 'badge badge-purple' }, `${topicPct}% Complete`)
          ),
          h('div', { className: 'progress-track', style: { marginBottom: '16px' } }, h('div', { className: 'progress-fill', style: { width: `${topicPct}%` } })),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            LEARNING_TOPICS.map((topic) => {
              const done = completedTopics.includes(topic.id);
              return h(
                'label',
                {
                  key: topic.id,
                  style: {
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${done ? 'rgba(63, 185, 80, 0.35)' : 'var(--border-muted)'}`,
                    background: done ? 'rgba(46, 160, 67, 0.08)' : 'var(--bg-canvas-inset)',
                    cursor: 'pointer',
                  },
                },
                h('input', {
                  type: 'checkbox',
                  checked: done,
                  onChange: () => toggleTopic(topic.id),
                  style: { marginTop: '4px', accentColor: '#3fb950' },
                }),
                h(
                  'div',
                  null,
                  h('div', { style: { fontWeight: 600, fontSize: '0.9rem', color: done ? 'var(--accent-green)' : 'var(--text-primary)' } }, topic.title),
                  h('div', { style: { fontSize: '0.8rem', color: 'var(--text-muted)' } }, topic.desc)
                )
              );
            })
          )
        ),

        // Right Column: Git Practice + Saved Issues + Project Submissions
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '20px' } },
          h(
            'div',
            { className: 'card' },
            h(
              'div',
              { className: 'section-card-head' },
              h('h2', null, 'Git Practice Progress'),
              h('button', { type: 'button', className: 'btn btn-blue btn-sm', onClick: () => onNavigate('git-trainer') }, 'Open Trainer →')
            ),
            h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '12px' } }, `${gitDoneCount} of ${TOTAL_GIT_CHALLENGES} hands-on Git terminal challenges completed.`),
            h('div', { className: 'progress-track' }, h('div', { className: 'progress-fill', style: { width: `${gitPct}%` } }))
          ),

          h(
            'div',
            { className: 'card' },
            h(
              'div',
              { className: 'section-card-head' },
              h('h2', null, 'Saved & Bookmarked Issues'),
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => onNavigate('issues') }, 'Explore →')
            ),
            loadingSaved
              ? h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, 'Loading saved issues...')
              : savedIssues.length
                ? h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
                    savedIssues.map((iss) =>
                      h(
                        'div',
                        { key: iss.id, style: { padding: '9px 12px', background: 'var(--bg-canvas-inset)', border: '1px solid var(--border-muted)', borderRadius: 'var(--radius-sm)' } },
                        h('a', { href: iss.url || `https://github.com/${iss.repo}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.86rem' } }, `${iss.title} ↗`),
                        h('div', { style: { fontSize: '0.76rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' } }, `${iss.repo} · ${iss.language}`)
                      )
                    )
                  )
                : h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, 'No bookmarked issues yet. Save an issue from Explore Issues to track it here.')
          ),

          h(
            'div',
            { className: 'card' },
            h(
              'div',
              { className: 'section-card-head' },
              h('h2', null, 'Project Submissions'),
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => onNavigate('my-contribution') }, 'Add PR →')
            ),
            list.length
              ? h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
                  list.slice(0, 5).map((c) =>
                    h(
                      'div',
                      { key: c.id, style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '9px 12px', background: 'var(--bg-canvas-inset)', border: '1px solid var(--border-muted)', borderRadius: 'var(--radius-sm)' } },
                      h(
                        'div',
                        { style: { minWidth: 0 } },
                        h('div', { style: { color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.86rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, c.title),
                        h('div', { style: { fontSize: '0.76rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' } }, `${c.repo} · ${c.date}`)
                      ),
                      h('span', { className: `badge ${c.status === 'Merged' ? 'badge-purple' : c.status === 'Open' ? 'badge-green' : 'badge-yellow'}` }, c.status)
                    )
                  )
                )
              : h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, 'No project submissions yet.')
          )
        )
      )
    );
  }

  window.FirstPRStudentActivity = StudentActivityView;
})();
