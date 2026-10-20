# VulnScope

A Next.js vulnerability publication backed by records from the National Vulnerability Database (NVD). Its editorial interface separates the daily briefing, searchable CVE index, analytics, AI research desk, and source/configuration notes into individual pages.

## Sections

- `/` — Editorial lead story, current severity ledger, and recent disclosures.
- `/inventory` — Store product/vendor versions in this browser, import/export inventory JSON, and compare against configurations in the current NVD result page. Exact or in-range matches are distinguished from possible matches when version data is incomplete; results are leads, not proof of exposure.
- The briefing includes a browser-local remediation queue with monitor, investigate, mitigate, and resolved states, plus owners, due dates, and notes. Its priority heuristic considers CVSS (up to 60 points), CISA KEV (+30), overdue dates (+10), due dates within seven days (+5), and matched critical/high asset importance (+10/+6), capped at 100. Priority bands are urgent (75+), elevated (50–74), and routine (under 50); this score does not assess organizational exposure.
- `/search` — Search NVD records by keyword or CVE ID, filter by severity and CWE, and inspect affected versions and citations. Results are ordered newest-published first within the selected 7-, 30-, or 90-day window.
- The search page can save filters, manually check for new matches, and show local in-app alerts. The first check establishes a baseline; later checks compare the first result page. Exports download the current CVE result page as CSV/JSON and the remediation queue as CSV/JSON.
- NVD record change history stores locally observed differences in severity/CVSS, descriptions, and affected configurations for records loaded in this browser. History starts after the first observation; it is not a complete upstream audit log.
- `/analytics` — Severity, vendor, and weakness summaries for the current result page.
- `/assistant` — Ask Claude or Gemini questions grounded in NVD records.
- `/settings` — Review sources, provider readiness, and server-side key configuration.
- `/privacy` and `/terms` — Current data-handling disclosures and usage limitations. Set operator-specific details and obtain legal review before launch.

## Application architecture

The project is organized into MVVM layers:

```text
app/
  api/                 Next.js HTTP/controller adapters
  views/               React view(s)
  */page.tsx           Thin route entry points
lib/
  models/              Domain types, presentation rules, and state contracts
  viewmodels/          React hooks coordinating view state and commands
  services/            NVD, API, assistant, and browser-storage operations
```

The page routes pass route identity and URL state into `app/views/workspace-view.tsx`. The `lib/viewmodels/` hooks supply state and commands; `lib/models/` defines the CVE/workspace domain and view contracts; and `lib/services/` isolates data access and browser persistence. Files under `app/api/` are Next.js-required HTTP adapters and delegate reusable data access to the service/domain layers.

Inventory, remediation queue, saved searches/alerts, and observed CVE history are stored in the current browser's `localStorage`; they are not uploaded, shared between browsers, or backed up by an account. Import/export the inventory or export the queue to move data. Saved-search checks are on demand and can be subject to NVD rate limits.

The visual system is intentionally type-led, using system font fallbacks to avoid render-blocking third-party font downloads. It does not depend on stock photography or image assets, so there are no content images requiring alt text.

No third-party analytics or tracking script is installed. A privacy/storage notice explains that functional features use browser local storage and that assistant prompts are sent to the configured provider. The design leaves room for a future opt-in analytics integration without enabling it now.

## Run locally

Requirements: Node.js 20 or newer.

