# Dashboard efficiency - November 14, 2026

Measured against the same local collection of **62,565 NVD records**, using the running Next.js development server. Each measurement includes the HTTP request and reading its response. Six consecutive requests were made; the first was excluded from the median to avoid development compilation and startup effects.

| Measurement | Before | After |
| --- | ---: | ---: |
| Median warm dashboard API request | 609 ms | 117 ms |
| Uncompressed JSON response | 42,507 bytes | 7,500 bytes |
| Visible latest records | 12 | 12 |
| Unused record lists downloaded | 2 | 0 |
| Unchanged conditional refresh body | Full JSON | 0 bytes, HTTP 304 |

The measured warm request is approximately 81% faster and the JSON is approximately 82% smaller. These are local development measurements, not production capacity or page-load guarantees. Raw measurements are saved as `output/dashboard-efficiency/before.json` and `after.json`.

## Changes

- Build domain counts, severity counts, and the publication total from one grouped query instead of separate scans. Stop querying the removed publication and observation lists.
- Look up classification IDs before reading source JSON. Use covering publication, stable modification-order, and observation-time indexes. Collection metadata uses indexed count/min/max subqueries.
- Send only the fields used by the dashboard's 12 rows, with a 400-character description preview and the first affected product. Full source descriptions, configurations, and references remain in storage and in the CVE detail workflow.
- Revalidate the snapshot with an ETag. The browser retains the current data for HTTP 304 responses and recoverable errors; the server still checks current database state on each request.
- Skip automatic requests while hidden, offline, or already loading. Recheck when the tab becomes visible or connectivity returns. Clean up timers and abort abandoned requests.
- Avoid automatic prefetching of every individual record and contextual AI link. Keep the existing direct links and three-page workflow.
- Display modification times and the last successful feed check. Keep the desktop risk spectrum beside the feed while scrolling, with an expandable CVSS guide.

The dashboard still reads a partial NVD collection. Polling does not perform upstream ingestion; collection refresh remains in the CVE Index and the monitoring worker.

## Verification

The 37 regression tests cover aggregate correctness, inclusion of older publications in the update feed, compact previews, unchanged-response validation, immediate ETag changes after ingestion, preserved full descriptions, and existing research/security behavior. Visual review covers all three primary pages at 1440, 1024, 768, 390, and 320 pixels, plus dark mode. Screenshots are saved under `output/dashboard-efficiency/`.

All 11 browser workflows were verified: ten passed in the full run, and the new polling/recovery workflow passed in a targeted rerun after accounting for React development Strict Mode during initial loading. The production build and standalone packaging also passed.
