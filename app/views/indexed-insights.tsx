"use client";
import { useEffect, useState } from "react";
import type { CveRecord } from "@/lib/models/cve";
import type { InventoryAsset, InventoryMatch } from "@/lib/models/inventory";
import { cloudRequest } from "@/lib/services/workspace-sync-service";
type Index = { count: number; oldestPublished: string | null; lastObserved: string | null; coverage: { complete: boolean; offset: number; total: number } | null };
type Result = { matches: InventoryMatch[]; assetsChecked: number; recordsChecked: number; truncated: boolean; index: Index };
export function IndexedInventoryPanel({ assets, onSelect }: { assets: InventoryAsset[]; onSelect: (record: CveRecord) => void }) {
  const [result, setResult] = useState<Result | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => { setResult(null); }, [assets]);
  async function check() {
    setBusy(true); setError("");
    try { setResult(await cloudRequest<Result>("index/matches", "POST", { assets })); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Index check failed."); }
    finally { setBusy(false); }
  }
  return <section className="editorial-section indexed-inventory"><div className="section-heading"><div><span className="section-index">PERSISTENT CVE INDEX</span><h2>Look beyond this result page.</h2></div><button className="editorial-button" disabled={busy || !assets.length} onClick={() => void check()}>{busy ? "Checking the index…" : "Check indexed CVEs"}</button></div>
    <p>This sends your inventory to this application’s server to compare it with collected NVD configurations. Results remain leads to investigate. The index starts with recently modified records and grows as the worker runs; it is not a complete NVD mirror.</p>
    {error && <p className="editorial-error" role="alert">{error}</p>}
    {result && <><p className="workspace-message">{result.index.count.toLocaleString()} records indexed · {result.assetsChecked} assets checked · {result.recordsChecked} candidate records · {result.matches.length} matches</p>
      {!result.index.count && <p>Index collection has not started. Run <code>npm run index:sync</code>, then keep <code>npm run worker</code> running.</p>}
      {(result.truncated || result.index.coverage?.complete === false) && <p className="editorial-error">Coverage is limited. A check processes up to 100 assets, 2,000 candidates per product, 5,000 distinct candidates overall, and 500 displayed matches. Index pagination may still be in progress.</p>}
      <div className="inventory-match-list">{result.matches.map((match) => <button type="button" className="inventory-match" key={`${match.asset.id}-${match.record.id}`} onClick={() => onSelect(match.record)}><span><strong>{match.asset.product} {match.asset.version}</strong><small>{match.record.id} · {match.record.severity}</small></span><span>{match.certainty === "affected" ? "Version match" : "Potential match"}<small>{match.configuration}</small></span></button>)}</div>
      {result.index.count > 0 && !result.matches.length && <p>No matches within the collected coverage. This does not establish that your inventory is safe.</p>}
    </>}
  </section>;
}
type Day = { day: string; records: number; critical: number; knownExploited: number };
type Change = { cve_id: string; observed_at: string; severity: string; changed_fields: string };
export function HistoricalTrends() {
  const [data, setData] = useState<{ days: Day[]; changes: Change[]; index: Index } | null>(null); const [error, setError] = useState("");
  useEffect(() => { const controller = new AbortController(); fetch("/api/index/history", { signal: controller.signal, cache: "no-store" }).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); setData(result); }).catch((failure) => { if (failure.name !== "AbortError") setError(failure.message); }); return () => controller.abort(); }, []);
  const days = data?.days || []; const max = Math.max(1, ...days.map((d) => d.records));
  const x = (index: number) => 30 + index / Math.max(1, days.length - 1) * 680;
  const y = (value: number) => 190 - value / max * 160;
  return <section className="editorial-section historical-trends"><span className="section-index">OBSERVED HISTORY · UP TO 90 DAYS</span><h2>How the collected index changes.</h2><p>Daily totals reflect this application’s collected coverage. Growth can reflect collection progress, not a rise in newly published vulnerabilities. Workspace remediation history is available on the Workspace page.</p>
    {error && <p className="editorial-error" role="alert">{error}</p>}
    {data && <p className="workspace-message">{data.index.count.toLocaleString()} indexed records · {days.length} daily snapshots</p>}
    {days.length ? <figure><svg viewBox="0 0 740 230" role="img" aria-label={`Collected CVEs over ${days.length} observed days. Latest total ${days[days.length - 1].records}.`}><title>Daily collected CVE totals</title><line x1="30" y1="190" x2="710" y2="190" stroke="var(--rule)" />{["records", "critical", "knownExploited"].map((metric, i) => <polyline key={metric} fill="none" stroke={["var(--forest)", "var(--accent)", "#8a7437"][i]} strokeWidth={2} points={days.map((d, index) => `${x(index)},${y(d[metric as keyof Omit<Day, "day">])}`).join(" ")} />)}{days.map((d, index) => <circle key={d.day} cx={x(index)} cy={y(d.records)} r={3} fill="var(--forest)"><title>{d.day}: {d.records} collected, {d.critical} critical, {d.knownExploited} known exploited</title></circle>)}<text x="30" y="215" fontSize="11" fill="currentColor">{days[0].day}</text><text x="710" y="215" textAnchor="end" fontSize="11" fill="currentColor">{days[days.length - 1].day}</text></svg><figcaption>Green: collected CVEs · Red: critical · Gold: known exploited</figcaption><details><summary>View daily values</summary><div className="workspace-table-wrap"><table><thead><tr><th>Day</th><th>Collected</th><th>Critical</th><th>Known exploited</th></tr></thead><tbody>{days.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.records}</td><td>{d.critical}</td><td>{d.knownExploited}</td></tr>)}</tbody></table></div></details></figure> : <p className="empty-note">No historical snapshots yet. Start the monitoring worker to collect actual daily observations.</p>}
    {!!data?.changes.length && <details><summary>Latest 50 indexed observations</summary><ul className="workspace-list">{data.changes.map((c, i) => <li key={`${c.cve_id}-${i}`}><strong>{c.cve_id} · {c.severity}</strong><span>{JSON.parse(c.changed_fields).join(", ") || "Record updated"}</span><small>{c.observed_at}</small></li>)}</ul></details>}
  </section>;
}
