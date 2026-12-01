import { z } from "zod";
import { NextResponse } from "next/server";
import { api, digest, HttpError, json, rateLimit, sameOrigin } from "@/lib/server/security";
import { catalogScope, parseResearchFilters, researchDashboard, researchRecord, researchResults } from "@/lib/server/research-service";
import { runMonitoringCycle } from "@/lib/server/monitoring";
import { retrieveAdvisories } from "@/lib/server/advisories";
import { retrieveWeaknesses } from "@/lib/server/weaknesses";
export const runtime = "nodejs"; export const dynamic = "force-dynamic"; export const maxDuration = 300;
type Context = { params: Promise<{ path?: string[] }> };
const evidenceCache = new Map<string, { expires: number; value: unknown }>();
export async function GET(request: Request, context: Context) { return api(async () => {
  const [resource, id] = (await context.params).path || [];
  const filters = parseResearchFilters(new URL(request.url).searchParams);
  if (resource === "dashboard") {
    const data = await researchDashboard(filters.days); const etag = `"${digest(JSON.stringify(data))}"`;
    const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
    if (request.headers.get("if-none-match")?.split(",").some((value) => value.trim() === "*" || value.trim().replace(/^W\//, "") === etag)) return new NextResponse(null, { status: 304, headers });
    const response = json(data); Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value)); return response;
  }
  if (!resource || resource === "index" || resource === "catalog") return json(await researchResults(filters));
  if (resource === "record" && id) return json(await researchRecord(id));
  if (resource === "scope") return json(await catalogScope());
  throw new HttpError(404, "Research resource not found.");
}); }
export async function POST(request: Request, context: Context) { return api(async () => {
  sameOrigin(request); const [resource, id] = (await context.params).path || [];
  const address = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  if (resource === "sync") { await rateLimit(`research-sync:${address}`, 2, 60); return json(await runMonitoringCycle()); }
  if (resource === "evidence" && id && z.string().regex(/^CVE-\d{4}-\d{4,}$/i).safeParse(id).success) {
    await rateLimit(`research-evidence:${address}`, 20, 60);
    const key = id.toUpperCase();
    const cached = evidenceCache.get(key); if (!new URL(request.url).searchParams.has("refresh") && cached && cached.expires > Date.now()) return json(cached.value);
    const record = await researchRecord(id);
    const [advisories, weaknesses] = await Promise.all([
      retrieveAdvisories([record]),
      retrieveWeaknesses([record]),
    ]);
    const value = { advisories, weaknesses, retrievedAt: new Date().toISOString() };
    if (evidenceCache.size >= 100) evidenceCache.delete(evidenceCache.keys().next().value!);
    evidenceCache.set(key, { expires: Date.now() + 1800000, value }); return json(value);
  }
  throw new HttpError(404, "Research resource not found.");
}); }