```sh
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. NVD data works without a key, though NVD applies stricter rate limits to unauthenticated requests. Add an NVD API key to `.env.local` to increase the limit. If the upstream feed is temporarily unavailable, the app automatically shifts into an offline preview mode using a curated sample dataset so the dashboard still renders and can be demoed. For Gemini, create an API key in [Google AI Studio](https://aistudio.google.com/app/apikey), set `GEMINI_API_KEY` in `.env.local`, and restart the development server. Gemini is the primary research provider; if the selected model is unavailable or overloaded, the configured Gemini fallback model is tried first, then Claude if `ANTHROPIC_API_KEY` is configured. Claude is used on its own only when no Gemini key is configured. Gemini offers a free usage tier subject to Google's current model, region, and quota limits. API keys are read only by server routes; do not expose them with a `NEXT_PUBLIC_` prefix.

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `NVD_API_KEY` | No | Authenticated NVD API access and higher rate limits |
| `ANTHROPIC_API_KEY` | No | Enables Claude as a fallback if Gemini is unavailable, or primary if Gemini is not configured |
| `ANTHROPIC_MODEL` | No | Anthropic Messages API model; defaults to `claude-haiku-4-5` |
| `GEMINI_API_KEY` | Recommended for AI | Enables Gemini as the preferred provider |
| `GEMINI_MODEL` | No | Primary Gemini model; defaults to `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODEL` | No | Model tried if the primary returns unavailable or temporarily overloaded; defaults to `gemini-3.5-flash` |
| `NEXT_PUBLIC_SITE_URL` | Before launch | Canonical public HTTPS URL used for metadata and sitemap links |
| `SITE_OPERATOR_NAME` | Before launch | Legal operator name shown in privacy/terms pages |
| `PRIVACY_CONTACT_EMAIL` | Before launch | Monitored privacy/legal contact |
| `TERMS_JURISDICTION` | Before launch | Governing jurisdiction displayed in terms |

The CVE API limits results to 20 per page and supports 7-, 30-, and 90-day publication windows for keyword searches. The index is coordinated by `lib/viewmodels/use-cve-index-view-model.ts`, typed in `lib/models/cve-index.ts`, and retrieves data through `lib/services/cve-index-service.ts`. Results present the most recently published records first; subsequent pages continue toward older records in the selected window. An exact CVE ID searches the complete NVD catalog, regardless of the selected publication window. Responses are cached for five minutes. Upstream NVD rate limits and availability still apply. Detail pages link to the canonical NVD record; only NVD-provided fields are presented as facts.

The assistant retrieves up to five relevant CVEs (or the exact CVE ID in the question) from NVD on the server before sending that context to Gemini by default, or Claude if Gemini is unavailable and Claude is configured. Answers are instructed to separate NVD evidence from general guidance and include clickable citations to consulted NVD records. It does not answer from fabricated/local sample records. Verify remediation with vendor advisories; AI output can be inaccurate.

Assistant submissions have a hidden honeypot and a per-process limit of five requests per ten minutes per forwarded client address. For multi-instance production, enable equivalent distributed rate limiting at the trusted ingress/WAF; configure the reverse proxy to set `X-Forwarded-Proto` and `X-Forwarded-For` rather than passing client-supplied forwarding headers through.

Before deploying publicly, set the four launch-required identity/URL variables above. Metadata and legal pages are generated during the build, so provide all four values in the build environment (or as Docker build arguments below), not only at runtime. A production build rejects missing or invalid legal identity and site URL values. Use a trusted HTTPS-terminating load balancer, configure provider/API credentials in the host's secret manager, and complete a jurisdiction-specific review of the legal pages. The application redirects production HTTP traffic to HTTPS and emits HSTS/security headers; the ingress must supply accurate forwarded-protocol headers.

## Production checks

```sh
npm run lint
npm run build
npm start
```

## AWS deployment

The included Dockerfile builds a standalone Next.js server suitable for Amazon ECS/Fargate, AWS App Runner, or another container host. Build and push the image to Amazon ECR, then configure the service to listen on port 3000. Inject `NVD_API_KEY` and whichever AI provider keys/models you use at runtime from AWS Secrets Manager or Systems Manager Parameter Store; do not bake secrets into the image or build arguments. The public URL and legal identity details are embedded in generated pages at image-build time; these are public values, not credentials. Place the service behind HTTPS and configure health checks against `/`.

Example container build:

```sh
docker build --build-arg NEXT_PUBLIC_SITE_URL=https://your-domain.example --build-arg SITE_OPERATOR_NAME="Your legal entity" --build-arg PRIVACY_CONTACT_EMAIL=privacy@your-domain.example --build-arg TERMS_JURISDICTION="Your jurisdiction" -t vulnscope .
docker run --rm -p 3000:3000 --env-file .env.local vulnscope
```

## API

- `GET /api/cves?q=&severity=&cweId=&days=30&startIndex=0` — validated, normalized NVD records, newest-published first.
- `POST /api/assistant` with `{"question":"..."}` — NVD-contextual answer from Claude or Gemini; returns source CVE IDs and the provider used.

External upstream calls are made server-side. The assistant endpoint requires a valid Gemini or Anthropic API key; the CVE endpoint remains available without credentials, subject to NVD's public limits. Gemini's free usage tier is controlled by Google and may have quotas or eligibility restrictions.
