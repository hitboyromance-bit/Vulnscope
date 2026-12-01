import { performance } from "node:perf_hooks";
import { closeDatabase } from "../lib/server/database";
import { ingestRecords, matchIndexedInventory } from "../lib/server/cve-index";
import { asset, cve } from "../tests/fixtures";
process.env.DATABASE_PATH = ":memory:"; delete process.env.DATABASE_URL;
async function main() {
  const records = Array.from({ length: 10000 }, (_, i) => cve(`CVE-2026-${10000 + i}`, { description: i % 100 === 0 ? "Acme Widget issue" : `Other product ${i} issue`, products: [i % 100 === 0 ? "Acme / Widget" : `Other / Product${i}`], affectedConfigurations: [{ product: i % 100 === 0 ? "Acme / Widget" : `Other / Product${i}`, versions: "Version 1.5.0", vulnerable: true }] }));
  const begin = performance.now(); await ingestRecords(records); const indexed = performance.now();
  const measurements: number[] = [];
  for (let attempt = 0; attempt < 5; attempt++) { const start = performance.now(); const result = await matchIndexedInventory([asset]); if (result.matches.length !== 100) throw new Error("Unexpected benchmark result"); measurements.push(performance.now() - start); }
  const median = [...measurements].sort((a, b) => a - b)[2];
  console.log(JSON.stringify({ records: records.length, ingestMilliseconds: Math.round(indexed - begin), matchMedianMilliseconds: Math.round(median), matchRunsMilliseconds: measurements.map(Math.round), database: "in-memory SQLite", limit: "Synthetic baseline; not a production capacity guarantee" }, null, 2));
  if (median > 3000) throw new Error("Single-asset matching exceeded the 3-second regression budget");
  await closeDatabase();
}
void main().catch(async (error) => { console.error(error); await closeDatabase(); process.exitCode = 1; });
