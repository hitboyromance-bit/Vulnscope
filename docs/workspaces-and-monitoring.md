# Accounts, teams, indexing, and monitoring

The research interface has three main pages. Account, team, monitoring, and inventory controls are available in the Workspace tools dialog; `/workspace` redirects to that dialog. Guest browsing remains available. No production database or deployment has been provisioned by these changes.

## Local setup

Use Node.js 24 (minimum 22.13). Keep your existing `.env.local`; copy only missing settings from `.env.example`. Never overwrite existing provider keys with the example file.

```sh
npm install
npm run dev
```

Open `/workspace` to create an account. Development registration is enabled by default. The server creates `.data/vulnoscope.sqlite` automatically; this directory is ignored by Git and Docker. SQLite persists across local restarts. Back it up using SQLite's backup facilities or while all application and worker processes are stopped; copying only the main file while WAL writes are active is insufficient.

Inventory, triage/watchlists, remediation notes, and saved searches synchronize to the selected workspace. Saves run approximately once per second; other devices poll every 15 seconds. Each save uses a revision check. Conflicts keep your local edits and offer export and explicit reload. Pending edits are recovered after a browser reload. A shared browser profile can access these recovery copies: clear site data when finished on a shared device.

Guest data stays separate. Signing in does not import it automatically. Use **Import browser data into this workspace** when you intend to share it; this merges by identifier and keeps existing shared entries on identifier collisions. Signing out restores the guest copy. Exports remain available from inventory and triage; conflict exports contain the entire shared document.

Owners create email-bound invitation links, manage roles, and configure monitoring. Share the private link with the invited collaborator yourself. Registration can use an invitation when public registration is disabled. The invited person signs in with the exact email and accepts the invitation on `/workspace`. Links expire after seven days and work once. Email ownership is not independently verified; protect the invitation link and verify collaborators before granting access. There is no email delivery or self-service password reset integration. Signed-in users can change passwords; all other sessions are invalidated. Account recovery and deletion requests currently go to the operator.

| Role | Read shared data | Edit inventory, triage, searches | Post comments | Manage team and monitoring |
| --- | --- | --- | --- | --- |
| Owner | Yes | Yes | Yes | Yes |
| Editor | Yes | Yes | Yes | No |
| Viewer | Yes | No | No | No |

The server checks membership on every request. Knowing a workspace UUID does not grant access. Passwords use salted scrypt hashes; seven-day session tokens are stored as hashes. Production cookies are Secure, HttpOnly, SameSite=Lax, and host-only. Mutations require the same Origin. Set an accurate `NEXT_PUBLIC_SITE_URL` and trusted proxy forwarding headers.

## Collect CVEs and run monitoring

```sh
npm run index:sync
npm run worker
```

The first command runs one collection/monitoring cycle. The second keeps a worker running, defaulting to a 15-minute cycle. Use a separate terminal from the web server. Stop with Ctrl+C. `WORKER_INTERVAL_MINUTES` controls worker cadence; `INDEX_PAGES_PER_CYCLE` accepts 1–5 pages. Each page requests up to 1,000 NVD records. NVD rate limits and availability still apply.

Collection initially uses a 30-day **last modified** window (`INDEX_INITIAL_DAYS`, 1–120). It saves a cursor after every page, resumes incomplete windows, then collects later modification windows with a small overlap. Records are upserted by CVE identifier; changes create observations. This builds a partial index, not an exhaustive mirror of the NVD catalog. The live CVE Index still searches NVD directly and retains its independent publication filters.

**Check indexed CVEs** on Inventory compares submitted assets with the stored configurations, beyond the currently displayed live page. Numeric/prerelease version comparisons prefer structured inclusive/exclusive NVD boundaries. Unsupported vendor version syntax or missing bounds stays uncertain. Product similarity is reported as a potential match. Configuration combinations such as platform prerequisites are not fully evaluated; verify leads against NVD and vendor guidance.

Resource bounds: up to 100 assets per indexed check, 2,000 candidates per product, 5,000 distinct candidates overall, and 500 returned matches. Saved-search monitoring considers up to 200 indexed candidates per search before applying its publication/CWE filters. A check can therefore omit matches. The interface identifies inventory truncation, and monitoring records its limited coverage; no matches or notifications never proves safety.

Enable monitoring on `/workspace`, choose a minimum severity and interval, and keep the worker running. The first check records a quiet baseline. Subsequent new/changed indexed inventory or saved-search matches create **in-app notifications**, with per-user read state and duplicate suppression. Interval settings are minimum spacing: actual checks depend on worker/cron cadence. A check against unchanged evidence is quiet. **Check indexed data now** checks cached index data; it does not fetch the entire NVD catalog.

Signals displays daily index totals, critical totals, known exploitation totals, and indexed observations. Workspace displays daily asset/match/open/resolved totals, team comments, and recent activity. Collection growth can increase totals without implying a rise in new vulnerabilities. History starts with actual observations. The worker retains activity, notifications, CVE observations, job runs, and daily snapshots for 90 days; application documents/comments remain until removed. Expired sessions and rate buckets are cleaned by the worker.

