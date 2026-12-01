import { existsSync } from "node:fs";
import { closeDatabase } from "../lib/server/database";
import { synchronizeRecentNvd } from "../lib/server/cve-index";
import { acquireJobLease } from "../lib/server/job-lease";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
async function main() {
  try {
    const lease = await acquireJobLease("monitor");
    if (!lease) { console.log(JSON.stringify({ event: "recent_publications_skipped", reason: "Another collection worker is running." })); return; }
    try { const result = await synchronizeRecentNvd(30, 5); console.log(JSON.stringify({ event: "recent_publications_collected", ...result }, null, 2)); }
    finally { await lease.release(); }
  }
  catch (error) { console.error(JSON.stringify({ event: "recent_publications_failed", message: error instanceof Error ? error.message : "Collection failed" })); process.exitCode = 1; }
  finally { await closeDatabase(); }
}
void main();
