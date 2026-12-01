# Research studio validation

Validated locally on Windows with Node.js 24, Next.js 15.5.29, SQLite, and Microsoft Edge. Browser fixtures use a separate database. AI answers are mocked in automated tests; no live AI provider calls were made for validation.

| Check | Scope | Result |
| --- | --- | --- |
| Regression suite | Existing password/session security, tenancy, permissions, invitations, conflict handling, inventory matching, indexing, monitoring, and jobs; new domain evidence, OWASP mapping, date/count semantics, sorting, pagination, wildcard handling, multi-CVE grounding, and recent-publication cursors | **37 passed** |
| Browser suite | Eleven workflows across the studio dashboard, CVE Index, AI Assistance, native sheets, persisted themes, mobile/tablet focus, URL recovery, and refresh/offline recovery | **11 passed** |
| Dashboard workflow | Three top navigation links; ten compact domain links; newest-first feed; accessible severity chart; home logo without refresh controls and automatic revalidation; expandable score guide; index filters retained | Pass |
| Research workflow | Search, sorting, pagination, CVE panel, closing without losing the view, persistent bookmarks, multiple selected CVEs transferred to AI, and source citations | Pass |
| Combined filters and missing data | Product search plus severity; rapid clear-and-OWASP changes without resurrecting the old search; mapped CWE provenance; unscored and missing-remediation states | Pass |
| Responsive and visual checks | Dark and bright desktop layouts; all three pages at 1440, 1024, 768, 390, and 320 pixels; phone inventory; no horizontal page overflow; both theme choices persist; provider-unconfigured state; no browser runtime errors | Pass |
| Error recovery | Simulated research-service outage; working Retry; honest empty results | Pass |
| Account regression | Guest/shared inventory separation, shared reads, viewer API denial, competing revisions, conflict recovery, sign-out, and restored guest data inside the new dialog | Pass |
| Type checking | `npx tsc --noEmit` | Pass |
| Production build | `npm run build`, including Open Graph artwork and standalone asset packaging | Pass |
| Previous dependency audit (dependencies unchanged) | `npm audit --audit-level=high` | Zero reported vulnerabilities |
| Synthetic performance baseline | 10,000 in-memory SQLite records | 530 ms ingestion; 8 ms median single-asset matching across five runs; not a production capacity guarantee |
| Real publication collection | Fixed NVD publication window 2026-10-12 08:21 UTC through 2026-11-11 08:21 UTC | 19,565 records collected; publication cursor completed; historical cursor preserved; 56,565 records stored overall at verification time |
| PostgreSQL | `npm run test:postgres` | Explicitly skipped: no `TEST_DATABASE_URL` configured |

The research collection remains partial overall. The completed publication window does not imply a complete year or an exhaustive CVE catalog, and later upstream changes can alter the window. API count assertions use the collected database rather than a single visible page. Live AI quality, vendor/CWE service uptime, production scheduling, and a hosted PostgreSQL provider were not validated here. Production setup remains documented in [Workspace setup](workspaces-and-monitoring.md).

