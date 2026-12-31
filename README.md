# FirstPR

**Live Application Link (GitHub Pages):** https://ramkumar24k22.github.io/Mobile-Application/  
**Dashboard Link:** https://ramkumar24k22.github.io/Mobile-Application/dashboard.html

> **Note:** GitHub Pages hosts the static React/Tailwind frontend (`public/`). To run the full-stack backend (**Node.js + Express.js + Java 17 utility modules + live GitHub REST API proxy + AI Mentor**), run `.\start.ps1` locally or deploy the backend service to Render/Railway.

A modern GitHub-inspired full-stack web application that helps students and first-time open-source contributors discover real beginner-friendly GitHub issues, prepare pull requests, and track their open-source journey.

Built with **React.js 18**, **JavaScript**, **HTML5**, **CSS3**, **Tailwind CSS**, **Node.js**, **Express.js**, and **modular Java 17 backend utility services**.

---

## Key Features

- **Responsive Dark Theme UI**: GitHub-inspired dark palette using Tailwind CSS + custom fallback stylesheet (`public/css/styles.css`).
- **Sidebar Navigation** (6 views):
  1. **Dashboard** — KPIs, level progress bar, activity heatmap, recommended issues, and recent PRs
  2. **Explore Issues** — Search, filter (preferred languages, labels, difficulty), sort (`Best Match`, `Recently Updated`, `Most Discussed`, `Title A–Z`), server-side pagination, and persistent **Saved Issues**
  3. **Project Guide** — Starter repositories with copy-ready setup commands and folder maps
  4. **Contribution Guide** — 4-step Git workflow + live **PR Readiness Checker** backed by Java
  5. **My Contribution** — Log, advance (`Draft` → `Open` → `Merged`), and delete contributions
  6. **Profile** — Student details (`Student Name`, `Email ID`, `GitHub User ID`, `Department`), profile photo upload (`PNG/JPG/WebP/GIF`, max 2 MB), preferred languages, and **Sync GitHub** button calling the real GitHub Users API
- **Real GitHub REST API Integration**:
  - `GET /api/github/issues` fetches real open issues labeled `good first issue` and `help wanted` for selected languages (`Java`, `HTML`, `CSS`, `JavaScript`, `React.js`) with honest HTTP `429`/`503` error responses when rate-limited or offline (no dummy fallback masking).
  - `GET /api/github/user/:username` fetches real GitHub user details and avatar URL.
- **Modular Java 17 Backend Utility Modules** (`java-service/src/`):
  - `JsonUtil.java` — Zero-dependency JSON parsing and escaping
  - `PrReadinessAnalyzer.java` — Conventional Commits, branch naming, PR score & suggestions
  - `ContributorMetricsEngine.java` — XP, contributor tier, progress percentage, and streak days
  - `IssueMatchRanker.java` — Weighted skill-based matching for GitHub issues
  - `FirstPRService.java` — Pure JDK HTTP microservice on port `8081`
- **Client Persistence & Reliability**:
  - `localStorage` persistence for language preferences, issue source, label filter, difficulty, sort order, and page size (`firstpr_user_preferences_v1`).
  - Loading spinners, animated skeleton shimmer cards, React `ErrorBoundary`, and dismissible error banners with **Retry**.
  - Secure `.env` support for `GITHUB_TOKEN` (kept strictly on the server; never sent to the frontend).
  - Local React 18 UMD bundles stored in `public/vendor/` so the dashboard loads reliably offline.

---

## Prerequisites

- **Node.js** 18+ (tested on `v26.15.1`) and **npm**
- **JDK 17+** (`java` and `javac` in `PATH`, tested on OpenJDK `17.0.21.1`)
- *(Optional)* A read-only GitHub Personal Access Token for higher GitHub REST API rate limits

---

## Installation

```powershell
# 1. Navigate to the FirstPR folder
cd FirstPR

# 2. Install Node.js dependencies (Express, React 18, ReactDOM 18)
npm install

# 3. Configure environment variables (optional but recommended for GitHub API rate limits)
Copy-Item .env.example .env
# Edit .env and set GITHUB_TOKEN=your_token_here

# 4. Compile all Java 17 utility modules
npm run build:java
```

---

## Execution Commands

### Option A: One-command launch (Windows PowerShell)

Compiles all Java modules, starts the Java microservice on port `8081`, and starts the Express.js server on port `3000`:

```powershell
cd FirstPR
.\start.ps1
```

### Option B: Run services separately

Terminal 1 — Java 17 Utility Service:
```powershell
cd FirstPR
npm run build:java
npm run start:java
```

Terminal 2 — Node.js & Express.js API Server:
```powershell
cd FirstPR
npm start
```

### Open in Browser

- **Landing Page**: `http://localhost:3000`
- **React Dashboard**: `http://localhost:3000/dashboard`

---

## Project Structure

```text
FirstPR/
├── .env.example                 # Safe environment variable template
├── .gitignore                   # Ignores node_modules, out/, and .env
├── CHANGELOG.md                 # Development history & verified fixes
├── package.json                 # Scripts & dependencies
├── start.ps1                    # Unified Java + Express launcher
├── java-service/
│   └── src/
│       ├── FirstPRService.java
│       ├── JsonUtil.java
│       ├── PrReadinessAnalyzer.java
│       ├── ContributorMetricsEngine.java
│       └── IssueMatchRanker.java
├── public/
│   ├── index.html               # Responsive landing page
│   ├── dashboard.html           # React 18 + Tailwind CSS dashboard shell
│   ├── css/styles.css           # Dark theme, spinners, skeletons & fallback CSS
│   ├── js/
│   │   ├── landing.js
│   │   └── dashboard-react.js   # Full React 18 dashboard app
│   └── vendor/
│       ├── react.min.js         # Local React 18.3.1 UMD bundle
│       └── react-dom.min.js     # Local ReactDOM 18.3.1 UMD bundle
└── server/
    ├── server.js                # Express API gateway & .env loader
    └── data/store.json          # Local JSON persistence store
```

---

## Key API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Node.js status, safe `githubTokenConfigured` boolean, and Java modules list |
| `GET` | `/api/stats` | PR totals + Java-computed XP, tier, streak, and progress |
| `GET` | `/api/issues` | Curated issues with search, filter, sort, and pagination |
| `GET` | `/api/github/issues` | Real GitHub REST API search for `good first issue` & `help wanted` |
| `GET` | `/api/github/user/:username` | Real GitHub user profile lookup for student sync |
| `GET/POST/DELETE` | `/api/saved-issues` | Persistent saved issues across GitHub and curated sources |
| `GET` | `/api/guides/projects` | Starter repository setup guides |
| `GET` | `/api/guides/contribution` | 4-step open-source contribution guide |
| `GET/POST/PATCH/DELETE` | `/api/contributions` | Contribution tracking CRUD |
| `GET/PUT` | `/api/profile` | Student details, preferred languages, and photo upload validation |
| `POST` | `/api/readiness-check` | PR readiness analysis via Java `PrReadinessAnalyzer` |
