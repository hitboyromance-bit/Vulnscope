import test, { after } from "node:test";
import assert from "node:assert/strict";
import { classifyRecord, accessControlMappings, browserResearchFilters, domains } from "../lib/models/research";
import { acquireJobLease } from "../lib/server/job-lease";
import { digest } from "../lib/server/security";
import { closeDatabase, getDatabase } from "../lib/server/database";
import { ingestRecords, synchronizeRecentNvd } from "../lib/server/cve-index";
import { parseResearchFilters, researchDashboard, researchResults } from "../lib/server/research-service";
import { cve } from "./fixtures";
import { GET as researchGet } from "../app/api/research/[[...path]]/route";
process.env.DATABASE_PATH = ":memory:"; delete process.env.DATABASE_URL;
after(closeDatabase);
const now = new Date("2026-11-11T12:00:00.000Z");
test("computing domains use affected components and keep uncertain records unclassified", () => {
  const examples = [["web", "WordPress"], ["networking", "Cisco IOS XE"], ["os", "Linux kernel"], ["databases", "PostgreSQL"], ["embedded", "FreeRTOS"], ["cloud", "Kubernetes"], ["mobile", "Android"], ["hardware", "Intel processor"], ["libraries", "OpenSSL"], ["unclassified", "Unknown Widget"]];
  for (const [domain, product] of examples) { const record = cve(undefined, { products: [product], description: "An insufficiently described issue.", affectedConfigurations: [{ product: "Vendor / " + product, versions: "Unknown", vulnerable: true }] }); assert.equal(classifyRecord(record).primary, domain, product); }
  const record = cve(undefined, { products: ["Ubuntu", "WordPress"], affectedConfigurations: [{ product: "Vendor / WordPress", versions: "unknown", vulnerable: true }, { product: "Canonical / Ubuntu", versions: "unknown", vulnerable: false }] });
  assert.equal(classifyRecord(record).primary, "web"); assert.ok(!classifyRecord(record).secondary.includes("os"));
});
test("operating system CPE fallback uses vulnerable products and leaves mixed types unclassified", () => {
  const operatingSystem = { product: "IBM / AIX", versions: "Unknown", vulnerable: true, criteria: "cpe:2.3:o:ibm:aix:*:*:*:*:*:*:*:*" };
  const application = { product: "Acme / Widget", versions: "Unknown", vulnerable: true, criteria: "cpe:2.3:a:acme:widget:*:*:*:*:*:*:*:*" };
  const record = cve(undefined, { description: "An insufficiently described issue.", products: [] });

  const classified = classifyRecord({ ...record, affectedConfigurations: [operatingSystem, { ...application, vulnerable: false }] });
  assert.equal(classified.primary, "os");
  assert.equal(classified.basis, "affected component");
  assert.equal(classifyRecord({ ...record, affectedConfigurations: [operatingSystem, application] }).primary, "unclassified");
  assert.equal(classifyRecord({ ...record, affectedConfigurations: [{ ...operatingSystem, vulnerable: false }] }).primary, "unclassified");
});
test("OWASP mappings follow the exact A01:2025 CWE set", () => {
  assert.deepEqual(accessControlMappings(cve(undefined, { weaknesses: ["CWE-862", "CWE-918", "CWE-79", "CWE-862"] })), ["CWE-862", "CWE-918"]);
  assert.deepEqual(accessControlMappings(cve(undefined, { description: "An access control problem", weaknesses: [] })), []);
});
test("research filter parsing rejects invalid periods, domains, and page numbers", () => {
  assert.equal(parseResearchFilters(new URLSearchParams()).days, "30");
  for (const query of ["days=90", "domain=made-up", "page=-1", "severity=malicious", "q=" + "x".repeat(121)]) assert.throws(() => parseResearchFilters(new URLSearchParams(query)));
});
test("dashboard aggregates all pages and separates publication from modification periods", async () => {
  const records = Array.from({ length: 45 }, (_, i) => cve(`CVE-2026-${30000 + i}`, { published: new Date(now.getTime() - (i < 30 ? 3 : 60) * 86400000).toISOString(), lastModified: new Date(now.getTime() - 2 * 86400000).toISOString(), products: ["WordPress"], affectedConfigurations: [{ product: "Vendor / WordPress", versions: "Unknown", vulnerable: true }], severity: i % 2 ? "Critical" : "Unknown", score: i % 2 ? 9.8 : null, weaknesses: i % 3 ? ["CWE-79"] : ["CWE-862"] }));
  await ingestRecords(records);
  const dashboard = await researchDashboard("30", now);
  assert.equal(dashboard.summary.published, 30);
  assert.equal(dashboard.severities.find((row) => row.severity === "Critical")?.count, 15); assert.equal(dashboard.severities.find((row) => row.severity === "Unknown")?.count, 15);
  assert.equal((await researchResults(parseResearchFilters(new URLSearchParams("basis=modified")), now)).total, 45);
  assert.equal(dashboard.domains.reduce((sum, d) => sum + d.count, 0), 30); assert.equal(dashboard.severities.reduce((sum, s) => sum + s.count, 0), 30);
  assert.equal(dashboard.latest.length, 12);
  assert.deepEqual(dashboard.latest.map((record) => record.id), [...records].sort((a, b) => b.lastModified.localeCompare(a.lastModified) || b.id.localeCompare(a.id)).slice(0, 12).map((record) => record.id));
  assert.ok(dashboard.latest.some((record) => Date.parse(record.published) < now.getTime() - 30 * 86400000), "The latest-update feed includes older publications that were recently modified.");
  assert.equal((await researchDashboard("365", now)).summary.published, 45);
});

