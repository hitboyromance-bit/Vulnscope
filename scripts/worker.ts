import { existsSync } from "node:fs";
import { runMonitoringCycle } from "../lib/server/monitoring";
import { closeDatabase } from "../lib/server/database";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
let stopping = false; let wake: (() => void) | undefined;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { stopping = true; wake?.(); });
async function main() {
  do {
    try { const result = await runMonitoringCycle({ pages: Math.max(1, Math.min(5, Number(process.env.INDEX_PAGES_PER_CYCLE) || 1)) }); console.log(JSON.stringify({ event: "worker_cycle", ...result })); if ("degraded" in result && result.degraded && process.argv.includes("--once")) process.exitCode = 1; }
    catch (error) { console.error(JSON.stringify({ event: "worker_error", type: error instanceof Error ? error.name : "Unknown" })); if (process.argv.includes("--once")) process.exitCode = 1; }
    if (process.argv.includes("--once") || stopping) break;
    await new Promise<void>((resolve) => { const timeout = setTimeout(resolve, Math.max(1, Number(process.env.WORKER_INTERVAL_MINUTES) || 15) * 60000); wake = () => { clearTimeout(timeout); resolve(); }; });
  } while (!stopping);
  await closeDatabase();
}
void main();
