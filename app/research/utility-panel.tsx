"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import CloudWorkspacePanel from "@/app/views/cloud-workspace-panel";
import { IndexedInventoryPanel } from "@/app/views/indexed-insights";
import { useInventoryViewModel } from "@/lib/viewmodels/use-inventory-view-model";
import { useCloudWorkspace } from "@/app/components/workspace-provider";
import type { CveRecord } from "@/lib/models/cve";
import { indexHref } from "@/lib/models/research";
import { useRouter } from "next/navigation";
import Icon from "@/app/research/research-icon";
import { downloadExport } from "@/lib/services/export-service";
import type { InventoryAsset } from "@/lib/models/inventory";
const noRecords: CveRecord[] = [];
function AssetEditor({ asset, save, cancel }: { asset: InventoryAsset; save: (changes: Partial<InventoryAsset>) => boolean; cancel: () => void }) {
  return <form className="asset-editor" aria-label={`Edit ${asset.product}`} onSubmit={(event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    if (save({ version: String(data.get("version")), environment: String(data.get("environment")), criticality: String(data.get("criticality")) as InventoryAsset["criticality"] })) cancel();
  }}><h3>Edit {asset.product}</h3><div className="inventory-tool-form"><label>Installed version<input name="version" maxLength={80} defaultValue={asset.version} /></label><label>Environment<input name="environment" maxLength={80} defaultValue={asset.environment} /></label><label>Asset criticality<select name="criticality" defaultValue={asset.criticality}>{["critical", "high", "medium", "low"].map((level) => <option key={level} value={level}>{level}</option>)}</select></label><button className="button primary">Save asset</button><button type="button" className="button secondary" onClick={cancel}>Cancel editing</button></div></form>;
}
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; dialog?.showModal(); return () => { dialog?.close(); document.body.style.overflow = previous; }; }, []);
  return <dialog ref={ref} className="utility-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}><div className="utility-dialog-heading"><div><span className="eyebrow">YOUR RESEARCH ENVIRONMENT</span><h2>{title}</h2></div><button className="icon-button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><Icon name="close" /></button></div>{children}</dialog>;
}
function InventoryTools({ onClose }: { onClose: () => void }) {
  const model = useInventoryViewModel(noRecords); const cloud = useCloudWorkspace(); const router = useRouter();
  const [importing, setImporting] = useState(false); const alive = useRef(true);
  const [editing, setEditing] = useState(""); const editedAsset = model.assets.find((asset) => asset.id === editing);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const readOnly = cloud.active?.role === "viewer" || cloud.conflict;
  async function importFile(element: HTMLInputElement) {
    const file = element.files?.[0]; if (!file) return;
    setImporting(true); model.setError("");
    try { if (file.size > 2000000) throw new Error("Inventory imports must be 2 MB or smaller."); const text = await file.text(); if (alive.current) model.importAssets(text); }
    catch (failure) { if (alive.current) model.setError(failure instanceof Error ? failure.message : "This file could not be read. Choose the JSON file again."); }
    finally { element.value = ""; if (alive.current) setImporting(false); }
  }
  return <div className="inventory-tools-content"><p className="muted">Track products and compare them with the collected index. {cloud.active ? "Inventory is shared with your workspace." : "Guest inventory stays in this browser."}</p>
    <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); if (model.addAsset({ vendor: String(data.get("vendor")), product: String(data.get("product")), version: String(data.get("version")), environment: String(data.get("environment")), criticality: "medium" })) event.currentTarget.reset(); }}><fieldset className="inventory-tool-form" disabled={readOnly || importing}><label>Vendor<input name="vendor" required maxLength={120} placeholder="e.g. Microsoft" /></label><label>Product<input name="product" required maxLength={120} placeholder="e.g. Windows Server" /></label><label>Installed version<input name="version" maxLength={80} placeholder="e.g. 2022" /></label><label>Environment<input name="environment" maxLength={80} placeholder="e.g. Production" /></label><button className="button primary">Add asset</button></fieldset></form>
    {model.error && <p role="alert" className="error-state">{model.error}</p>}
    <div className="asset-register">{model.assets.map((asset) => <article key={asset.id}><Icon name="layers" /><div><strong>{asset.vendor} / {asset.product}</strong><span>{asset.version || "Version unspecified"} · {asset.environment || "No environment"}</span></div><button className="text-link" disabled={readOnly || importing} aria-label={`Edit ${asset.product}`} onClick={() => setEditing(asset.id)}>Edit</button><button className="icon-button" disabled={readOnly || importing} aria-label={`Remove ${asset.product}`} onClick={() => model.removeAsset(asset.id)}><Icon name="close" size={16} /></button></article>)}</div>
    {editedAsset && !readOnly && <AssetEditor key={editedAsset.id} asset={editedAsset} save={(changes) => model.updateAsset(editedAsset.id, changes)} cancel={() => setEditing("")} />}
    <div className="workspace-actions"><label className="button secondary">{importing ? "Reading inventory…" : "Import inventory JSON"}<input aria-label="Import inventory JSON" type="file" accept="application/json,.json" disabled={readOnly || importing} onChange={(event) => void importFile(event.currentTarget)} /></label><button className="button secondary" disabled={!model.assets.length} onClick={() => downloadExport("vulnoscope-inventory.json", JSON.stringify(model.assets, null, 2), "application/json")}>Export inventory JSON</button></div>
    <IndexedInventoryPanel assets={model.assets} onSelect={(record) => { onClose(); router.push(indexHref({}, record.id)); }} />
  </div>;
}
export default function UtilityPanel({ tab, setTab, onClose }: { tab: string; setTab: (value: string) => void; onClose: () => void }) {
  return <Modal title="Workspace tools" onClose={onClose}><div className="utility-tabs" role="tablist" aria-label="Workspace tools">{[{id:"workspace",label:"Account & team"},{id:"inventory",label:"Product inventory"},{id:"sources",label:"Sources & method"}].map((item, index, items) => <button key={item.id} id={`tool-tab-${item.id}`} role="tab" tabIndex={tab === item.id ? 0 : -1} aria-selected={tab === item.id} aria-controls="tool-content" onClick={() => setTab(item.id)} onKeyDown={(event) => { const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (!offset && event.key !== "Home" && event.key !== "End") return; event.preventDefault(); const next = items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + offset + items.length) % items.length]; setTab(next.id); document.getElementById(`tool-tab-${next.id}`)?.focus(); }}>{item.label}</button>)}</div><div id="tool-content" role="tabpanel" tabIndex={0} aria-labelledby={`tool-tab-${tab}`} className="utility-content">{tab === "workspace" ? <CloudWorkspacePanel /> : tab === "inventory" ? <InventoryTools onClose={onClose} /> : <div className="method-content"><h3>Evidence before inference.</h3><p>VulnoScope joins a collected NVD index with weakness classifications and carefully scoped research context.</p><dl><dt>NVD</dt><dd>CVE descriptions, publication/modification dates, CVSS, CPE applicability, CWE identifiers, and references.</dd><dt>CVE Program</dt><dd>Canonical vulnerability identifiers and CVE records. Each detail panel links to its Program record.</dd><dt>MITRE CWE</dt><dd>Weakness definitions and root-cause context, retrieved through the official API when available.</dd><dt>OWASP A01:2025</dt><dd>Broken Access Control mapping uses the exact published CWE list. It does not assign exploitability or a CVSS score.</dd><dt>Computing domains</dt><dd>VulnoScope rules prioritize affected component names. Description-based assignments are identified as such. Insufficient evidence remains Unclassified. Counts use one primary domain per CVE.</dd></dl><p>Dashboard totals and filters cover the stored collection, including records beyond the displayed table page. Collection completeness is always shown. A one-year filter does not imply a complete year of collected NVD data.</p><p>Vendor advisory excerpts retain source URLs and retrieval dates. Missing guidance is reported explicitly. AI inference and hypothetical examples must be labeled separately.</p><div className="source-links"><a href="https://nvd.nist.gov/" target="_blank" rel="noreferrer">NVD <Icon name="external" size={14} /></a><a href="https://www.cve.org/" target="_blank" rel="noreferrer">CVE Program <Icon name="external" size={14} /></a><a href="https://cwe.mitre.org/" target="_blank" rel="noreferrer">MITRE CWE <Icon name="external" size={14} /></a><a href="https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/" target="_blank" rel="noreferrer">OWASP A01:2025 <Icon name="external" size={14} /></a></div></div>}</div></Modal>;
}