test("dashboard sends compact previews, revalidates unchanged content, and exposes changes immediately", async () => {
  const record = cve("CVE-2026-99990", { published: new Date().toISOString(), lastModified: new Date().toISOString(), description: "Long source description. ".repeat(500), products: ["UnknownWidgetA", "UnknownWidgetB"], affectedConfigurations: [] });
  await ingestRecords([record]);
  const context = { params: Promise.resolve({ path: ["dashboard"] }) };
  const address = "http://localhost/api/research/dashboard?days=30";
  const first = await researchGet(new Request(address), context); assert.equal(first.status, 200);
  const etag = first.headers.get("etag"); assert.ok(etag);
  const data = await first.json(); const preview = data.latest.find((item: { id: string }) => item.id === record.id);
  assert.ok(preview.description.length <= 401); assert.equal(preview.products.length, 1);
  assert.equal(preview.references, undefined); assert.equal(preview.affectedConfigurations, undefined);
  assert.equal(data.recent, undefined); assert.equal(data.updated, undefined);
  const unchanged = await researchGet(new Request(address, { headers: { "If-None-Match": etag } }), context);
  assert.equal(unchanged.status, 304); assert.equal(await unchanged.text(), "");
  await ingestRecords([{ ...record, severity: "Critical", score: 9.8 }]);
  const changed = await researchGet(new Request(address, { headers: { "If-None-Match": etag } }), context);
  assert.equal(changed.status, 200); assert.notEqual(changed.headers.get("etag"), etag);
  const [stored] = await (await getDatabase()).query<{ data: string }>("SELECT data FROM cve_index WHERE id=$1", [record.id]);
  assert.equal(JSON.parse(stored.data).description, record.description, "Full evidence remains available in record storage.");
});
test("index filtering, highest-severity sorting, pagination, and modified-date basis remain consistent", async () => {
  const filters = parseResearchFilters(new URLSearchParams("days=30&domain=web&sort=severity&page=2"));
  const result = await researchResults(filters, now); assert.equal(result.total, 30); assert.equal(result.page, 2); assert.equal(result.records.length, 10);
  const pageOne = await researchResults({ ...filters, page: 1 }, now); assert.equal(pageOne.records[0].severity, "Critical");
  assert.equal((await researchResults({ ...filters, severity: "Unknown", page: 1 }, now)).total, 15);
  assert.equal((await researchResults({ ...filters, basis: "modified", page: 1 }, now)).total, 45);
  assert.equal((await researchResults({ ...filters, owasp: "a01", page: 1 }, now)).total, 10);
  assert.equal((await researchResults({ ...filters, q: "CVE-2026-30001", page: 1 }, now)).total, 1);
  assert.equal((await researchResults({ ...filters, domain: "unclassified", page: 1 }, now)).total, 0);
  assert.equal((await researchResults({ ...filters, q: "%", page: 1 }, now)).total, 0);
  assert.equal(domains.length, 10);
});
test("recent-publication collection starts at the newest page and resumes without changing the historical cursor", async () => {
  const originalFetch = globalThis.fetch; const originalKey = process.env.NVD_API_KEY; process.env.NVD_API_KEY = "test-only-key";
  const database = await getDatabase(); const historical = JSON.stringify({ offset: 123, total: 456 });
  await database.query("INSERT INTO job_state(key,value) VALUES('nvd_sync',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [historical]);
  const offsets: number[] = [];
  globalThis.fetch = async (input) => { const url = new URL(String(input)); if (!url.searchParams.has("startIndex")) return Response.json({ totalResults: 1001 }); const start = Number(url.searchParams.get("startIndex")); const count = Number(url.searchParams.get("resultsPerPage")); offsets.push(start); return Response.json({ vulnerabilities: Array.from({ length: count }, (_, i) => ({ cve: { id: `CVE-2026-${100000 + start + i}`, published: "2026-11-10T00:00:00.000", lastModified: "2026-11-10T00:00:00.000" } })) }); };
  try { const first = await synchronizeRecentNvd(); assert.equal(first.remaining, 1); assert.equal(first.updated, 1000); const last = await synchronizeRecentNvd(); assert.equal(last.complete, true); assert.deepEqual(offsets, [1, 0]); assert.equal((await database.query<{ value: string }>("SELECT value FROM job_state WHERE key='nvd_sync'"))[0].value, historical); }
  finally { globalThis.fetch = originalFetch; if (originalKey === undefined) delete process.env.NVD_API_KEY; else process.env.NVD_API_KEY = originalKey; }
});

test("browser filter recovery validates each field without discarding valid filters", () => {
  assert.equal(browserResearchFilters(new URLSearchParams()).owasp, "");
  const recovered = browserResearchFilters(new URLSearchParams("q=widget&days=90&severity=High&domain=invalid&page=1.5&cwe=cwe-79"));
  assert.equal(recovered.q, "widget"); assert.equal(recovered.days, "30"); assert.equal(recovered.severity, "High"); assert.equal(recovered.domain, "all"); assert.equal(recovered.page, 1); assert.equal(recovered.cwe, "CWE-79");
});

test("CWE filtering is exact, case-insensitive, and backfills legacy classifications", async () => {
  const record = cve("CVE-2026-77771", { published: now.toISOString(), weaknesses: ["cwe-79: Improper Neutralization", "CWE-862 (Missing Authorization)"] });
  await ingestRecords([record]); const database = await getDatabase();
  await database.query("DELETE FROM cve_weaknesses WHERE cve_id=$1", [record.id]);
  await database.query("UPDATE cve_classifications SET rule_version=1 WHERE cve_id=$1", [record.id]);
  const filters = parseResearchFilters(new URLSearchParams("q=CVE-2026-77771&cwe=CWE-79"));
  assert.equal((await researchResults(filters, now)).total, 1);
  assert.equal((await researchResults({ ...filters, cwe: "CWE-7" }, now)).total, 0);
  assert.equal((await researchResults({ ...filters, owasp: "a01" }, now)).total, 1);
});

test("legacy CVSS zero records are scored None and excluded from unscored counts", async () => {
  const legacy = cve("CVE-2026-77772", { published: now.toISOString(), score: 0, severity: "Unknown" });
  await ingestRecords([legacy]);
  const database = await getDatabase();
  await database.query("UPDATE cve_index SET data=$1,signature=$2,severity='Unknown' WHERE id=$3", [JSON.stringify(legacy), digest(JSON.stringify(legacy)), legacy.id]);
  await database.query("UPDATE cve_classifications SET rule_version=1 WHERE cve_id=$1", [legacy.id]);
  const filters = parseResearchFilters(new URLSearchParams("q=CVE-2026-77772&severity=None"));
  const result = await researchResults(filters, now); assert.equal(result.total, 1); assert.equal(result.records[0].severity, "None");
  assert.equal((await researchResults({ ...filters, severity: "Unknown" }, now)).total, 0);
  const v2 = cve("CVE-2026-77773", { published: now.toISOString(), cvssVersion: "2.0", score: 9.8, severity: "Critical" });
  await ingestRecords([v2]);
  await database.query("UPDATE cve_index SET data=$1,signature=$2,severity='Critical' WHERE id=$3", [JSON.stringify(v2), digest(JSON.stringify(v2)), v2.id]);
  await database.query("UPDATE cve_classifications SET rule_version=1 WHERE cve_id=$1", [v2.id]);
  const corrected = await researchResults({ ...filters, q: v2.id, severity: "High" }, now); assert.equal(corrected.total, 1); assert.equal(corrected.records[0].severity, "High");
});

test("collection leases exclude overlapping collectors and cannot release another owner's lock", async () => {
  const first = await acquireJobLease("lease-test"); assert.ok(first);
  assert.equal(await acquireJobLease("lease-test"), null);
  await (await getDatabase()).query("UPDATE job_leases SET expires_at=$1 WHERE key='lease-test'", ["2000-01-01T00:00:00.000Z"]);
  const next = await acquireJobLease("lease-test"); assert.ok(next);
  await first.release(); assert.equal(await acquireJobLease("lease-test"), null);
  await next.release(); const last = await acquireJobLease("lease-test"); assert.ok(last); await last.release();
});

test("an empty publication window records successful progress and invalid counts do not", async () => {
  const fetchOriginal = globalThis.fetch; const database = await getDatabase();
  await database.query("DELETE FROM job_state WHERE key='publication_sync'");
  globalThis.fetch = async () => Response.json({ totalResults: 0 });
  try {
    const result = await synchronizeRecentNvd(); assert.equal(result.complete, true);
    const [row] = await database.query<{ value: string }>("SELECT value FROM job_state WHERE key='publication_sync'"); assert.equal(JSON.parse(row.value).complete, true);
    globalThis.fetch = async () => Response.json({ totalResults: -1 });
    await assert.rejects(synchronizeRecentNvd(), /Invalid NVD publication count/);
    assert.equal((await database.query<{ value: string }>("SELECT value FROM job_state WHERE key='publication_sync'"))[0].value, row.value);
  } finally { globalThis.fetch = fetchOriginal; }
});