Screenshots from the browser checks are written to `test-results/research-dashboard-desktop.png` and `test-results/research-ai-mobile-dark.png`. Test output is ignored by Git. The original artwork and prompt are documented in [Research redesign notes](research-redesign.md#original-image-asset).

## Loose-end fixes

| Area | Corrected behavior | Coverage |
| --- | --- | --- |
| Index URLs | Invalid individual filters recover, valid filters remain, out-of-range pages normalize, browser history updates tools | Unit and browser regression |
| Mobile details | Dialog semantics, contained keyboard focus, inert background, scroll locking, Escape, and restored row focus | Browser regression |
| Workspace tools | URL-aware tabs, arrow/Home/End keyboard controls, linked tab panels, native modal focus containment | Browser regression |
| Inventory | Atomic saves, editable version/environment/criticality, readable import errors, unique IDs, distinct environments, explicit capacity errors | Unit and browser regression |
| Chat history | Validate stored threads, messages, and HTTP(S) citations; discard malformed threads without crashing healthy history | Unit and browser regression |
| Requests | Bound research/account/provider requests; reject obsolete responses; restore a usable retry state; persist AI rate limits across server instances | Regression suite and code review |
| CWE mappings | Indexed exact canonical identifiers, including descriptive and mixed-case weakness text; existing records backfill | Unit regression |
| CVSS and CPE | CVSS v3/v4 zero is None, v2 retains its own severity ranges, and missing metrics remain Unscored; escaped CPE separators and structured CNA version bounds survive normalization | Unit regression |
| Collection | CLI and monitoring share a renewable lease; empty successful windows persist progress; invalid counts preserve previous state | Unit regression |
| Theme | Validated preference applied before paint; unknown stored values fall back to light | Browser regression and code review |

Live AI answers remain untested; provider behavior is mocked in regression tests. The current Gemini request/response shape was checked against the [official Interactions documentation](https://aistudio.google.com/docs/interactions-overview). PostgreSQL remains an explicit local skip until a dedicated test database is supplied. Production scheduling and hosting credentials remain deployment configuration, with setup instructions in the workspace guide.

Severity normalization follows the version-specific ranges in [NVD vulnerability metrics](https://nvd.nist.gov/vuln-metrics/cvss). Existing indexed legacy severity values are corrected during classification backfill.

Post-fix runtime check: `/` and the dashboard API returned HTTP 200 against the local 58,565-record collection. The classification/CWE/legacy-severity backfill completed before restoring the review session. The production build passed again after the version-specific CVSS correction.

## Visual research studio

The selected studio direction uses top navigation, a full-width canvas, a blue viewfinder identity, a compact domain directory, briefing cards, and severity bars. The app defaults to bright for a new browser and preserves explicit bright/dark theme choices. All three primary routes share the new system, including phone layouts.

`app/studio-ui.css` defines the studio layout. `app/research-controls.css` retains shared evidence panels, form controls, native modal semantics, and accessible states. Earlier full-page stylesheets remain inactive. Inventory, accounts, source methodology, and CVE context now open in full-height native modal sheets.

The domain directory displays real category counts in compact links. Decorative connections and the central hub have been removed, bringing the research feed closer to the overview. The 12 briefing cards preserve the API's newest-modification order, including updates to older publications. Severity bars encode the real proportion of disclosures published in the past 30 days. The index's horizontal domain filter deck replaces its sidebar. AI history is a native disclosure; selecting a saved thread restores its messages and CVE context and closes the disclosure.

Visual review covers dark and bright desktop views and all three primary pages at 1440, 1024, 768, 390, and 320 pixels, plus the phone inventory sheet. Screenshots are stored under `output/research-studio/`. The 37 regression tests retain the existing security, data, classification, and shared-workspace coverage. Browser checks also cover header tools without draft loss, both persisted themes, tablet/mobile details, filters, comparisons, history restoration, refresh validation, and account conflicts. AI responses remain mocked; no live provider quality or PostgreSQL deployment is claimed.

## Dashboard efficiency

The API sends compact previews and avoids removed dashboard queries. Local warm request time fell from 609 ms to 117 ms; the uncompressed response fell from 42,507 to 7,500 bytes against the same 62,565-record collection. Unchanged responses return HTTP 304 without a body. These development measurements are documented in [Dashboard efficiency](dashboard-efficiency.md), with screenshots and raw measurements under `output/dashboard-efficiency/`.

Latest studio verification: 37 regression tests passed and all 11 browser workflows passed in one full run. Type checking passed. Screenshots for both themes and responsive layouts are saved under `output/research-studio/`.

Production build and standalone asset packaging passed for the studio, including the matching share card. The development preview was restored on port 3000 and returned HTTP 200.


## Typography and layout refinement

The interface now uses the locally served Manrope variable font, with heavier headings and larger secondary labels. The font source and license are recorded in `public/fonts/`. Cool neutral surfaces and cobalt accents replace the previous indigo palette, while both stored theme choices remain supported. The brand is a home link with no refresh icon or refresh handler; the dashboard still automatically checks its feed every minute. Explicit collection refresh remains in the CVE Index.

Manual browser review confirmed that Manrope loads successfully, the header has no refresh control, and the logo links home on all three primary routes. Both desktop themes and widths of 1440, 1024, 768, 390, and 320 pixels passed overflow checks, including the mobile inventory sheet, with no browser runtime errors. Current previews are saved under `output/typography-refresh/`. Type checking passed.

Browser regression for this refinement covered all eleven workflows: ten passed in the full run, and the adjusted dashboard timing check passed on a targeted rerun. The held-response fixture now releases within the existing 45-second service timeout while still checking that reconnect events cannot duplicate an in-flight refresh. No application timeout change was needed.

Production build and standalone packaging passed for the typography refinement, including the local font asset.
