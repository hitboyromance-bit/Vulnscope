import { z } from "zod";
import { assetSchema } from "@/lib/models/cloud-workspace";
import { api, HttpError, json, rateLimit, readBody, sameOrigin } from "@/lib/server/security";
import { indexMetadata, matchIndexedInventory, publicHistory, searchIndex } from "@/lib/server/cve-index";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
export async function GET(request: Request, context: Context) { return api(async () => {
  const { action } = await context.params;
  if (action === "status") return json(await indexMetadata());
  if (action === "history") return json(await publicHistory());
  if (action === "search") { const q = new URL(request.url).searchParams.get("q") || ""; return json({ records: await searchIndex(q), index: await indexMetadata() }); }
  throw new HttpError(404, "Not found.");
}); }
export async function POST(request: Request, context: Context) { return api(async () => {
  sameOrigin(request); if ((await context.params).action !== "matches") throw new HttpError(404, "Not found.");
  await rateLimit(`index-match:${request.headers.get("x-forwarded-for") || "local"}`, 20, 60);
  const body = await readBody(request, z.object({ assets: z.array(assetSchema).max(500) }));
  return json(await matchIndexedInventory(body.assets));
}); }
