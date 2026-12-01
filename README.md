# VulnoScope

A cybersecurity vulnerability research workspace built with Next.js, React, and TypeScript. Connect NVD records, canonical CVE identifiers, MITRE weakness definitions, OWASP risk context, and evidence-grounded AI research in a responsive light/dark interface.

The visual research studio uses top navigation, a spacious full-width canvas, a compact domain directory, briefing cards, and a severity profile. The CVE Index has horizontal domain filters, AI research has expandable conversation history, and workspace tools open in a full-height sheet. Locally served Manrope typography improves readability. Bright and dark themes are available and remembered.

## Three pages, one research workflow

| Page | What it does |
| --- | --- |
| **Dashboard** `/` | Ten computing domains, latest NVD modifications ordered newest first, a severity spectrum and score guide, saved bookmarks, and collection freshness. The logo links home; the feed checks every minute while visible and online. Unchanged refreshes reuse the current snapshot. |
| **CVE Index** `/search` | Domain library, text search, 7-day/30-day/one-year filters, severity, sorting, pagination, an in-place detail panel, bookmarking, and multi-CVE selection for AI comparison. |
| **AI Assistance** `/assistant` | Up to five attached CVEs, suggested research tasks, conversation history, source citations, and recoverable provider errors. |

Dashboard cards and domain/severity breakdowns open a filtered index. CVE details preserve that view when closed. **Ask AI about this CVE** transfers the record to AI Assistance; checkboxes allow comparisons across multiple records. Search and index state are represented in URL parameters.

**Workspace tools** retains the existing accounts, team permissions, shared documents, inventory matching, comments, activity, monitoring, and notifications. Open it with the account and inventory controls in the header. Existing `/workspace`, `/inventory`, `/analytics`, and `/settings` URLs redirect to the relevant dialog or dashboard. Privacy and terms remain utility documents. There are exactly three main navigation entries.

The original Signal Lens illustration is saved in `public/images/signal-lens.png`. It was created with the built-in image generator for this project. The full prompt and source methodology are documented in [Research redesign notes](docs/research-redesign.md). Previous stock-photo assets are retained for compatibility but are not used by the new main interface.

## Run locally

Use **Node.js 24**, or at least 22.13 for the built-in SQLite API.

```powershell
npm install
# Only if .env.local does not exist:
Copy-Item .env.example .env.local
npm run dev
```

Open the Local URL printed by Next.js, normally http://localhost:3000. Keep existing `.env.local` credentials; copy only missing variables from the example file. SQLite initializes automatically in `.data/vulnoscope.sqlite`. This directory and environment files are excluded from Git and Docker build contexts.

Populate and update the public index in a separate terminal:

```powershell
npm run index:recent
npm run index:sync
npm run worker
```

`index:recent` prioritizes up to five pages of recent publications, newest first, and resumes its own cursor on subsequent runs. `index:sync` runs a bounded cycle of recent publications, historical modifications, and monitoring. `worker` keeps collection and enabled workspace checks running, defaulting to 15-minute cycles. Stop it with Ctrl+C. NVD works without a key, subject to stricter upstream limits. Adding `NVD_API_KEY` increases the available request allowance. **Refresh** runs a bounded, rate-limited cycle; the interface continues to identify partial coverage.

## Counts, dates, and classification

Dashboard totals query the entire **collected index**, including records beyond the displayed table page. They are not claimed to be global CVE catalog totals. Newly published, severity, and domain summaries use publication date. Recently updated records use modification date, including older CVEs modified within the selected period. Date basis is visible in the index and can be changed independently of sorting.

Collection initially covers a configurable last-modified window and grows through resumable NVD pagination. A one-year filter does not guarantee a complete year of collected records. Coverage, current cursor progress, and the last successful collection time are shown honestly. History cannot reconstruct changes that preceded local observation. Exact CVE detail lookup can retrieve an uncollected record directly from NVD; a lookup outside the current period does not silently change the current index filters.

Computing domains are **VulnoScope classifications**, not CVE, CWE, or OWASP categories. Rules prioritize vulnerable affected components, retain secondary tags, and leave insufficient evidence Unclassified. Counts use one primary domain per CVE to avoid double-counting. Details explain the evidence behind each assignment.

The OWASP filter covers **A01:2025 Broken Access Control**, using its exact published CWE mappings. It does not infer exploitability or assign a score. MITRE CWE definitions and vendor evidence are fetched on demand and retain their source links. Missing scores, applicability, scoring source, remediation, or attack scenarios are labeled explicitly. Hypothetical examples must be identified as **Illustrative scenario**.

CVSS v3/v4 scores of **0.0** are displayed as **None**, separately from **Unscored** records that have no score. Legacy CVSS v2 uses its own scale (0.0–3.9 Low, 4.0–6.9 Medium, 7.0–10.0 High). CWE filtering uses exact, normalized identifiers, including identifiers followed by descriptive source text.

## Configuration

