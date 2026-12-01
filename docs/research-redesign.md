# VulnoScope research workspace

The main interface has three pages: Dashboard (`/`), CVE Index (`/search`), and AI Assistance (`/assistant`). Existing account, team, inventory, monitoring, comments, and notification services are retained in the Workspace tools dialog. Legacy inventory, workspace, analytics, and settings URLs redirect to the corresponding tool or dashboard. Legal pages remain separate utility documents.

## Design

The selected **Visual research studio** direction replaces the sidebar layout with top navigation, a full-width canvas, larger typography, and locally served Manrope typography. Bright uses cool neutral surfaces and cobalt accents; dark uses deep navy surfaces with pale blue accents. A stored theme choice remains valid, and a new browser defaults to bright.

The dashboard uses compact domain directory links with real collection counts, keeping the latest updates near the overview. The directory adapts from five columns to three and then two on phones. The logo is a home link with no refresh control; automatic feed polling remains active. The newest modified records appear in briefing cards, ordered exactly as returned by the API. Severity bars encode each category's share of the 30-day published total, with text counts, percentages, filter links, and an expandable score guide.

The CVE Index has a horizontal domain filter deck and a full-width register. Desktop details sit beside results; at 1100 pixels and below they use the existing keyboard-contained modal. AI Assistance uses a full-width canvas, a source-workflow graphic, and native expandable conversation history. Selecting a saved conversation closes history and restores the conversation. Inventory, account, source, and CVE context tools use full-height native modal sheets. Legal pages share the same studio typography.

Active styles are `app/studio-ui.css` and `app/research-controls.css`. The latter contains shared research controls and form behavior; previous full-page stylesheets remain inactive source history. The studio favicon is a blue viewfinder. Original image provenance remains documented below, with the image retained in the matching share card. Native reduced-motion preferences are honored.

Theme preferences use `vulnoscope.research-theme`. Existing inventory and watchlist keys are retained. Bookmarks use the existing watchlist and therefore participate in signed-in workspace synchronization. Conversations are browser-local, scoped to the current workspace, and limited to 20 threads with 60 stored messages per thread. Requests include at most six prior turns and five attached public CVEs. Inventories and private team notes are not automatically included in AI context.

## Data and source boundaries

- **NVD** supplies records, descriptions, dates, status, CVSS, CWE identifiers, CPE applicability, CISA fields when present, and reference links.
- **CVE Program** links identify the canonical CVE record. They do not supply a computing domain classification.
- **MITRE CWE** definitions are retrieved through the official API, with a daily server cache, on explicit detail enrichment or an AI research request. The original source remains available when the API is unavailable.
- **OWASP A01:2025** associations use the exact published list of 40 mapped CWEs. The interface explains the matching identifier and links to the category. No mapping is inferred from severity or the mere presence of the words “access control.”
- **Vendor evidence** comes from the existing approved-reference retrieval service. Excerpts retain original URLs and retrieval timestamps. Missing guidance is shown explicitly. No observed exploit or patch is invented.

Primary sources: [OWASP A01:2025](https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/), [CVE Program](https://www.cve.org/), [CVE record format](https://github.com/CVEProject/cve-schema), [MITRE CWE](https://cwe.mitre.org/), [CWE API quick start](https://github.com/CWE-CAPEC/REST-API-wg/blob/main/Quick%20Start.md), and [NVD developer documentation](https://nvd.nist.gov/developers/vulnerabilities).

## Aggregation and classification

Dashboard domain and severity counts query every record published in the past 30 days, independently of the visible table. The latest-update feed returns the 12 most recently modified collected records, including older publications, ordered by modification date and CVE ID descending. It checks the stored collection every 60 seconds while visible and when returning to the tab. Existing rows stay visible during refreshes and recoverable failures. ETag revalidation avoids downloading unchanged snapshots, and automatic polling skips offline or in-flight requests. The dashboard API sends compact previews; full source records load in the CVE Index when opened. Polling reads the collection; ingestion remains the responsibility of the existing collector. The CVE Index retains 7-day, 30-day, and 365-day filters and explicit collection refresh. Dashboard bookmarks include all saved records, with the first five shown.

Computing domains are VulnoScope classifications. Versioned rules prioritize affected configurations marked vulnerable, then configurations with unspecified applicability, then product names when no configurations exist. Named component evidence outranks description-only inference. Platform prerequisites marked non-vulnerable do not override the vulnerable component. Uncertain records remain Unclassified. Each record has one primary domain plus optional secondary tags; aggregation uses the primary domain so overall totals are not double-counted. The detail panel exposes the assignment evidence and basis.

Classification rows are stored separately from the source JSON, backfilled for existing records, and updated during ingestion. SQL queries perform filtered counts, stable sorting, and pagination. Query values are parameterized, search wildcards are escaped, and filters are bounded and validated. NVD exact-ID retrieval has a five-minute server cache. The existing resumable collector, monitoring lease, and rate limits remain active.

The stored collection is partial. A one-year filter does not mean a complete year of NVD records has been collected. Counts and index results identify their scope. Last successful sync uses an explicit successful-collection timestamp; last observed modification is not presented as a successful network sync. Run the worker to expand and update the collection.

## Original image asset

Saved master: `public/images/signal-lens.png` (1536 × 1024). The original display asset, `public/images/signal-lens.webp`, is a 116,384-byte WebP transcode with the original dimensions and composition retained. Created with the built-in image generation tool, then copied into this repository and compressed for web delivery. It is an illustration, not a visualization of vulnerability metrics or a third-party photograph.

Final generation prompt:

> Use case: stylized-concept. Asset type: original hero illustration for VulnoScope, a professional cybersecurity vulnerability research workspace. Create a refined cinematic 3D still life: a large precision glass optical lens suspended within concentric graphite metal rings, revealing one vivid amber thread among an intricate web of thin teal fiberoptic paths. The idea is finding meaningful vulnerability signals in complex data. Original sophisticated scientific art direction, believable glass refraction, brushed dark metal, fine restrained cyan luminescence, a few amber highlights, deep midnight navy studio background. Wide horizontal composition, subject occupies right half, left half stays quiet dark navy negative space for website headline overlay. Minimal, elegant, tactile, striking, no people, no hooded hackers, no padlock icon, no shield icon, no binary digits, no readable text, no logos, no watermark. Landscape aspect ratio about 3:2 or 16:9. High visual quality suitable for a real production app.

Performance measurements and verification for the dashboard are recorded in [Dashboard efficiency](dashboard-efficiency.md).
