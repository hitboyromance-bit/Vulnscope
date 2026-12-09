import { z } from "zod";
import { correctLegacySeverity, type CveRecord } from "@/lib/models/cve";
import { CLASSIFICATION_VERSION, domains, enrichRecord, type CatalogScope, type ResearchDashboard, type ResearchFilters, type ResearchRecord, type ResearchResults } from "@/lib/models/research";
import { subcategories, subcategoriesFor, subcategoryFor, type SubcategoryId } from "@/lib/models/research-subcategories";
import { getDatabase } from "@/lib/server/database";
import { indexMetadata, ingestRecords } from "@/lib/server/cve-index";
import { storeClassifications } from "@/lib/server/research-classification";
import { HttpError } from "@/lib/server/security";
import { nvdHeaders } from "@/lib/services/nvd-service";
import { normalizeCve } from "@/lib/models/cve";

const filtersSchema = z.object({ q: z.string().trim().max(120).default(""), domain: z.enum(["all", ...domains.map((d) => d.id)]).default("all"), subcategory: z.enum(["", ...subcategories.map(({ id }) => id)]).default(""), severity: z.enum(["all", "Critical", "High", "Medium", "Low", "None", "Unknown", "critical-high"]).default("all"), days: z.enum(["7", "30", "365"]).default("30"), sort: z.enum(["newest", "modified", "severity"]).default("newest"), basis: z.enum(["published", "modified"]).default("published"), page: z.coerce.number().int().min(1).max(100000).default(1), cwe: z.string().regex(/^(?:CWE-\d+)?$/).max(20).default(""), owasp: z.enum(["", "a01"]).default("") });
export function parseResearchFilters(params: URLSearchParams): ResearchFilters {
  const checked = filtersSchema.safeParse(Object.fromEntries(params));
  if (!checked.success) throw new HttpError(400, "Choose a valid period, domain, subcategory, severity, sort order, and page.");
  const filters = checked.data;
  const category = subcategoryFor(filters.subcategory);
  if (category && filters.domain !== category.domain && filters.domain !== "all") throw new HttpError(400, "Choose a subcategory that belongs to the selected domain.");
  return category ? { ...filters, domain: category.domain } : filters;
}
let pendingBackfill: Promise<void> | undefined;
export async function ensureClassifications() {
  pendingBackfill ??= (async () => {
    const database = await getDatabase();
    let afterId = "";
    while (true) {
      const records = await database.transaction(async (sql) => {
        // Lock source rows while backfilling so concurrent ingestion cannot replace their classification with older data.
        const lock = database.kind === "postgresql" ? " FOR UPDATE OF c" : "";
        const rows = await sql.query<{ data: string }>(`SELECT c.data FROM cve_index c WHERE c.id>$2 AND NOT EXISTS (SELECT 1 FROM cve_classifications d WHERE d.cve_id=c.id AND d.rule_version>=$1) ORDER BY c.id LIMIT 500${lock}`, [CLASSIFICATION_VERSION, afterId]);
        const batch = rows.map((row) => JSON.parse(row.data) as CveRecord);
        await storeClassifications(sql, batch);
        return batch;
      });
      if (!records.length) break;
      afterId = records[records.length - 1].id;
      const corrections = records.flatMap((record) => { const corrected = correctLegacySeverity(record); return corrected === record ? [] : [corrected]; });
      if (corrections.length) await ingestRecords(corrections);
    }
  })().finally(() => { pendingBackfill = undefined; });
  return pendingBackfill;
}
export async function catalogScope(): Promise<CatalogScope> {
  const meta = await indexMetadata();
  const [sync] = await (await getDatabase()).query<{ value: string }>("SELECT value FROM job_state WHERE key='nvd_last_success'");
  return { count: meta.count, lastSync: sync?.value || null, lastObserved: meta.lastObserved, coverage: meta.coverage };
}
const joined = "FROM cve_index c JOIN cve_classifications d ON c.id=d.cve_id";
const categoryGroups = `SELECT s.subcategory AS id,COUNT(*) AS count ${joined} JOIN cve_subcategories s ON s.cve_id=c.id`;
type CategoryGroup = { id: SubcategoryId; count: string | number };
const categoryCounts = (rows: CategoryGroup[]) => rows.map(({ id, count }) => ({ id, count: Number(count) }));
function where(filters: ResearchFilters, now: Date, includeDomain = true) {
  const params: unknown[] = [];
  const parameter = (value: unknown) => { params.push(value); return `$${params.length}`; };
  // NVD dates are UTC. Store/query the common ISO prefix so legacy values without Z compare consistently.
  const cutoff = new Date(now.getTime() - Number(filters.days) * 86400000).toISOString().slice(0, 23);
  const clauses = [`c.${filters.basis === "modified" ? "modified" : "published"}>=${parameter(cutoff)}`, `c.${filters.basis === "modified" ? "modified" : "published"}<=${parameter(now.toISOString())}`];
  if (includeDomain && filters.domain !== "all") clauses.push(`d.primary_domain=${parameter(filters.domain)}`);
  if (includeDomain && filters.subcategory) clauses.push(`EXISTS (SELECT 1 FROM cve_subcategories s WHERE s.cve_id=c.id AND s.subcategory=${parameter(filters.subcategory)})`);
  if (filters.severity === "critical-high") clauses.push("c.severity IN ('Critical','High')");
  else if (filters.severity !== "all") clauses.push(`c.severity=${parameter(filters.severity)}`);
  for (const token of filters.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10)) clauses.push(`c.search_text LIKE ${parameter(`%${token.replace(/[!%_]/g, (s) => "!" + s)}%`)} ESCAPE '!'`);
  if (filters.cwe) clauses.push(`EXISTS (SELECT 1 FROM cve_weaknesses w WHERE w.cve_id=c.id AND w.cwe_id=${parameter(filters.cwe)})`);
  if (filters.owasp === "a01") clauses.push("d.access_control=1");
  return { sql: "WHERE " + clauses.join(" AND "), params };
}
export async function researchResults(filters: ResearchFilters, now = new Date()): Promise<ResearchResults> {
  await ensureClassifications(); const database = await getDatabase(); const filter = where(filters, now);
  const [count] = await database.query<{ count: string | number }>(`SELECT COUNT(*) AS count ${joined} ${filter.sql}`, filter.params);
  const total = Number(count.count); const pageSize = 20; const page = Math.min(filters.page, Math.max(1, Math.ceil(total / pageSize)));
  const order = filters.sort === "modified" ? "c.modified DESC,c.id DESC" : filters.sort === "severity" ? "CASE WHEN c.score IS NULL THEN 1 ELSE 0 END,c.score DESC,c.published DESC,c.id DESC" : "c.published DESC,c.id DESC";
  const rows = await database.query<{ data: string }>(`SELECT c.data ${joined} ${filter.sql} ORDER BY ${order} LIMIT $${filter.params.length + 1} OFFSET $${filter.params.length + 2}`, [...filter.params, pageSize, (page - 1) * pageSize]);
  const domainFilter = where(filters, now, false);
  const categoryFilter = { sql: `${domainFilter.sql} AND d.primary_domain=$${domainFilter.params.length + 1}`, params: [...domainFilter.params, filters.domain] };
  const [counts, categories, scope] = await Promise.all([
    database.query<{ id: string; count: string | number }>(`SELECT d.primary_domain AS id,COUNT(*) AS count ${joined} ${domainFilter.sql} GROUP BY d.primary_domain`, domainFilter.params),
    subcategoriesFor(filters.domain).length ? database.query<CategoryGroup>(`${categoryGroups} ${categoryFilter.sql} GROUP BY s.subcategory ORDER BY s.subcategory`, categoryFilter.params) : [],
    catalogScope(),
  ]);
  const bySubcategory = categoryCounts(categories);
  return { records: rows.map((r) => enrichRecord(JSON.parse(r.data))), total, page, pageSize, domains: counts.map((d) => ({ id: d.id, count: Number(d.count) })), subcategories: bySubcategory, webCategories: filters.domain === "web" ? bySubcategory : [], scope };
}
export async function researchDashboard(days: string, now = new Date()): Promise<ResearchDashboard> {
  await ensureClassifications(); const database = await getDatabase(); const cutoff = new Date(now.getTime() - Number(days) * 86400000).toISOString().slice(0, 23); const end = now.toISOString();
  const [groups, latest, scope, categories] = await Promise.all([
    database.query<{ domain: string; severity: string; count: string | number }>(`SELECT d.primary_domain AS domain,c.severity,COUNT(*) AS count ${joined} WHERE c.published>=$1 AND c.published<=$2 GROUP BY d.primary_domain,c.severity ORDER BY d.primary_domain,c.severity`, [cutoff, end]),
    database.query<{ data: string }>("SELECT data FROM cve_index WHERE modified<=$1 ORDER BY modified DESC,id DESC LIMIT 12", [end]),
    catalogScope(),
    database.query<CategoryGroup>(`${categoryGroups} WHERE c.published>=$1 AND c.published<=$2 GROUP BY s.subcategory ORDER BY s.subcategory`, [cutoff, end]),
  ]);
  const domainCounts = new Map<string, number>(); const severityCounts = new Map<string, number>(); let published = 0;
  for (const group of groups) {
    const count = Number(group.count); published += count;
    domainCounts.set(group.domain, (domainCounts.get(group.domain) || 0) + count);
    severityCounts.set(group.severity, (severityCounts.get(group.severity) || 0) + count);
  }
  const bySubcategory = categoryCounts(categories);
  return {
    summary: { published }, domains: [...domainCounts].map(([id, count]) => ({ id, count })), subcategories: bySubcategory, webCategories: bySubcategory.filter(({ id }) => subcategoryFor(id)?.domain === "web"), severities: [...severityCounts].map(([severity, count]) => ({ severity, count })),
    latest: latest.map((row) => {
      const record = JSON.parse(row.data) as CveRecord;
      return { id: record.id, description: record.description.length > 400 ? record.description.slice(0, 400) + "…" : record.description, products: record.products.slice(0, 1), severity: record.severity, score: record.score, published: record.published, lastModified: record.lastModified, knownExploited: record.knownExploited };
    }), scope, days,
  };
}
export async function researchRecord(id: string): Promise<ResearchRecord> {
  if (id.length > 40 || !/^CVE-\d{4}-\d{4,}$/i.test(id)) throw new HttpError(400, "Enter a valid CVE identifier.");
  const normalized = id.toUpperCase();
  const [stored] = await (await getDatabase()).query<{ data: string }>("SELECT data FROM cve_index WHERE id=$1", [normalized]);
  if (stored) return enrichRecord(correctLegacySeverity(JSON.parse(stored.data)));
  const response = await fetch(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(normalized)}`, { headers: nvdHeaders(), next: { revalidate: 300 }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new HttpError(response.status === 429 ? 429 : 502, response.status === 429 ? "NVD rate limit reached. Wait a moment and retry." : "NVD could not retrieve this CVE. Please retry.");
  const payload = await response.json(); const value = payload.vulnerabilities?.[0]?.cve;
  if (!value) throw new HttpError(404, "This CVE is not available in NVD. Check its identifier or consult the CVE Program record.");
  const record = normalizeCve(value); await ingestRecords([record]); return enrichRecord(record);
}
