# Feature validation — November 4, 2026

Environment: Windows, Node.js 24.15.0, Next.js 15.5.29, SQLite. Browser flows use Microsoft Edge, an isolated test database, and mocked live-feed responses. AI requests are mocked; no paid provider calls were made during validation.

| ID | Case | Expected result | Result |
| --- | --- | --- | --- |
| U01 | Advisory URL validation | Only exact approved HTTPS hosts; no credentials, IP literals, or alternate ports | Pass |
| U02 | Advisory address filtering | Reject private, loopback, metadata, reserved, and IPv6 destinations | Pass |
| U03 | Advisory retrieval and extraction | Only tagged approved references; strip executable markup; tolerate unavailable pages | Pass |
| U04 | Assistant context and citations | Retrieved NVD evidence reaches the mocked provider; rejected records and evidence boundaries are explicit | Pass |
| U05 | Version ordering | Numeric segments, prereleases, and build metadata compare correctly; unsupported syntax remains uncertain | Pass |
| U06 | Version boundaries | Inclusive/exclusive and exact/inclusive text ranges behave correctly | Pass |
| U07 | Inventory certainty | Distinguish version matches, potential matches, out-of-range versions, and rejected CVEs | Pass |
| U08 | NVD normalization | Retain structured boundaries and vendor advisory tags | Pass |
| U09 | Password hashing | Unique salts; correct password accepted; incorrect password rejected | Pass |
| U10 | Origin checks and throttling | Reject cross-origin mutations; permit matching localhost host aliases; enforce rate limits | Pass |
| U11 | Tenant isolation and invitations | Enforce membership, email binding, one-use tokens, and owner/editor/viewer roles | Pass |
| U12 | Revision conflicts and rollback | Preserve the latest document and roll back failed transactions | Pass |
| U13 | Workspace API authorization | Require authentication; deny viewer mutations; accept authorized comments | Pass |
| U14 | Persistent indexing | Idempotent ingestion, changed-record observations, indexed inventory matching | Pass |
| U15 | Monitoring | Quiet first baseline; one new notification per changed/new match; daily history persisted | Pass |
| U16 | NVD pagination | Resume the stored offset without skipping a page | Pass |
| U17 | Account lifecycle | Reject weak registration; sign in; change password; invalidate earlier sessions | Pass |
| U18 | Job authentication and lease | Reject missing/incorrect cron credentials and suppress overlapping worker cycles | Pass |
| U19 | Expiry and document validation | Reject expired invitations, duplicate identifiers, and mismatched cached records | Pass |
| B01 | Guest and carousel flow | Inventory creation, arrow-key and trackpad navigation, seventh Workspace page, no mobile overflow | Pass |
| B02 | Account and team browser flow | Separate guest/shared data, cross-context shared reads, viewer controls/API denial, conflict recovery after reload, guest restoration on logout | Pass |
| P01 | Synthetic index benchmark | Index 10,000 CVEs and return the expected 100 matches within the regression budget | Pass: 317 ms ingestion; 6 ms median single-asset match across five runs |
| C01 | Type checking | `npm run lint` completes | Pass |
| C02 | Production compilation | `npm run build`, static generation, and standalone asset copy complete | Pass |
| C03 | Dependency audit | `npm audit --audit-level=high` reports no vulnerabilities | Pass: zero reported |
| O01 | Local readiness and real NVD collection | Health endpoint ready; resumable index collection succeeds | Pass: SQLite ready; two cycles collected 2,000 records, initial cursor still incomplete |
| O02 | Production standalone runtime | Start the built server with an isolated durable SQLite test store; health, guest session, and Workspace endpoints return HTTP 200 | Pass |
| PG01 | PostgreSQL integration | Schema initialization, transactions, revision conflicts, indexing, monitoring | Skipped locally: no `TEST_DATABASE_URL`; dedicated CI service configured, CI not run here |

The benchmark is an in-memory synthetic baseline, not a production capacity test. The public index is partial. Live AI answer quality, production database connectivity, Vercel scheduling, TLS, and production traffic behavior were not validated against a deployed account. SQLite fixtures are not evidence that a specific hosted PostgreSQL provider works.

Local development and monitoring were started with `npm run dev` and `npm run worker`. The development server selected port 3001 because port 3000 was occupied. Production setup and operational limits are documented in [Workspace and monitoring setup](workspaces-and-monitoring.md).
