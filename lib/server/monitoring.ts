import { randomUUID } from "node:crypto";
import type { CveRecord } from "@/lib/models/cve";
import type { SharedDocument } from "@/lib/models/cloud-workspace";
import { getDatabase } from "@/lib/server/database";
import { digest } from "@/lib/server/security";
import { indexMetadata, matchIndexedInventory, saveDailySnapshot, searchIndex, synchronizeNvd, synchronizeRecentNvd } from "@/lib/server/cve-index";
import { weaknessIds } from "@/lib/models/research";
import { acquireJobLease } from "@/lib/server/job-lease";

const ranks: Record<string, number> = { all: 0, Unknown: 0, None: 0, Low: 1, Medium: 2, High: 3, Critical: 4 };
export async function checkWorkspace(workspaceId: string, force = false) {
  const database = await getDatabase();
  const [settings] = await database.query<{ enabled: number; interval_minutes: number; minimum_severity: string; last_checked_at: string | null }>("SELECT enabled,interval_minutes,minimum_severity,last_checked_at FROM monitor_settings WHERE workspace_id=$1", [workspaceId]);
  if (!settings || (!force && (!settings.enabled || (settings.last_checked_at && Date.now() - Date.parse(settings.last_checked_at) < settings.interval_minutes * 60000)))) return { skipped: true, notifications: 0 };
  const metadata = await indexMetadata(); if (!metadata.count) return { skipped: true, notifications: 0, reason: "The public index has not been populated yet." };
  const [row] = await database.query<{ data: string }>("SELECT data FROM workspace_documents WHERE workspace_id=$1", [workspaceId]);
  const document = JSON.parse(row.data) as SharedDocument;
  const matched = await matchIndexedInventory(document.inventory);
  let partial = matched.truncated;
  const scopes: { key: string; label: string; records: CveRecord[] }[] = [{ key: "inventory", label: "Inventory match", records: [...new Map(matched.matches.map((m) => [m.record.id, m.record])).values()] }];
  for (const search of document.searches) {
    const records = await searchIndex(search.query, search.severity === "all" ? "" : search.severity[0] + search.severity.slice(1).toLowerCase(), 200);
    if (records.length === 200) partial = true;
    const cutoff = Date.now() - Number(search.days) * 86400000;
    scopes.push({ key: `search:${search.id}`, label: search.name, records: records.filter((r) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(r.published) ? r.published : r.published + "Z") >= cutoff && (!search.cweId || weaknessIds(r).includes(search.cweId.toUpperCase()))) });
  }
  let notifications = 0;
  await database.transaction(async (sql) => {
    for (const scope of scopes) {
      const records = scope.records.filter((r) => r.status?.toLowerCase() !== "rejected" && ranks[r.severity] >= ranks[settings.minimum_severity]);
      const [baseline] = await sql.query<{ seen_ids: string }>("SELECT seen_ids FROM monitor_baselines WHERE workspace_id=$1 AND scope=$2", [workspaceId, scope.key]);
      const seen = new Set<string>(baseline ? JSON.parse(baseline.seen_ids) : []);
      for (const record of records) {
        const signature = `${record.id}:${digest(JSON.stringify(record))}`;
        if (baseline && !seen.has(signature)) {
          const created = await sql.query("INSERT INTO notifications(id,workspace_id,cve_id,title,detail,created_at,dedupe_key) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id", [randomUUID(), workspaceId, record.id, `${scope.label}: ${record.id}`, `${record.severity}${record.knownExploited ? " · CISA KEV" : ""}. New or changed indexed evidence; verify affected versions and vendor guidance.`, new Date().toISOString(), digest(`${workspaceId}:${scope.key}:${signature}`)]);
          notifications += created.length;
        }
        seen.add(signature);
      }
      await sql.query("INSERT INTO monitor_baselines(workspace_id,scope,seen_ids,updated_at) VALUES($1,$2,$3,$4) ON CONFLICT(workspace_id,scope) DO UPDATE SET seen_ids=excluded.seen_ids,updated_at=excluded.updated_at", [workspaceId, scope.key, JSON.stringify([...seen].slice(-10000)), new Date().toISOString()]);
    }
    await sql.query("UPDATE monitor_settings SET last_checked_at=$1 WHERE workspace_id=$2", [new Date().toISOString(), workspaceId]);
    const resolved = document.watchlist.filter((w) => w.status === "resolved").length;
    await saveDailySnapshot(sql, workspaceId, { assets: document.inventory.length, matches: matched.matches.length, open: document.watchlist.length - resolved, resolved, notifications, partial });
  });
  return { skipped: false, notifications, partial };
}
export async function runMonitoringCycle(options: { synchronize?: boolean; pages?: number } = {}) {
  const database = await getDatabase(); const now = new Date().toISOString();
  const lease = await acquireJobLease("monitor");
  if (!lease) return { skipped: true, reason: "Another monitoring worker is running." };
  const runId = randomUUID();
  let updated = 0; let indexingError: string | null = null;
  try {
    await database.query("INSERT INTO job_runs(id,started_at,status) VALUES($1,$2,'running')", [runId, now]);
    if (options.synchronize !== false) {
      try { updated += (await synchronizeRecentNvd(30, 1)).updated; } catch (error) { indexingError = error instanceof Error ? error.message : "Recent collection failed"; }
      if (!process.env.NVD_API_KEY) await new Promise((resolve) => setTimeout(resolve, 6500));
      try { updated += (await synchronizeNvd(options.pages || 1)).updated; } catch (error) { indexingError = error instanceof Error ? error.message : "Index synchronization failed"; }
    }
    const enabled = await database.query<{ workspace_id: string }>("SELECT workspace_id FROM monitor_settings WHERE enabled=1");
    let alerts = 0;
    for (const workspace of enabled) alerts += (await checkWorkspace(workspace.workspace_id)).notifications;
    const [counts] = await database.query("SELECT COUNT(*) AS records,SUM(CASE WHEN severity='Critical' THEN 1 ELSE 0 END) AS critical,SUM(known_exploited) AS knownExploited FROM cve_index");
    await saveDailySnapshot(database, "public-index", { records: Number(counts.records), critical: Number(counts.critical || 0), knownExploited: Number(counts.knownexploited ?? counts.knownExploited ?? 0) });
    await database.query("UPDATE job_runs SET finished_at=$1,status=$2,records_updated=$3,error=$4 WHERE id=$5", [new Date().toISOString(), indexingError ? "degraded" : "complete", updated, indexingError, runId]);
    const cutoff = new Date(Date.now() - 90 * 86400000).toISOString();
    for (const table of ["activity", "notifications", "cve_observations", "job_runs"]) {
      const column = table === "job_runs" ? "started_at" : table === "cve_observations" ? "observed_at" : "created_at";
      await database.query(`DELETE FROM ${table} WHERE ${column}<$1`, [cutoff]);
    }
    await database.query("DELETE FROM sessions WHERE expires_at<$1", [now]);
    await database.query("DELETE FROM rate_limits WHERE expires_at<$1", [now]);
    await database.query("DELETE FROM daily_snapshots WHERE day<$1", [cutoff.slice(0, 10)]);
    await database.query("DELETE FROM monitor_baselines WHERE updated_at<$1", [cutoff]);
    console.log(JSON.stringify({ event: "monitor_complete", runId, recordsUpdated: updated, notifications: alerts, degraded: Boolean(indexingError) }));
    return { skipped: false, updated, notifications: alerts, degraded: Boolean(indexingError) };
  } catch (error) {
    await database.query("UPDATE job_runs SET finished_at=$1,status='failed',error='Monitoring failed' WHERE id=$2", [new Date().toISOString(), runId]);
    throw error;
  } finally { await lease.release(); }
}
