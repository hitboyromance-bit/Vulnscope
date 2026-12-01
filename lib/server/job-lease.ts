import { randomUUID } from "node:crypto";
import { getDatabase } from "@/lib/server/database";

/** CLI collection and scheduled monitoring share this renewable database lock. */
export async function acquireJobLease(key: string) {
  const database = await getDatabase(); const owner = randomUUID(); const lifetime = 10 * 60000;
  const rows = await database.query("INSERT INTO job_leases(key,owner,expires_at) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET owner=excluded.owner,expires_at=excluded.expires_at WHERE job_leases.expires_at<$4 RETURNING owner", [key, owner, new Date(Date.now() + lifetime).toISOString(), new Date().toISOString()]);
  if (!rows.length) return null;
  let renewal = Promise.resolve();
  const timer = setInterval(() => {
    renewal = renewal.then(async () => { await database.query("UPDATE job_leases SET expires_at=$1 WHERE key=$2 AND owner=$3", [new Date(Date.now() + lifetime).toISOString(), key, owner]); }).catch(() => { console.error("Could not renew collection lease."); });
  }, 60000);
  timer.unref();
  return { release: async () => { clearInterval(timer); await renewal; await database.query("DELETE FROM job_leases WHERE key=$1 AND owner=$2", [key, owner]); } };
}
