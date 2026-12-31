/* =====================================================================
   FirstPR — Coding Practice Center
   Covers Java, HTML, CSS, JavaScript, and React.js with beginner-friendly
   exercises and localStorage solution saving.
   NOTE: Honestly avoids fake online execution results — students run code
   in their local compiler/IDE/browser DevTools and save solutions locally.
   ===================================================================== */

(function () {
  const { useState, useEffect, createElement: h } = window.React;

  const SOLUTIONS_KEY = 'firstpr_coding_solutions_v1';
  const DONE_KEY = 'firstpr_coding_done_v1';

  const LANGUAGES = ['All', 'Java', 'HTML', 'CSS', 'JavaScript', 'React.js'];

  const EXERCISES = [
    {
      id: 'java-1',
      language: 'Java',
      difficulty: 'Beginner',
      title: 'Reverse a String Without StringBuilder',
      prompt: 'Write a Java method reverse(String s) that returns the reversed string using a loop and handles null safely.',
      runTip: 'javac Solution.java && java Solution',
      starter: `public class Solution {\n    public static String reverse(String s) {\n        // TODO: handle null and reverse characters\n        return "";\n    }\n    public static void main(String[] args) {\n        System.out.println(reverse("FirstPR"));\n    }\n}`,
      reference: `public class Solution {\n    public static String reverse(String s) {\n        if (s == null) return "";\n        char[] chars = s.toCharArray();\n        StringBuilder out = new StringBuilder();\n        for (int i = chars.length - 1; i >= 0; i--) {\n            out.append(chars[i]);\n        }\n        return out.toString();\n    }\n}`,
    },
    {
      id: 'java-2',
      language: 'Java',
      difficulty: 'Beginner',
      title: 'Check if a Number is Prime',
      prompt: 'Implement isPrime(int n) returning true if n is a prime number and false for numbers <= 1.',
      runTip: 'javac Solution.java && java Solution',
      starter: `public class Solution {\n    public static boolean isPrime(int n) {\n        // TODO: check divisibility up to Math.sqrt(n)\n        return false;\n    }\n}`,
      reference: `public class Solution {\n    public static boolean isPrime(int n) {\n        if (n <= 1) return false;\n        for (int i = 2; i * i <= n; i++) {\n            if (n % i == 0) return false;\n        }\n        return true;\n    }\n}`,
    },
    {
      id: 'html-1',
      language: 'HTML',
      difficulty: 'Beginner',
      title: 'Accessible Issue Card Markup',
      prompt: 'Create a semantic HTML5 card using <article>, <h3>, <p>, and an accessible <button> with aria-label.',
      runTip: 'Open the .html file directly in Chrome/Edge to inspect.',
      starter: `<div class="card">\n  <!-- Replace with semantic tags and aria-label -->\n</div>`,
      reference: `<article class="card" aria-labelledby="iss-title">\n  <h3 id="iss-title">Fix navbar contrast</h3>\n  <p>Improve focus-visible outline in dark mode.</p>\n  <button type="button" aria-label="Save issue Fix navbar contrast">Save</button>\n</article>`,
    },
    {
      id: 'html-2',
      language: 'HTML',
      difficulty: 'Beginner',
      title: 'Student Profile Form with Validation',
      prompt: 'Build an HTML form with labeled inputs for Student Name, Email ID (type="email"), and required validation.',
      runTip: 'Open the .html file in your browser and test submitting empty fields.',
      starter: `<form>\n  <!-- Add label + input for name and email -->\n</form>`,
      reference: `<form>\n  <label for="name">Student Name</label>\n  <input id="name" name="name" type="text" required />\n  <label for="email">Email ID</label>\n  <input id="email" name="email" type="email" required />\n  <button type="submit">Save Profile</button>\n</form>`,
    },
    {
      id: 'css-1',
      language: 'CSS',
      difficulty: 'Beginner',
      title: 'Responsive 3-Column Card Grid',
      prompt: 'Write CSS Grid rules that show 3 columns on desktop, 2 on tablet (<=900px), and 1 on mobile (<=600px).',
      runTip: 'Resize your browser window in DevTools to test breakpoints.',
      starter: `.card-grid {\n  /* TODO: define responsive grid */\n}`,
      reference: `.card-grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 16px;\n}\n@media (max-width: 900px) {\n  .card-grid { grid-template-columns: repeat(2, 1fr); }\n}\n@media (max-width: 600px) {\n  .card-grid { grid-template-columns: 1fr; }\n}`,
    },
    {
      id: 'css-2',
      language: 'CSS',
      difficulty: 'Beginner',
      title: 'WCAG Accessible Focus-Visible Ring',
      prompt: 'Style a clear keyboard focus indicator on buttons using :focus-visible without disturbing mouse clicks.',
      runTip: 'Press Tab in the browser to verify focus visibility.',
      starter: `.btn:focus-visible {\n  /* TODO: add visible outline */\n}`,
      reference: `.btn:focus-visible {\n  outline: 2px solid #58a6ff;\n  outline-offset: 2px;\n  box-shadow: 0 0 0 4px rgba(88, 166, 255, 0.25);\n}`,
    },
    {
      id: 'js-1',
      language: 'JavaScript',
      difficulty: 'Beginner',
      title: 'Filter Open Issues by Label',
      prompt: 'Write filterByLabel(issues, label) that returns only issues whose labels array contains the given label (case-insensitive).',
      runTip: 'node solution.js',
      starter: `function filterByLabel(issues, label) {\n  // TODO: filter issues case-insensitively\n  return [];\n}`,
      reference: `function filterByLabel(issues, label) {\n  const target = String(label || '').toLowerCase();\n  return issues.filter((issue) =>\n    (issue.labels || []).some((l) => l.toLowerCase() === target)\n  );\n}`,
    },
    {
      id: 'js-2',
      language: 'JavaScript',
      difficulty: 'Beginner',
      title: 'Safe localStorage Helper',
      prompt: 'Write loadJson(key, fallback) that reads and parses JSON from localStorage without crashing on corrupt data.',
      runTip: 'Run in browser DevTools Console.',
      starter: `function loadJson(key, fallback) {\n  // TODO: use try/catch around JSON.parse\n}`,
      reference: `function loadJson(key, fallback) {\n  try {\n    const raw = window.localStorage.getItem(key);\n    return raw ? JSON.parse(raw) : fallback;\n  } catch {\n    return fallback;\n  }\n}`,
    },
    {
      id: 'react-1',
      language: 'React.js',
      difficulty: 'Beginner',
      title: 'Toggle Bookmark Button Component',
      prompt: 'Create a BookmarkButton component using useState that toggles between "Save" and "Saved".',
      runTip: 'Test inside your local React Vite/CRA project.',
      starter: `function BookmarkButton() {\n  // TODO: add useState toggle\n}`,
      reference: `function BookmarkButton() {\n  const [saved, setSaved] = React.useState(false);\n  return (\n    <button type="button" onClick={() => setSaved((s) => !s)}>\n      {saved ? 'Saved' : 'Save'}\n    </button>\n  );\n}`,
    },
    {
      id: 'react-2',
      language: 'React.js',
      difficulty: 'Intermediate',
      title: 'Search Filter List with Empty State',
      prompt: 'Render a filtered list of repositories from a search query and display a friendly message when no matches exist.',
      runTip: 'Test inside your local React project.',
      starter: `function RepoList({ repos }) {\n  // TODO: search input + empty state\n}`,
      reference: `function RepoList({ repos }) {\n  const [q, setQ] = React.useState('');\n  const matches = repos.filter((r) => r.toLowerCase().includes(q.toLowerCase()));\n  return (\n    <div>\n      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." />\n      {matches.length ? matches.map((r) => <div key={r}>{r}</div>) : <p>No matches found.</p>}\n    </div>\n  );\n}`,
    },
  ];

  function CodingCenterView({ onCopy, onToast }) {
    const [langFilter, setLangFilter] = useState('All');
    const [solutions, setSolutions] = useState(() => {
      try {
        return JSON.parse(window.localStorage.getItem(SOLUTIONS_KEY) || '{}') || {};
      } catch {
        return {};
      }
    });
    const [completed, setCompleted] = useState(() => {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(DONE_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    });
    const [activeId, setActiveId] = useState(EXERCISES[0].id);
    const [showRef, setShowRef] = useState(false);
    const [running, setRunning] = useState(false);
    const [runResult, setRunResult] = useState(null); // { ok, type: 'text'|'preview', output }

    const active = EXERCISES.find((e) => e.id === activeId) || EXERCISES[0];
    const currentCode = solutions[active.id] !== undefined ? solutions[active.id] : active.starter;

    useEffect(() => {
      try {
        window.localStorage.setItem(SOLUTIONS_KEY, JSON.stringify(solutions));
      } catch {}
    }, [solutions]);

    useEffect(() => {
      try {
        window.localStorage.setItem(DONE_KEY, JSON.stringify(completed));
      } catch {}
    }, [completed]);

    const filtered = EXERCISES.filter((e) => langFilter === 'All' || e.language === langFilter);
    const donePct = Math.round((completed.length / EXERCISES.length) * 100);

    const handleSave = () => {
      setSolutions((prev) => ({ ...prev, [active.id]: currentCode }));
      if (onToast) onToast(`Solution saved locally for "${active.title}"`);
    };

    const handleToggleDone = () => {
      setCompleted((prev) =>
        prev.includes(active.id) ? prev.filter((id) => id !== active.id) : [...prev, active.id]
      );
    };

    const handleResetStarter = () => {
      setSolutions((prev) => ({ ...prev, [active.id]: active.starter }));
      setRunResult(null);
      if (onToast) onToast('Reset editor to starter code');
    };

    const handleRunCode = async () => {
      setRunning(true);
      setRunResult(null);

      try {
        if (active.language === 'JavaScript') {
          const logs = [];
          const customConsole = {
            log: (...args) => logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ')),
            error: (...args) => logs.push('ERROR: ' + args.map(String).join(' ')),
            warn: (...args) => logs.push('WARN: ' + args.map(String).join(' ')),
          };
          const fn = new Function('console', `"use strict";\n${currentCode}`);
          const ret = fn(customConsole);
          if (ret !== undefined) logs.push('=> ' + (typeof ret === 'object' ? JSON.stringify(ret, null, 2) : String(ret)));
          setRunResult({
            ok: true,
            type: 'text',
            label: 'JavaScript Console Output',
            output: logs.length ? logs.join('\n') : '(Ran successfully with no console.log output.)',
          });
        } else if (active.language === 'HTML' || active.language === 'CSS') {
          const srcDoc =
            active.language === 'CSS'
              ? `<!DOCTYPE html><html><head><style>body{background:#0d1117;color:#f0f6fc;font-family:sans-serif;padding:16px;}${currentCode}</style></head><body><div class="card-grid"><div style="background:#161b22;border:1px solid #30363d;padding:14px;border-radius:8px;">Card 1</div><div style="background:#161b22;border:1px solid #30363d;padding:14px;border-radius:8px;">Card 2</div><div style="background:#161b22;border:1px solid #30363d;padding:14px;border-radius:8px;">Card 3</div></div><div style="margin-top:14px;"><button class="btn" style="background:#238636;color:#fff;border:none;padding:8px 14px;border-radius:6px;">Sample Button</button></div></body></html>`
              : `<!DOCTYPE html><html><head><style>body{background:#0d1117;color:#f0f6fc;font-family:sans-serif;padding:16px;line-height:1.5;}button{background:#238636;color:#fff;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;}input{background:#010409;color:#f0f6fc;border:1px solid #30363d;padding:6px 10px;border-radius:6px;margin:4px 0;display:block;}</style></head><body>${currentCode}</body></html>`;
          setRunResult({
            ok: true,
            type: 'preview',
            label: `Live ${active.language} Preview`,
            output: srcDoc,
          });
        } else if (active.language === 'Java') {
          if (window.location.hostname.endsWith('github.io')) {
            setRunResult({
              ok: false,
              type: 'text',
              label: 'Java Compiler Notice',
              output: 'Real Java compilation (javac/java) requires running FirstPR locally with .\\start.ps1 — GitHub Pages only hosts static browser files.',
            });
          } else {
            const res = await fetch('/api/code/run-java', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ code: currentCode }),
            });
            const data = await res.json();
            setRunResult({
              ok: Boolean(data.ok),
              type: 'text',
              label: data.ok ? 'Java Output (JDK 17)' : data.stage === 'compile' ? 'Java Compilation Error' : 'Java Runtime Error',
              output: data.output || data.error || 'No output returned.',
            });
          }
        } else {
          setRunResult({
            ok: false,
            type: 'text',
            label: 'React.js JSX Notice',
            output: 'React JSX requires a local build step (Vite/Babel) to execute. Copy your code into your local React project to run and test it.',
          });
        }
      } catch (err) {
        setRunResult({
          ok: false,
          type: 'text',
          label: 'Execution Error',
          output: err.message || String(err),
        });
      } finally {
        setRunning(false);
      }
    };

    return h(
      'section',
      { className: 'view-panel active' },
      // Honest offline practice banner
      h(
        'div',
        { className: 'status-banner' },
        h('span', null, h('strong', null, 'Local Practice Workspace: '), 'Solutions are saved in your browser using localStorage. No fake online code execution — run and verify your code in your local IDE, terminal, or browser DevTools.'),
        h('span', { className: 'badge badge-green' }, `${completed.length} / ${EXERCISES.length} Completed (${donePct}%)`)
      ),

      h(
        'div',
        { className: 'card', style: { marginBottom: '18px' } },
        h('div', { className: 'section-card-head', style: { marginBottom: '10px' } }, h('h2', null, 'Filter by Language'), h('span', { className: 'badge badge-blue' }, `${filtered.length} exercises`)),
        h(
          'div',
          { className: 'lang-chips' },
          LANGUAGES.map((lang) =>
            h(
              'button',
              {
                key: lang,
                type: 'button',
                className: `lang-chip ${langFilter === lang ? 'selected' : ''}`,
                onClick: () => {
                  setLangFilter(lang);
                  const first = EXERCISES.find((e) => lang === 'All' || e.language === lang);
                  if (first) { setActiveId(first.id); setShowRef(false); }
                },
              },
              lang
            )
          )
        ),
        h('div', { className: 'progress-track', style: { marginTop: '14px' } }, h('div', { className: 'progress-fill', style: { width: `${donePct}%` } }))
      ),

      h(
        'div',
        { className: 'split-grid' },
        // Exercise List
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          filtered.map((ex) => {
            const isActive = ex.id === active.id;
            const isDone = completed.includes(ex.id);
            const hasSaved = solutions[ex.id] !== undefined && solutions[ex.id] !== ex.starter;
            return h(
              'button',
              {
                key: ex.id,
                type: 'button',
                className: 'card',
                style: {
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '14px 16px',
                  borderColor: isActive ? 'rgba(88, 166, 255, 0.7)' : isDone ? 'rgba(63, 185, 80, 0.45)' : 'var(--border-default)',
                  background: isActive ? 'rgba(56, 139, 253, 0.12)' : 'var(--bg-surface)',
                },
                onClick: () => { setActiveId(ex.id); setShowRef(false); setRunResult(null); },
              },
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' } },
                h('span', { className: 'badge badge-blue' }, ex.language),
                h(
                  'div',
                  { className: 'tag-row' },
                  hasSaved && h('span', { className: 'badge badge-purple' }, 'Saved'),
                  isDone && h('span', { className: 'badge badge-green' }, '✓ Done')
                )
              ),
              h('div', { style: { fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.94rem' } }, ex.title),
              h('div', { style: { fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' } }, ex.difficulty)
            );
          })
        ),

        // Solution Editor Workspace
        h(
          'div',
          { className: 'card', style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' } },
            h(
              'div',
              null,
              h('div', { className: 'tag-row', style: { marginBottom: '6px' } }, h('span', { className: 'badge badge-blue' }, active.language), h('span', { className: `badge ${active.difficulty === 'Beginner' ? 'badge-green' : 'badge-yellow'}` }, active.difficulty)),
              h('h2', { style: { color: 'var(--text-primary)', fontSize: '1.15rem' } }, active.title)
            ),
            h(
              'button',
              { type: 'button', className: `btn btn-sm ${completed.includes(active.id) ? 'btn-primary' : 'btn-secondary'}`, onClick: handleToggleDone },
              completed.includes(active.id) ? '✓ Completed' : 'Mark Completed'
            )
          ),
          h('p', { style: { fontSize: '0.9rem', color: 'var(--text-secondary)' } }, active.prompt),
          h('div', { className: 'code-box', style: { padding: '8px 12px', fontSize: '0.78rem' } }, h('code', null, `How to run locally: ${active.runTip}`), h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => onCopy(active.runTip) }, 'Copy')),
          h(
            'div',
            { className: 'form-field' },
            h('label', null, 'Your Solution (Saved in localStorage)'),
            h('textarea', {
              className: 'textarea',
              value: currentCode,
              onChange: (e) => setSolutions((prev) => ({ ...prev, [active.id]: e.target.value })),
              style: { minHeight: '210px', fontFamily: 'var(--font-mono)', fontSize: '0.84rem', lineHeight: 1.55 },
              spellCheck: false,
            })
          ),
          h(
            'div',
            { className: 'tag-row', style: { justifyContent: 'space-between' } },
            h(
              'div',
              { className: 'tag-row' },
              h('button', { type: 'button', className: 'btn btn-primary btn-sm', disabled: running, onClick: handleRunCode }, running ? 'Running...' : '▶ Run'),
              h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: handleSave }, 'Save Solution'),
              h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => onCopy(currentCode) }, 'Copy Code'),
              h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: handleResetStarter }, 'Reset Starter')
            ),
            h('button', { type: 'button', className: 'btn btn-blue btn-sm', onClick: () => setShowRef((s) => !s) }, showRef ? 'Hide Reference Solution' : 'Show Reference Solution')
          ),
          runResult &&
            h(
              'div',
              { style: { borderTop: '1px solid var(--border-default)', paddingTop: '12px' } },
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
                h('span', { style: { fontSize: '0.82rem', fontWeight: 700, color: runResult.ok ? 'var(--accent-green)' : 'var(--accent-red)' } }, runResult.label),
                h('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: () => setRunResult(null) }, 'Clear')
              ),
              runResult.type === 'preview'
                ? h('iframe', {
                    title: 'Live preview',
                    sandbox: '',
                    srcDoc: runResult.output,
                    style: { width: '100%', height: '200px', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)', background: '#0d1117' },
                  })
                : h(
                    'pre',
                    {
                      className: 'code-box',
                      style: {
                        margin: 0,
                        whiteSpace: 'pre-wrap',
                        fontSize: '0.82rem',
                        color: runResult.ok ? '#3fb950' : '#ffa198',
                        borderColor: runResult.ok ? 'rgba(63, 185, 80, 0.35)' : 'rgba(248, 81, 73, 0.45)',
                      },
                    },
                    runResult.output
                  )
            ),
          showRef &&
            h(
              'div',
              { style: { borderTop: '1px solid var(--border-default)', paddingTop: '12px' } },
              h('div', { style: { fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-green)', marginBottom: '6px' } }, 'Reference Solution'),
              h('pre', { className: 'code-box', style: { margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.8rem' } }, active.reference)
            )
        )
      )
    );
  }

  window.FirstPRCodingCenter = CodingCenterView;
})();
