# Changelog

All notable changes and development milestones for **FirstPR** are documented here, reflecting the actual build, testing, and debugging process.

## [1.4.0] — Testing, Bug Fixes & Documentation
### Fixed
- **Saved Issues & Issues Search by ID**: Automated testing caught that searching `GET /api/saved-issues?q=TEST-SAVE` failed to match issue `id` (`TEST-SAVE-1`). Updated both `/api/saved-issues` and `/api/issues` search filters in `server/server.js` to include `id` matching.
### Added
- Created this `CHANGELOG.md` and updated `README.md` with accurate prerequisites, installation steps, execution commands, project structure, and API reference.
### Verified
- End-to-end automated suite passed across all static routes, Java 17 utility modules, search/sort/pagination, saved issues CRUD, contributions CRUD, profile photo validation, PR readiness analysis, and honest GitHub API error handling.

## [1.3.0] — Tailwind CSS, Modular Java Utilities & Real GitHub API
### Added
- Integrated **Tailwind CSS** with a custom GitHub dark theme palette (`gh-canvas`, `gh-inset`, `gh-surface`, `gh-elevated`, `gh-border`, `gh-blue`, `gh-green`, `gh-purple`) in `public/dashboard.html` and `public/index.html`, retaining `public/css/styles.css` as an offline fallback.
- Refactored the Java 17 backend into 4 dedicated utility modules:
  - `JsonUtil.java`
  - `PrReadinessAnalyzer.java`
  - `ContributorMetricsEngine.java`
  - `IssueMatchRanker.java`
- Added `GET /api/github/user/:username` calling the real GitHub Users API and wired a **Sync GitHub** button in the Profile view.
- Updated `PUT /api/profile` validation to accept real `https://avatars.githubusercontent.com/...` URLs in addition to uploaded base64 image data URLs.
### Changed
- Removed silent dummy-data fallback masking from `GET /api/github/issues`: when GitHub is unreachable or rate-limited, the API now returns an honest HTTP `503` or `429` JSON error with `{ error, hint }`.
- Updated `package.json` (`build:java`) and `start.ps1` to compile all `java-service/src/*.java` files together.

## [1.2.0] — Student Profile, React 18 Migration & Reliability Fixes
### Added
- Migrated the dashboard frontend to **React.js 18** (`react@18.3.1`, `react-dom@18.3.1`) in `public/js/dashboard-react.js` with hooks, reusable components, and a React `ErrorBoundary`.
- Added `localStorage` persistence (`firstpr_user_preferences_v1`) for preferred languages, issue source, label filter, difficulty, sort order, and page size.
- Added CSS loading spinners, skeleton shimmer cards, and dismissible error banners with **Retry** buttons.
- Added `.env.example`, `.gitignore`, and a zero-dependency `.env` loader in `server/server.js` so `GITHUB_TOKEN` stays strictly server-side.
- Updated the Profile view with student fields (`Student Name`, `Email ID`, `GitHub User ID`, `Department`), profile photo upload (`PNG/JPG/WebP/GIF`, max 2 MB), and avatar display in both the sidebar and profile summary card.
### Fixed
- **React 19 UMD incompatibility**: Initial `npm install react react-dom` installed React 19, which dropped UMD builds. Pinned `react@18.3.1` and `react-dom@18.3.1`.
- **"React failed to load" error**: Copied `react.min.js` and `react-dom.min.js` directly into `public/vendor/` so `express.static` serves them even without custom routes or after partial server restarts.
- **Dashboard stale cache & loading hangs**: Added `Cache-Control: no-store` headers for UI assets, cache-busting query strings, defensive optional chaining, a 3.5-second fallback screen in `dashboard.html`, and lowered GitHub API request timeout for snappier error feedback.

## [1.1.0] — Language Preferences, Live GitHub Issues, Sorting, Pagination & Saved Issues
### Added
- Interactive preferred programming language chips: `Java`, `HTML`, `CSS`, `JavaScript`, `React.js`.
- Integrated `https://api.github.com/search/issues` for open issues labeled `"good first issue"` and `"help wanted"` with a 2-minute in-memory cache.
- Added full issue metadata display: title, description, repository name, programming language, labels, and direct GitHub link.
- Added server-side search, filtering, sorting (`match`, `updated`, `comments`, `title`), pagination (`4 / 6 / 10` per page), and persistent `/api/saved-issues` CRUD endpoints.

## [1.0.0] — Initial FirstPR Full-Stack Scaffold
### Added
- Created modern GitHub-inspired dark theme responsive landing page (`public/index.html`) and dashboard (`public/dashboard.html`) with 6 sidebar navigation views: Dashboard, Explore Issues, Project Guide, Contribution Guide, My Contribution, and Profile.
- Built Node.js & Express.js API gateway (`server/server.js`) with JSON store persistence (`server/data/store.json`).
- Built zero-dependency Java 17 HTTP microservice (`FirstPRService.java`) and unified launcher (`start.ps1`).
### Fixed
- Fixed `buildSuggestedBranch()` regex in Java so PR titles like `feat(ui): add dark theme cards` cleanly generate `feat/add-dark-theme-cards` instead of duplicating the type prefix.
