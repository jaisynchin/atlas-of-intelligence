# Atlas of Intelligence

An editorial, interactive atlas of the research, models, tools and policies that shaped artificial intelligence. It has a 3D globe of where each milestone happened, interactive charts, a searchable bento-grid archive with expandable cards, and anonymous community voting.

| Layer    | Technology                                                                  | Hosting            |
| -------- | --------------------------------------------------------------------------- | ------------------ |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, Motion, Three.js, Lucide icons | Cloudflare Pages   |
| API      | TypeScript Cloudflare Worker with Zod validation                            | Cloudflare Workers |
| Database | SQLite schema and migrations                                                | Cloudflare D1      |

## Features

- **3D globe** (Three.js, lazy-loaded). Each city has a spike whose height is its number of milestones, coloured by its dominant category. Arcs trace the order in which cities joined the map. Drag to rotate, hover for details, and click a city to filter the archive.
- **Interactive charts.** These are hand-built SVG with no chart library:
  - a milestones-per-year area chart, inspectable by pointer or keyboard (← →);
  - category bars that filter the archive when clicked;
  - a region share bar;
  - a live community leaderboard.
- **Archive.** A responsive bento grid with server-side search (accent-insensitive, multi-term), category filters, sorting, and animated reflow. Filters are kept in the URL so views can be shared.
- **Expandable detail cards.** Each card opens an accessible modal dialog with a focus trap, Escape to close, and focus returned to the card on close. Dialogs can be deep-linked with `?entry=<slug>` and list related milestones.
- **Voting.** Votes are optimistic, with rollback if the request fails. The API allows one vote per visitor per entry per UTC day and stores only a salted SHA-256 digest, never the IP address. Optional Cloudflare rate limiting is supported.
- **Dark and light themes.** The theme follows the system preference, can be toggled, is stored, and is applied before first paint so there is no flash.
- **Resilience.** If the API is unreachable, the site falls back to a bundled copy of the dataset and shows an "Offline copy" badge.
- **Accessibility and motion.** The site uses semantic landmarks, a skip link, ARIA labels on all controls, and visible focus styles. It respects `prefers-reduced-motion`.
- **Performance.** Three.js (~133 kB gzip) loads only when the globe renders. Fonts are self-hosted variable fonts. Hashed assets are cached as immutable.

## Project structure

```
.
├── shared/        Domain types, curated dataset, validation and query/stats logic (used by both sides)
├── worker/        Cloudflare Worker API
│   ├── src/
│   │   ├── index.ts             Worker entry: wires env bindings into the router
│   │   ├── router.ts            Routes, validation, voting, CORS, error handling
│   │   ├── repository.ts        Storage interface
│   │   ├── d1Repository.ts      D1 implementation (parameterised SQL only)
│   │   └── memoryRepository.ts  In-memory implementation for tests
│   ├── migrations/              0001_schema.sql, 0002_seed.sql (generated)
│   └── wrangler.toml
├── frontend/      React app (Cloudflare Pages)
│   ├── src/components/{hero,globe,charts,explorer,layout,ui}
│   ├── src/hooks/               Data loading, votes, theme, debounce
│   ├── src/lib/                 API client, URL state, formatting
│   └── public/_headers          Security and caching headers for Pages
├── scripts/generate-seed.ts     Builds the D1 seed migration from shared/src/data.ts
└── .github/workflows/ci.yml     CI (typecheck, test, build) and optional deploy
```

## API

All responses use the envelope `{ "success": boolean, "data": T | null, "error": string | null }`.

| Method | Path                      | Description                                                                                                                  |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`             | Liveness check                                                                                                               |
| GET    | `/api/entries`            | List entries. Query params: `category`, `q` (≤ 80 chars), `sort` (`recent`, `oldest`, `popular`), `limit` (1–100), `offset` |
| GET    | `/api/entries/:slug`      | A single entry                                                                                                               |
| POST   | `/api/entries/:slug/vote` | Cast a vote. Requires `Content-Type: application/json`. Returns `201` if accepted, `200` if already voted today             |
| GET    | `/api/stats`              | Aggregates for the charts and globe                                                                                          |

## Getting started

**Prerequisites:** Node.js 20 or newer (22 recommended) and npm 10 or newer.

```bash
npm install

# 1. Local secret for anonymising voters (never committed)
cp worker/.dev.vars.example worker/.dev.vars
#    then replace the value with a long random string, e.g.:
#    node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

# 2. Create and seed the local D1 database
npm run db:migrate:local

# 3. Run the API (http://127.0.0.1:8787) and the site (http://localhost:5173)
npm run dev
```

In development, Vite proxies `/api` to `wrangler dev`, so no CORS setup is needed.

### Scripts

| Command                     | What it does                                                           |
| --------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`               | Run the Worker and Vite together                                       |
| `npm run typecheck`         | Type-check every workspace                                             |
| `npm test`                  | Run all tests (shared, worker, frontend)                               |
| `npm run test:coverage`     | Run the tests with a coverage report                                   |
| `npm run build`             | Production build of the frontend to `frontend/dist`                    |
| `npm run check`             | Typecheck, test and build                                              |
| `npm run db:generate-seed`  | Regenerate `worker/migrations/0002_seed.sql` after editing the dataset |
| `npm run db:migrate:local`  | Apply migrations to the local D1 database                              |
| `npm run db:migrate:remote` | Apply migrations to the production D1 database                         |

