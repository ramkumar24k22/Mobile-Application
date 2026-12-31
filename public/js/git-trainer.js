/* =====================================================================
   FirstPR — Interactive Git Command Trainer & Beginner Practice Terminal
   Covers essential Git commands with explanations, examples, copy buttons,
   search/category filtering, and an interactive step-by-step practice lab.
   ===================================================================== */

(function () {
  const { useState, useEffect, createElement: h } = window.React;

  const TRAINER_STORAGE_KEY = 'firstpr_git_trainer_v1';

  const GIT_COMMANDS = [
    // Setup
    { id: 'cfg-name', category: 'Setup', cmd: 'git config --global user.name "Your Name"', desc: 'Sets the author name attached to every commit you create on this computer.', example: 'git config --global user.name "Ramkumar"' },
    { id: 'cfg-email', category: 'Setup', cmd: 'git config --global user.email "you@example.com"', desc: 'Sets the author email linked to your GitHub commits.', example: 'git config --global user.email "ramkumar@college.edu"' },
    { id: 'init', category: 'Setup', cmd: 'git init -b main', desc: 'Initializes a brand-new Git repository in the current folder with "main" as the default branch.', example: 'git init -b main' },

    // Basics
    { id: 'status', category: 'Basics', cmd: 'git status', desc: 'Shows modified, staged, and untracked files so you always know what changed.', example: 'git status' },
    { id: 'add-file', category: 'Basics', cmd: 'git add <file>', desc: 'Stages a specific file to be included in your next commit.', example: 'git add README.md' },
    { id: 'add-all', category: 'Basics', cmd: 'git add .', desc: 'Stages all changed and new files in the current directory (respecting .gitignore).', example: 'git add .' },
    { id: 'commit', category: 'Basics', cmd: 'git commit -m "<type>: <message>"', desc: 'Saves your staged snapshot to history with a clear Conventional Commit message.', example: 'git commit -m "feat: add git command trainer"' },

    // Inspection
    { id: 'diff', category: 'Inspection', cmd: 'git diff', desc: 'Shows exact line-by-line edits you made that are not yet staged.', example: 'git diff server/server.js' },
    { id: 'log', category: 'Inspection', cmd: 'git log --oneline -n 5', desc: 'Displays the latest 5 commits in a clean, compact one-line list.', example: 'git log --oneline -n 5' },
    { id: 'show', category: 'Inspection', cmd: 'git show <commit>', desc: 'Inspects the message and exact code diff of a specific commit.', example: 'git show HEAD' },

    // Branching
    { id: 'branch-list', category: 'Branching', cmd: 'git branch', desc: 'Lists local branches and highlights the active branch with an asterisk (*).', example: 'git branch' },
    { id: 'checkout-b', category: 'Branching', cmd: 'git checkout -b <branch-name>', desc: 'Creates a new branch and immediately switches to it so main stays clean.', example: 'git checkout -b fix/navbar-spacing' },
    { id: 'switch', category: 'Branching', cmd: 'git switch <branch-name>', desc: 'Modern, readable command to jump between existing branches.', example: 'git switch main' },
    { id: 'merge', category: 'Branching', cmd: 'git merge <branch-name>', desc: 'Combines commits from another branch into your current branch.', example: 'git merge feat/dark-theme' },
    { id: 'rebase', category: 'Branching', cmd: 'git rebase main', desc: 'Replays your branch commits on top of the latest main branch for linear history.', example: 'git rebase main' },
    { id: 'branch-del', category: 'Branching', cmd: 'git branch -d <branch-name>', desc: 'Safely deletes a local branch after it has been merged.', example: 'git branch -d fix/navbar-spacing' },

    // Remote & GitHub
    { id: 'clone', category: 'Remote', cmd: 'git clone <repo-url>', desc: 'Downloads a GitHub repository onto your computer so you can edit it locally.', example: 'git clone https://github.com/ramkumar24k22/Mobile-Application.git' },
    { id: 'remote-v', category: 'Remote', cmd: 'git remote -v', desc: 'Shows the remote repository URLs connected to your local project.', example: 'git remote -v' },
    { id: 'remote-up', category: 'Remote', cmd: 'git remote add upstream <original-url>', desc: 'Connects your fork to the original repository so you can pull updates later.', example: 'git remote add upstream https://github.com/owner/repo.git' },
    { id: 'fetch', category: 'Remote', cmd: 'git fetch upstream', desc: 'Downloads latest commits from the upstream repo without modifying your working files.', example: 'git fetch upstream' },
    { id: 'pull', category: 'Remote', cmd: 'git pull origin main', desc: 'Fetches and merges the latest changes from GitHub into your active branch.', example: 'git pull origin main' },
    { id: 'push', category: 'Remote', cmd: 'git push -u origin <branch-name>', desc: 'Uploads your committed branch to GitHub and links it for future simple pushes.', example: 'git push -u origin fix/navbar-spacing' },

    // Undo & Fix
    { id: 'restore', category: 'Undo', cmd: 'git restore <file>', desc: 'Discards unstaged edits in a file and restores it to the last committed version.', example: 'git restore public/index.html' },
    { id: 'unstage', category: 'Undo', cmd: 'git restore --staged <file>', desc: 'Removes a file from the staging area while keeping your code edits safe.', example: 'git restore --staged README.md' },
    { id: 'reset-soft', category: 'Undo', cmd: 'git reset --soft HEAD~1', desc: 'Undoes your last commit while keeping all edited files staged and untouched.', example: 'git reset --soft HEAD~1' },
    { id: 'revert', category: 'Undo', cmd: 'git revert <commit>', desc: 'Safely creates a new commit that reverses a previous commit (great for shared branches).', example: 'git revert HEAD' },

    // Stashing & Tags
    { id: 'stash', category: 'Stashing', cmd: 'git stash', desc: 'Temporarily shelves uncommitted changes so you can switch branches cleanly.', example: 'git stash' },
    { id: 'stash-list', category: 'Stashing', cmd: 'git stash list', desc: 'Lists all temporarily saved stashes.', example: 'git stash list' },
    { id: 'stash-pop', category: 'Stashing', cmd: 'git stash pop', desc: 'Restores your most recent stashed edits back into the working directory.', example: 'git stash pop' },
    { id: 'tag', category: 'Stashing', cmd: 'git tag -a v1.0.0 -m "First release"', desc: 'Marks a milestone commit with a named version tag.', example: 'git tag -a v1.0.0 -m "FirstPR release"' },
  ];

  const CATEGORIES = ['All', 'Setup', 'Basics', 'Inspection', 'Branching', 'Remote', 'Undo', 'Stashing'];

  const PRACTICE_CHALLENGES = [
    {
      id: 'p1',
      title: 'Check Repository Status',
      goal: 'Inspect which files have been modified before staging anything.',
      hint: 'git status',
      check: (cmd) => /^git\s+status(\s|$)/i.test(cmd),
      output: 'On branch main\nChanges not staged for commit:\n  modified:   README.md\n  modified:   public/index.html',
    },
    {
      id: 'p2',
      title: 'Create a Feature Branch',
      goal: 'Create and switch to a new branch named feat/first-pr (or any feat/... branch).',
      hint: 'git checkout -b feat/first-pr',
      check: (cmd) => /^git\s+(checkout\s+-b|switch\s+-c)\s+[a-z0-9/_-]+$/i.test(cmd),
      output: "Switched to a new branch 'feat/first-pr'",
    },
    {
      id: 'p3',
      title: 'Stage All Changes',
      goal: 'Add all modified files to the staging area.',
      hint: 'git add .',
      check: (cmd) => /^git\s+add\s+(\.|--all|-A|\S+)$/i.test(cmd),
      output: 'Staged all modified files cleanly for commit.',
    },
    {
      id: 'p4',
      title: 'Create a Conventional Commit',
      goal: 'Commit your staged changes with a message (e.g. feat: add button or fix: typo).',
      hint: 'git commit -m "feat: improve readme guide"',
      check: (cmd) => /^git\s+commit\s+-m\s+["'].{4,}["']$/i.test(cmd),
      output: '[feat/first-pr 7a9c2e1] feat: improve readme guide\n 2 files changed, 14 insertions(+)',
    },
    {
      id: 'p5',
      title: 'Push Your Branch to GitHub',
      goal: 'Push your new branch to the origin remote with upstream tracking (-u).',
      hint: 'git push -u origin feat/first-pr',
      check: (cmd) => /^git\s+push(\s+-u)?\s+origin\s+\S+$/i.test(cmd),
      output: 'To https://github.com/your-username/your-repo.git\n * [new branch] feat/first-pr -> feat/first-pr',
    },
    {
      id: 'p6',
      title: 'View Compact Commit History',
      goal: 'Inspect your recent commits using the compact one-line log format.',
      hint: 'git log --oneline',
      check: (cmd) => /^git\s+log\s+--oneline(\s+-n\s+\d+)?$/i.test(cmd),
      output: '7a9c2e1 (HEAD -> feat/first-pr) feat: improve readme guide\na3a35c5 Initial FirstPR setup',
    },
  ];

  function GitTrainerView({ onCopy }) {
    const [category, setCategory] = useState('All');
    const [search, setSearch] = useState('');
    const [completed, setCompleted] = useState(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(TRAINER_STORAGE_KEY) || '[]');
        return Array.isArray(saved) ? saved : [];
      } catch {
        return [];
      }
    });
    const [activeIdx, setActiveIdx] = useState(0);
    const [cmdInput, setCmdInput] = useState('');
    const [showHint, setShowHint] = useState(false);
    const [logs, setLogs] = useState([
      { type: 'system', text: 'Welcome to FirstPR Interactive Git Practice Lab! Type a Git command below and press Enter.' },
    ]);

    useEffect(() => {
      try {
        window.localStorage.setItem(TRAINER_STORAGE_KEY, JSON.stringify(completed));
      } catch {}
    }, [completed]);

    const challenge = PRACTICE_CHALLENGES[activeIdx] || PRACTICE_CHALLENGES[0];
    const progressPct = Math.round((completed.length / PRACTICE_CHALLENGES.length) * 100);

    const handleRunCommand = (e) => {
      if (e) e.preventDefault();
      const trimmed = cmdInput.trim();
      if (!trimmed) return;

      const passed = challenge.check(trimmed);
      if (passed) {
        const alreadyDone = completed.includes(challenge.id);
        if (!alreadyDone) {
          setCompleted((prev) => [...prev, challenge.id]);
        }
        setLogs((prev) => [
          ...prev,
          { type: 'input', text: `$ ${trimmed}` },
          { type: 'output', text: challenge.output },
          { type: 'success', text: `✓ Great job! Challenge "${challenge.title}" completed!` },
        ]);
        setShowHint(false);
        if (activeIdx < PRACTICE_CHALLENGES.length - 1) {
          setTimeout(() => setActiveIdx((i) => Math.min(PRACTICE_CHALLENGES.length - 1, i + 1)), 450);
        }
      } else {
        setLogs((prev) => [
          ...prev,
          { type: 'input', text: `$ ${trimmed}` },
          { type: 'error', text: `Not quite right for "${challenge.title}". Try again or click "Show Hint"!` },
        ]);
      }
      setCmdInput('');
    };

    const resetPractice = () => {
      setCompleted([]);
      setActiveIdx(0);
      setShowHint(false);
      setCmdInput('');
      setLogs([{ type: 'system', text: 'Practice reset! Ready to run Challenge #1.' }]);
    };

    const filteredCommands = GIT_COMMANDS.filter((item) => {
      const matchCat = category === 'All' || item.category === category;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        item.cmd.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    return h(
      'section',
      { className: 'view-panel active' },
      // Beginner Interactive Practice Lab
      h(
        'div',
        { className: 'card', style: { marginBottom: '22px' } },
        h(
          'div',
          { className: 'section-card-head' },
          h(
            'div',
            null,
            h('h2', { style: { color: 'var(--text-primary)', fontSize: '1.15rem' } }, 'Beginner Practice Terminal'),
            h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, 'Practice real Git commands hands-on in this safe simulated terminal.')
          ),
          h(
            'div',
            { className: 'tag-row' },
            h('span', { className: 'badge badge-green' }, `${completed.length} / ${PRACTICE_CHALLENGES.length} Done`),
            h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: resetPractice }, 'Reset')
          )
        ),
        h('div', { className: 'progress-track', style: { marginBottom: '16px' } }, h('div', { className: 'progress-fill', style: { width: `${progressPct}%` } })),
        h(
          'div',
          { className: 'trainer-steps' },
          PRACTICE_CHALLENGES.map((ch, idx) => {
            const done = completed.includes(ch.id);
            const active = idx === activeIdx;
            return h(
              'button',
              {
                key: ch.id,
                type: 'button',
                className: `trainer-step-pill ${active ? 'active' : ''} ${done ? 'done' : ''}`,
                onClick: () => {
                  setActiveIdx(idx);
                  setShowHint(false);
                },
              },
              `${done ? '✓ ' : `${idx + 1}. `}${ch.title}`
            );
          })
        ),
        h(
          'div',
          { className: 'trainer-challenge-box' },
          h('div', { style: { fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' } }, `Challenge ${activeIdx + 1}: ${challenge.title}`),
          h('div', { style: { fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '10px' } }, challenge.goal),
          h(
            'div',
            { className: 'tag-row' },
            h('button', { type: 'button', className: 'btn btn-blue btn-sm', onClick: () => setShowHint((s) => !s) }, showHint ? 'Hide Hint' : 'Show Hint'),
            showHint && h('code', { className: 'trainer-hint' }, challenge.hint),
            showHint && h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => setCmdInput(challenge.hint) }, 'Fill Command')
          )
        ),
        h(
          'div',
          { className: 'trainer-terminal' },
          h(
            'div',
            { className: 'trainer-logs' },
            logs.map((entry, idx) =>
              h('div', { key: idx, className: `trainer-log ${entry.type}` }, entry.text)
            )
          ),
          h(
            'form',
            { className: 'trainer-input-row', onSubmit: handleRunCommand },
            h('span', { className: 'trainer-prompt' }, '$'),
            h('input', {
              className: 'trainer-input',
              type: 'text',
              value: cmdInput,
              placeholder: 'Type your Git command here (e.g. git status)...',
              onChange: (e) => setCmdInput(e.target.value),
              autoComplete: 'off',
              spellCheck: false,
            }),
            h('button', { type: 'submit', className: 'btn btn-primary btn-sm' }, 'Run')
          )
        )
      ),

      // Full Git Command Cheat Sheet with Filter, Search & Copy Buttons
      h(
        'div',
        { className: 'card', style: { marginBottom: '16px' } },
        h(
          'div',
          { className: 'section-card-head', style: { marginBottom: '12px' } },
          h('div', null, h('h2', { style: { color: 'var(--text-primary)' } }, 'Git Command Reference'), h('p', { style: { fontSize: '0.86rem', color: 'var(--text-muted)' } }, `${filteredCommands.length} commands with explanations, real examples, and one-click copy.`)),
          h('input', {
            className: 'input',
            style: { minWidth: '220px' },
            type: 'search',
            value: search,
            placeholder: 'Search commands (e.g. stash, branch)...',
            onChange: (e) => setSearch(e.target.value),
          })
        ),
        h(
          'div',
          { className: 'lang-chips' },
          CATEGORIES.map((cat) =>
            h(
              'button',
              {
                key: cat,
                type: 'button',
                className: `lang-chip ${category === cat ? 'selected' : ''}`,
                onClick: () => setCategory(cat),
              },
              cat
            )
          )
        )
      ),
      h(
        'div',
        { className: 'grid-2' },
        filteredCommands.map((item) =>
          h(
            'article',
            { key: item.id, className: 'card', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            h(
              'div',
              { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
              h('span', { className: 'badge badge-purple' }, item.category),
              h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => onCopy(item.cmd) }, 'Copy Syntax')
            ),
            h('div', { className: 'code-box', style: { padding: '9px 12px' } }, h('code', { style: { color: 'var(--accent-blue)' } }, item.cmd)),
            h('p', { style: { fontSize: '0.88rem', color: 'var(--text-secondary)' } }, item.desc),
            h(
              'div',
              { className: 'code-box', style: { padding: '8px 12px', fontSize: '0.78rem', marginTop: 'auto' } },
              h('code', null, `Example: ${item.example}`),
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => onCopy(item.example) }, 'Copy')
            )
          )
        )
      )
    );
  }

  window.FirstPRGitTrainer = GitTrainerView;
})();
