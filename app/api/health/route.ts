import { getDatabase } from "@/lib/server/database";
import { json } from "@/lib/server/security";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET() {
  try { const db = await getDatabase(); await db.query("SELECT 1 AS ready"); return json({ status: "ready", timestamp: new Date().toISOString(), database: db.kind }); }
  catch { return json({ status: "unavailable", timestamp: new Date().toISOString() }, 503); }
}