## PostgreSQL setup for Vercel

1. In Vercel, open the project's Storage/Marketplace area and connect a PostgreSQL provider, or provision PostgreSQL separately. Use separate production and preview databases or branches; preview builds must not share production account data. See [Vercel Storage](https://vercel.com/docs/storage).
2. Obtain the provider's **pooled PostgreSQL connection string** with TLS enabled. Set it as the server-only `DATABASE_URL` environment variable. Keep any `sslmode` and certificate options recommended by the provider. If an integration supplies a differently named variable, map its value to `DATABASE_URL`. Never prefix this secret with `NEXT_PUBLIC_`.
3. Set the Vercel Node runtime to 24.x. Set the existing site URL/operator/privacy email/jurisdiction build variables and provider credentials. Use the actual public HTTPS origin in `NEXT_PUBLIC_SITE_URL`; preview must use its own origin or leave it unset so requests validate against their incoming origin. The database schema initializes on first access, under a PostgreSQL advisory lock. The database role needs schema/table/index creation rights during initialization.
4. Set `REGISTRATION_ENABLED=true` temporarily, deploy, and create the first owner on `/workspace`. Set it to `false` and redeploy when you want invitation-only registration. Use a preview-specific registration policy. Account email addresses are not independently verified.
5. Generate a random cron secret locally: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Save it as server-only `CRON_SECRET` in Vercel, then redeploy. Never commit it.
6. `vercel.json` schedules `/api/jobs` once daily at 06:00 UTC. Vercel cron supplies `Authorization: Bearer <CRON_SECRET>`; the route rejects missing/incorrect credentials. Scheduling starts only after deployment. Check your hosting plan's limits before increasing frequency. See [Vercel Cron setup](https://vercel.com/docs/cron-jobs/quickstart).
7. Verify `/api/health` returns ready and PostgreSQL, then check `/workspace` for completed worker runs, index collection progress, and snapshots. Use a protected invocation of `/api/jobs` for initial collection if needed. Requests resume pagination. Each scheduled cycle collects up to one 1,000-record publication page plus the configured historical modification pages and can fall behind upstream changes; notifications then reflect stale collected coverage. For ongoing use, run the worker against the same database on a durable host or configure a supported more frequent cron cadence. Confirm the cursor catches up before relying on timely monitoring.

Do not enable `ALLOW_PERSISTENT_SQLITE` on Vercel. Its application filesystem is not a durable shared account store. PostgreSQL connection and schema behavior have a dedicated integration test, run in CI; validate against your chosen provider before launch. No production provider connection is included in the repository.

For a durable single-host container, SQLite is available only with `ALLOW_PERSISTENT_SQLITE=true`, a writable `DATABASE_PATH` on a mounted persistent volume, and backups. PostgreSQL is the simpler option for multiple application instances. The Docker runtime uses Node 24 and runs as a non-root user; volume permissions must permit that user to write.

## Advisory evidence and operations

The research desk fetches up to two NVD references tagged **Vendor Advisory**, only from an exact official-host allowlist (extend with server-side `ADVISORY_ALLOWED_HOSTS`). HTTPS only, public IPv4 DNS validation, pinned connection addresses, rejected redirects, size limits, and timeouts constrain retrieval. Failed, dynamic, or unsupported pages are omitted honestly. Supplied excerpts are untrusted evidence; the assistant is instructed to separate NVD facts, cited vendor evidence, and general guidance. A citation records which excerpt was retrieved, not independent verification of generated claims. Private workspace data is not automatically included in AI prompts.

`GET /api/health` checks database reachability and returns only readiness, timestamp, and backend kind. It does not test NVD/provider availability. Monitor it with your hosting health check. Owners can inspect recent job status and record counts in Workspace. Structured logs contain operational events and request identifiers; workspace API failures omit SQL, tokens, and document contents. Failed NVD collection marks a run degraded while cached-data monitoring continues. A database lease prevents overlapping worker cycles. At larger scale, partition workspace jobs, move indexing into a queue, and use a dedicated search engine; the current worker processes workspaces sequentially.

## Validation commands

```sh
npm run lint
npm test
npm run test:performance
npm run test:e2e
npm run build
npm audit --audit-level=high
```

Browser tests use port 3100, an isolated SQLite database, Edge on Windows/Chromium on Linux, and mocked live feed data. They do not call AI providers. On Linux install the test browser with `npx playwright install --with-deps chromium`. For a dedicated PostgreSQL test server set `TEST_DATABASE_URL` and run `npm run test:postgres`; without it the test is explicitly skipped. The test creates and drops its own randomly named schema. CI provisions a disposable PostgreSQL service and runs that integration test. Performance measurements use synthetic in-memory SQLite data, not a production load guarantee.

Collection commands share a renewable database lease, including `index:recent`, to avoid overlapping cursor updates. Vercel collection routes allow up to 300 seconds; keep Fluid Compute enabled and verify the host accepts that duration. See [Vercel duration configuration](https://vercel.com/docs/functions/configuring-functions/duration). A daily schedule still cannot guarantee timely coverage.
