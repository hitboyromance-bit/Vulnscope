import { timingSafeEqual } from "node:crypto";
import { api, HttpError, json } from "@/lib/server/security";
import { runMonitoringCycle } from "@/lib/server/monitoring";
export const runtime = "nodejs"; export const dynamic = "force-dynamic"; export const maxDuration = 300;
async function handle(request: Request) { return api(async () => {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) throw new HttpError(503, "Configure a CRON_SECRET of at least 32 characters before enabling scheduled jobs.");
  const expected = Buffer.from(`Bearer ${secret}`); const actual = Buffer.from(request.headers.get("authorization") || "");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpError(401, "Invalid job credentials.");
  return json(await runMonitoringCycle());
}); }
export const GET = handle; export const POST = handle;