| Variable | Purpose |
| --- | --- |
| `NVD_API_KEY` | Optional server-side NVD key. |
| `GEMINI_API_KEY` | Preferred AI provider credential. |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Existing primary/fallback Gemini model configuration. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Claude credential and optional model; used when Gemini is absent or unavailable. |
| `DATABASE_URL` | PostgreSQL connection string; required for production on Vercel. |
| `DATABASE_PATH` | SQLite development path; defaults to `.data/vulnoscope.sqlite`. |
| `REGISTRATION_ENABLED` | Enabled by default in development; production defaults to invitation-only. |
| `CRON_SECRET` | Random secret of at least 32 characters for `/api/jobs`. |
| `INDEX_INITIAL_DAYS` | Initial modified-date collection window, 1–120 days. |
| `WORKER_INTERVAL_MINUTES`, `INDEX_PAGES_PER_CYCLE` | Worker cadence and bounded page count. |
| `ADVISORY_ALLOWED_HOSTS` | Optional additional exact official vendor hosts for advisory retrieval. |
| `NEXT_PUBLIC_SITE_URL` | Canonical public HTTPS origin, provided at production build time. |
| `SITE_OPERATOR_NAME`, `PRIVACY_CONTACT_EMAIL`, `TERMS_JURISDICTION` | Production legal-page identity and contact details, provided at build time. |

Provider keys and database/cron credentials are server-only. Never prefix them with `NEXT_PUBLIC_`. The AI configuration indicator confirms credentials are present; actual availability is checked when a research request is made. AI output can be inaccurate even when it cites a source.

## Persistence and permissions

Guest inventory and bookmarks remain in browser storage. Signing in opens a separate shared workspace; importing guest data is explicit. Owners manage team membership and monitoring, editors change shared data, and viewers read it. The server enforces membership for each request and revision checks prevent silent overwrites. Conflict exports preserve pending edits. Sign-out restores the guest document.

Bookmarks reuse the existing watchlist and synchronize in signed-in workspaces. Appearance and conversation history remain browser-local. Conversations are scoped to the active workspace. AI requests include the current question, at most six short prior turns, and up to five public CVEs. Inventory and private team notes are not included automatically. Questions you type may themselves contain sensitive information, so use appropriate judgment.

See [Accounts, PostgreSQL, and monitoring setup](docs/workspaces-and-monitoring.md) for invitation behavior, account recovery limitations, storage, backups, retention, and scheduled in-app alerts. Notifications require a running worker or configured cron. A daily job can fall behind NVD changes; configure an appropriate collection cadence before relying on timeliness.

## Verification

```powershell
npm run lint
npm test
npm run test:e2e
npm run test:performance
npm run build
npm audit --audit-level=high
```

Browser checks use port 3100 and an isolated SQLite fixture dataset. Windows uses installed Edge; Linux uses Chromium (`npx playwright install --with-deps chromium`). Mocked AI responses are confined to tests. The application does not silently substitute simulated answers or demonstration CVEs for unavailable live services.

To validate PostgreSQL, set `TEST_DATABASE_URL` for a disposable test database and run `npm run test:postgres`. It creates and drops its own temporary schema; without a connection the check is explicitly skipped. The CI workflow includes a dedicated PostgreSQL service. Synthetic performance results are regression baselines rather than production capacity guarantees.

Current results and the loose-end checklist are recorded in [Research validation](docs/research-validation.md).

## Deployment

For Vercel, import this GitHub repository using the Next.js preset and Node 24.x. Set build-time site/legal values, connect PostgreSQL through `DATABASE_URL`, and configure provider and cron secrets on the host. Never use SQLite on an ephemeral Vercel filesystem. The included `vercel.json` schedules a daily job; see the [production setup instructions](docs/workspaces-and-monitoring.md#postgresql-setup-for-vercel) for its limits and faster collection options.

The Dockerfile builds a non-root Node 24 standalone server suitable for a durable host or AWS container service. Inject secrets at runtime. Provide public site/legal values as build arguments. Use PostgreSQL for multiple instances, or explicitly configured persistent SQLite storage on a durable single host. Readiness is available at `/api/health`; it verifies database reachability rather than NVD or AI availability.

## Code map

- `app/research/` — shared navigation, dashboard, index, details, AI, and utility dialogs.
- `app/studio-ui.css` and `app/research-controls.css` — active studio design and shared research controls.
- `lib/models/research.ts` — domains, evidence-based classification, OWASP mapping, and research contracts.
- `lib/server/research-service.ts` — aggregate queries, search, sorting, pagination, and exact CVE retrieval.
- `lib/server/research-classification.ts` — stored classifications and ingestion integration.
- `lib/server/weaknesses.ts`, `advisories.ts` — authoritative enrichment with source provenance.
- `app/api/research/` — validated research endpoints and bounded refresh actions.
- Existing account, synchronization, collector, and monitoring modules remain under `lib/server/` and `app/api/`.

Dashboard optimization measurements and behavior: [Dashboard efficiency](docs/dashboard-efficiency.md).