### Editing the dataset

Milestones live in `shared/src/data.ts`. After editing them:

1. Run `npm run db:generate-seed`. The seed migration is an idempotent upsert, so re-running it is safe.
2. Add the regenerated SQL as a **new** migration file (for example, `0003_update_seed.sql`). D1 records applied migrations by filename, so it will not re-apply a changed `0002`.

### Weekly update agent

`.github/workflows/weekly-update.yml` runs every Monday (02:00 UTC). Claude researches new milestones from primary sources and drafts them into `shared/src/data.ts`; its instructions are in [`docs/weekly-update-agent.md`](docs/weekly-update-agent.md).

The AI step holds a read-only token and no deploy credentials. A separate job then decides whether anything is published, using `scripts/weekly-update.ts`:

- only additions are allowed (existing entries must be untouched), at most 3 per run;
- every entry must pass `shared/src/entryRules.ts` and cite an `https` page on a domain in `scripts/source-allowlist.json`;
- each cited page is fetched again (it must load, stay on an allowed host and mention the organisation or title);
- typecheck and tests must pass.

Anything that fails a check is dropped and nothing is published. Passing entries are committed to `main` with a new migration, and CI deploys them.

- **Secret required:** `CLAUDE_CODE_OAUTH_TOKEN` (create it with `claude setup-token` and store it as a repository secret). Runs use the owner's Claude plan allowance.
- **Time limit:** updates run until `UPDATES_END_DATE` in the workflow file. After it, the workflow only opens an issue asking whether to continue. Change the date to continue, or disable the workflow to stop.
- **Trying it:** run the workflow manually from the Actions tab (`workflow_dispatch`).

## Deploying to Cloudflare

You need a Cloudflare account. Run `npx wrangler login` once.

### 1. Database

```bash
cd worker
npx wrangler d1 create atlas-db
```

Paste the returned `database_id` into `worker/wrangler.toml`, then apply the migrations:

```bash
npx wrangler d1 migrations apply DB --remote
```

### 2. API (Worker)

```bash
npx wrangler secret put VOTE_SALT        # paste a long random string
npx wrangler deploy --var ALLOWED_ORIGINS:https://<your-pages-project>.pages.dev
```

Note the Worker URL, for example `https://atlas-of-intelligence-api.<subdomain>.workers.dev`. `ALLOWED_ORIGINS` accepts a comma-separated list. Include any custom domain you use.

### 3. Frontend (Pages)

```bash
cd ..
VITE_API_BASE_URL=https://atlas-of-intelligence-api.<subdomain>.workers.dev npm run build
npx wrangler pages project create atlas-of-intelligence   # first time only
npx wrangler pages deploy frontend/dist --project-name atlas-of-intelligence
```

You can also connect the GitHub repository in the Cloudflare Pages dashboard with these settings:

- **Build command:** `npm run build`
- **Output directory:** `frontend/dist`
- **Environment variable:** `VITE_API_BASE_URL`

### Continuous deployment (GitHub Actions)

`.github/workflows/ci.yml` typechecks, tests and builds every push and pull request. To also deploy on every push to `main`, configure these settings in the repository:

| Type     | Name                    | Value                                             |
| -------- | ----------------------- | ------------------------------------------------- |
| Secret   | `CLOUDFLARE_API_TOKEN`  | Token with Workers, D1 and Pages edit permissions |
| Secret   | `CLOUDFLARE_ACCOUNT_ID` | Your account ID                                   |
| Variable | `DEPLOY_ENABLED`        | `true`                                            |
| Variable | `ALLOWED_ORIGINS`       | e.g. `https://atlas-of-intelligence.pages.dev`    |
| Variable | `VITE_API_BASE_URL`     | Your Worker URL                                   |
| Variable | `PAGES_PROJECT_NAME`    | e.g. `atlas-of-intelligence`                      |

## Security notes

- The repository contains no credentials. `VOTE_SALT` is a Wrangler secret, and `.dev.vars` and `.env*` are git-ignored.
- All SQL is parameterised, and sort orders come from a fixed whitelist.
- Every query parameter is validated with Zod at the API boundary.
- CORS is restricted to `ALLOWED_ORIGINS`. Votes require a JSON content type, which forces a CORS preflight, and an allowed `Origin`.
- Error responses never expose internal details. Unexpected errors are logged server-side with request context.
- Pages serves `nosniff`, `X-Frame-Options: DENY`, HSTS, a strict referrer policy and a restrictive permissions policy.

## Testing

Run the suite with `npm test`, or `npm run test:coverage` for a coverage report. It covers:

- **Shared:** dataset integrity, query validation, search, sorting, pagination and statistics.
- **Worker:** every route, vote deduplication, CORS and preflight, rate limiting, error masking, and SQL clause building.
- **Frontend:** the API client (including the offline fallback), URL state, formatting and chart geometry, plus component and integration tests that render the full app against an in-memory fake of the API.

The WebGL globe can't run in jsdom, so it is excluded from coverage and was verified manually in the browser.

## Content note

Entries are editorial summaries of public announcements. Dates are publication or release months, and locations are the headquarters of the organisation responsible. The atlas is illustrative, not exhaustive.

## Licence

MIT
