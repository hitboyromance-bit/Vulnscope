"use client";

import { useState, type FormEvent } from "react";
import CloudWorkspacePanel from "@/app/views/cloud-workspace-panel";
import { HistoricalTrends, IndexedInventoryPanel } from "@/app/views/indexed-insights";
import { useCloudWorkspace } from "@/app/components/workspace-provider";
import { PageSlideLink, PageAppearanceSettings } from "@/app/views/page-slider";
import type { CveRecord } from "@/lib/models/cve";
import { downloadExport } from "@/lib/services/export-service";
import { useWorkspaceViewModel } from "@/lib/viewmodels/use-workspace-view-model";
import {
  explainCvssVector,
  formatDate,
  formatTime,
  getPriorityBand,
  pageCopy,
  pages,
  priorityFilters,
  severities,
  watchlistStatuses,
  type WorkspaceProps,
  type PriorityFilter,
  type TriageStatusFilter,
} from "@/lib/models/workspace";

export default function Workspace({ page, ...initialState }: WorkspaceProps) {
  const cloud = useCloudWorkspace();
  const readOnly = cloud.active?.role === "viewer" || cloud.conflict;
  const copy = pageCopy[page];
  const sectionIndex = pages.findIndex((item) => item.id === page);
  const {
    records,
    totalResults: total,
    fetchedAt,
    mode: sourceMode,
    loading,
    error,
    query,
    cweId,
    severity,
    days,
    pageIndex,
    selected,
    maxPage,
    setQuery,
    setCweId,
    setSeverity,
    setDays,
    setPageIndex,
    setSelected,
    clearFilters,
    load,
    counts,
    vendors,
    weaknesses,
    featured,
    question,
    setQuestion,
    messages,
    asking,
    assistantError,
    askAssistant,
    providerStatus,
    inventory,
    savedSearches,
    cveChanges,
    watchlistRecords,
    visibleWatchlistRecords,
    triageStatusFilter,
    setTriageStatusFilter,
    priorityFilter,
    setPriorityFilter,
    isWatchlisted,
    toggleWatchlist,
    updateWatchlistStatus,
    updateRemediation,
    exportCurrentRecords,
    exportRemediation,
    startResearch,
  } = useWorkspaceViewModel({ page, ...initialState });
  const [assetVendor, setAssetVendor] = useState("");
  const [assetProduct, setAssetProduct] = useState("");
  const [assetVersion, setAssetVersion] = useState("");
  const [assetEnvironment, setAssetEnvironment] = useState("");
  const [assetCriticality, setAssetCriticality] = useState<"critical" | "high" | "medium" | "low">("medium");
  const [savedSearchName, setSavedSearchName] = useState("");

  function addInventoryAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assetVendor.trim() || !assetProduct.trim()) {
      inventory.setError("Enter both a vendor and product.");
      return;
    }
    inventory.addAsset({
      vendor: assetVendor.trim(),
      product: assetProduct.trim(),
      version: assetVersion.trim(),
      environment: assetEnvironment.trim(),
      criticality: assetCriticality,
    });
    setAssetVendor("");
    setAssetProduct("");
    setAssetVersion("");
    setAssetEnvironment("");
  }

  function renderRecordsTable() {
    return (
      <section className="editorial-section record-section">
        <div className="section-heading">
          <div><span className="section-index">{page === "search" ? "LIVE INDEX / NVD RECORDS" : "01 / DISCLOSURES"}</span><h2>{page === "search" ? "Search the index" : "Recently published"}</h2></div>
          <p>{total.toLocaleString()} matching NVD records{page === "search" ? " · newest published first" : ""}</p>
        </div>
        {page === "search" && records.length > 0 && (
          <div className="export-actions">
            <span>EXPORT THIS PAGE ({records.length} RECORDS)</span>
            <button type="button" onClick={() => exportCurrentRecords("csv")}>Download CSV</button>
            <button type="button" onClick={() => exportCurrentRecords("json")}>Download JSON</button>
          </div>
        )}
        {page === "search" && (
          <div className="search-controls">
            <label className="search-field"><span aria-hidden="true">⌕</span><input id="cve-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Keyword or CVE-2025-12345" maxLength={120} aria-label="Search CVE records" /></label>
            <div className="search-filter-row">
              <label className="severity-control">CVSS severity
                <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                  <option value="all">All ratings</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </label>
              <label className="severity-control">Weakness ID
                <input className="cwe-filter" value={cweId} onChange={(event) => setCweId(event.target.value)} placeholder="CWE-79" maxLength={9} aria-label="Filter by CWE identifier" />
              </label>
              {(query || cweId || severity !== "all" || days !== "30") && (
                <button className="clear-search-filters" type="button" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
          </div>
        )}
        {error && sourceMode !== "demo" && <div className="editorial-error" role="alert"><strong>Feed temporarily unavailable.</strong><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>}
        <div className="record-list">
          {loading && <p className="empty-note">Consulting the NVD feed…</p>}
          {!loading && !error && records.length === 0 && <p className="empty-note">No matching records. Try another term or broaden the filters.</p>}
          {!loading && records.map((record, index) => (
            <button className="record-row" type="button" key={record.id} onClick={() => setSelected(record)}>
              <span className="record-number">{String(pageIndex * 20 + index + 1).padStart(2, "0")}</span>
              <span className="record-copy"><strong>{record.id}{record.knownExploited && <span className="kev-badge">CISA KEV</span>}</strong><span>{record.description}</span></span>
              <span className={`record-severity severity-${record.severity.toLowerCase()}`}>{record.severity}{record.score !== null ? ` · ${record.score.toFixed(1)}` : ""}</span>
              <span className="record-date">{formatDate(record.published)}</span>
              <span className="record-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        <div className="pagination editorial-pagination">
          <span>Page {pageIndex + 1} of {Math.max(1, maxPage + 1)}</span>
          <div><button type="button" disabled={pageIndex === 0 || loading} onClick={() => setPageIndex((current) => Math.max(0, current - 1))}>← Previous</button><button type="button" disabled={pageIndex >= maxPage || loading} onClick={() => setPageIndex((current) => Math.min(maxPage, current + 1))}>Next →</button></div>
        </div>
      </section>
    );
  }

  function renderSearchNotebook() {
    return <aside className="search-notebook">
      <div className="notebook-heading"><span className="section-index">YOUR RESEARCH NOTEBOOK</span><h2>Saved searches</h2><p>Keep useful filters close. {cloud.active ? "Saved filters sync with your workspace. Local observed changes stay in this browser." : "Guest searches and observed changes stay in this browser."}</p></div>
        {page === "search" && (
          <section className="saved-search-panel" aria-label="Saved searches and alerts">
            <form className="saved-search-form" onSubmit={(event) => {
              event.preventDefault();
              if (savedSearches.saveCurrentSearch(savedSearchName)) setSavedSearchName("");
            }}>
              <label>Save current filters<input value={savedSearchName} onChange={(event) => setSavedSearchName(event.target.value)} maxLength={80} placeholder="e.g. Critical Windows CVEs" required /></label>
              <button type="submit" className="editorial-button" disabled={readOnly}>Save search</button>
              <button type="button" disabled={!savedSearches.searches.length || savedSearches.checking} onClick={() => void savedSearches.checkAlerts()}>
                {savedSearches.checking ? "Checking…" : "Check for new matches"}
              </button>
            </form>
            {savedSearches.error && <p className="saved-search-error" role="alert">{savedSearches.error}</p>}
            <p className="saved-search-note">New-match alerts are checked on demand against the first page of each saved NVD search. The first check creates a baseline; data stays in this browser.</p>
            {savedSearches.searches.length > 0 && <div className="saved-search-list">{savedSearches.searches.map((search) => (
              <div className="saved-search-row" key={search.id}>
                <span><strong>{search.name}</strong><small>{search.query || "All keywords"} · {search.severity === "all" ? "all severities" : search.severity} · {search.days} days{search.lastCheckedAt ? ` · checked ${formatTime(search.lastCheckedAt)}` : " · not checked"}</small></span>
                <button type="button" disabled={readOnly} onClick={() => savedSearches.removeSearch(search.id)}>Remove</button>
              </div>
            ))}</div>}
            {savedSearches.alerts.length > 0 && <div className="search-alert-list"><strong>NEW MATCHES</strong>{savedSearches.alerts.slice(0, 8).map((alert) => (
              <a href={`/search?q=${encodeURIComponent(alert.cveId)}`} key={alert.id}>{alert.cveId} · {alert.searchName} <small>{formatTime(alert.createdAt)}</small></a>
            ))}</div>}
          </section>
        )}
        {page === "search" && cveChanges.length > 0 && (
          <section className="cve-history-panel">
            <div className="section-heading"><div><span className="section-index">OBSERVED NVD UPDATES</span><h2>Record changes</h2></div><p>Changes seen in this browser</p></div>
            {cveChanges.slice(0, 8).map((change, index) => (
              <article className="cve-change-row" key={`${change.cveId}-${change.observedAt}-${index}`}>
                <a href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(change.cveId)}`} target="_blank" rel="noreferrer">{change.cveId} ↗</a>
                <span>{change.fields.join(" · ")}</span>
                <small>Observed {formatTime(change.observedAt)}</small>
                {change.fields.includes("Severity / CVSS score") && <p>Severity / CVSS: {change.previous.severity} · {change.previous.score ?? "—"} → {change.current.severity} · {change.current.score ?? "—"}</p>}
                {change.fields.includes("Description") && <p>Previous: {change.previous.description.slice(0, 180)}{change.previous.description.length > 180 ? "…" : ""}<br />Current: {change.current.description.slice(0, 180)}{change.current.description.length > 180 ? "…" : ""}</p>}
                {change.fields.includes("Affected configurations") && <p>Configuration data changed. Review the updated affected-product ranges in the NVD record.</p>}
              </article>
            ))}
            <p className="saved-search-note">History begins after VulnoScope first sees a record and only tracks records loaded in this browser.</p>
          </section>
        )}

    </aside>;
  }

  function renderInventory() {
    return (
      <div className="inventory-layout">
        <section className="editorial-section inventory-entry">
          <div className="section-heading"><div><span className="section-index">BUILD YOUR INVENTORY</span><h2>Add a product</h2></div></div>
          <form onSubmit={addInventoryAsset}><fieldset className="asset-form" disabled={readOnly}>
            <label>Vendor<input value={assetVendor} onChange={(event) => setAssetVendor(event.target.value)} maxLength={120} placeholder="e.g. Microsoft" required /></label>
            <label>Product<input value={assetProduct} onChange={(event) => setAssetProduct(event.target.value)} maxLength={120} placeholder="e.g. Windows Server" required /></label>
            <label>Installed version<input value={assetVersion} onChange={(event) => setAssetVersion(event.target.value)} maxLength={80} placeholder="e.g. 2022 or 10.0.20348" /></label>
            <label>Environment<input value={assetEnvironment} onChange={(event) => setAssetEnvironment(event.target.value)} maxLength={80} placeholder="e.g. Production" /></label>
            <label>Asset criticality<select value={assetCriticality} onChange={(event) => setAssetCriticality(event.target.value as typeof assetCriticality)}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
            <button type="submit" className="editorial-button">Add asset</button>
          </fieldset></form>
          <div className="inventory-tools">
            <label className="inventory-import">Import JSON<input type="file" disabled={readOnly} accept=".json,application/json" onChange={async (event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              try {
                if (file.size > 2_000_000) throw new Error("Inventory files must be 2 MB or smaller.");
                const contents = await file.text();
                inventory.importAssets(contents);
              } catch (fileError) {
                inventory.setError(fileError instanceof Error ? fileError.message : "Could not read the inventory file.");
              } finally {
                input.value = "";
              }
            }} />            </label>
            <button type="button" disabled={!inventory.assets.length} onClick={() => downloadExport("vulnoscope-inventory.json", JSON.stringify(inventory.assets, null, 2), "application/json")}>Export inventory JSON</button>
          </div>
          {inventory.error && <div className="editorial-error" role="alert">{inventory.error}</div>}
        </section>
        <div className="inventory-reading">
        <section className="editorial-section inventory-register">
          <div className="section-heading"><div><span className="section-index">YOUR ASSET REGISTER</span><h2>Products you protect</h2></div><p>{inventory.assets.length} assets · {cloud.active ? "shared workspace" : "stored in this browser"}</p></div>
          {inventory.assets.length ? (
            <div className="asset-list">
              {inventory.assets.map((asset) => (
                <article className="asset-card" key={asset.id}>
                  <div className="asset-card-main">
                    <span className={`asset-criticality criticality-${asset.criticality}`}>{asset.criticality} criticality</span>
                    <h3>{asset.vendor} / {asset.product}</h3>
                    <fieldset className="asset-edit-fields" disabled={readOnly}>
                      <label>Version<input aria-label={`Installed version of ${asset.product}`} value={asset.version} maxLength={80} onChange={(event) => inventory.updateAsset(asset.id, { version: event.target.value })} /></label>
                      <label>Environment<input aria-label={`Environment for ${asset.product}`} value={asset.environment} maxLength={80} onChange={(event) => inventory.updateAsset(asset.id, { environment: event.target.value })} /></label>
                      <label>Criticality<select aria-label={`Criticality for ${asset.product}`} value={asset.criticality} onChange={(event) => inventory.updateAsset(asset.id, { criticality: event.target.value as typeof asset.criticality })}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
                    </fieldset>
                    <a href={`/search?q=${encodeURIComponent(`${asset.vendor} ${asset.product}`)}&days=90`}>Search 90-day NVD index ↗</a>
                  </div>
                  <button type="button" disabled={readOnly} aria-label={`Remove ${asset.vendor} ${asset.product}`} onClick={() => inventory.removeAsset(asset.id)}>Remove</button>
                </article>
              ))}
            </div>
          ) : <p className="empty-note">Add a vendor and product to begin. You can import a JSON array with vendor, product, version, environment, and criticality fields.</p>}
        </section>
        <section className="editorial-section inventory-exposure">
          <div className="section-heading"><div><span className="section-index">EXPOSURE CHECK</span><h2>Possible matches in the current NVD page</h2></div><p>{inventory.matches.length} matches · {records.length} records checked</p></div>
          <p className="inventory-caveat">This check compares your inventory against only the currently loaded NVD result page and the configurations NVD supplies. A match is a lead to investigate, not proof of exposure; no match does not prove safety. Change the publication window or search a product to broaden the review.</p>
          {loading ? <p className="empty-note">Checking current NVD records…</p> : inventory.matches.length ? (
            <div className="inventory-match-list">{inventory.matches.map(({ asset, record, certainty, configuration }) => (
              <button type="button" className="inventory-match" key={`${asset.id}-${record.id}`} onClick={() => setSelected(record)}>
                <span><strong>{record.id}</strong><small>{asset.vendor} / {asset.product} · {asset.version || "version unknown"}</small><small>{configuration}</small></span>
                <span className={certainty === "affected" ? "match-confirmed" : "match-potential"}>{certainty === "affected" ? "VERSION MATCH" : "POTENTIAL MATCH"}<small>{record.severity}{record.knownExploited ? " · CISA KEV" : ""}</small></span>
              </button>
            ))}</div>
          ) : <p className="empty-note">{inventory.assets.length ? "No matching configurations in this page of records." : "Add assets to compare against the current NVD page."}</p>}
        </section>
        </div>
      </div>
    );
  }

  function renderAssistant() {
    const prompts = [
      "Which recent CVEs have the highest severity?",
      "What should I verify before prioritizing a CVE?",
      "Explain the difference between CVSS severity and actual exposure.",
    ];
    return (
      <section className="research-layout">
        <div className="research-console">
          <div className="console-heading"><span className="section-index">THE CONVERSATION</span><span>NVD-grounded research</span></div>
          <div className="conversation">
            {messages.length === 0 && <div className="conversation-empty"><span>✳</span><p>Try asking “Which recent vulnerabilities should a network defender investigate first?” or include a CVE ID for a focused review.</p></div>}
            {messages.map((message, index) => (
              <article className={`conversation-message ${message.role}`} key={`${index}-${message.role}`}>
                <span className="message-label">{message.role === "user" ? "YOUR QUESTION" : `${message.provider || "AI"} · NVD GROUNDED`}</span>
                <p>{message.text}</p>
                {message.role === "assistant" && message.advisories && <div className="assistant-sources"><strong>VENDOR ADVISORY EVIDENCE</strong>{message.advisories.length ? message.advisories.map((a) => <a key={a.url} href={a.url} target="_blank" rel="noreferrer">{new URL(a.url).hostname} · retrieved {formatTime(a.retrievedAt)}</a>) : <small>No usable vendor advisory text was retrieved for this answer.</small>}</div>}
                {message.role === "assistant" && message.sources && (
                  <div className="assistant-sources">
                    <strong>NVD EVIDENCE · RECORDS CONSULTED</strong>
                    {message.sources.map((source) => (
                      <a href={source.url} key={source.id} title={source.description} target="_blank" rel="noreferrer">
                        {source.id} · {source.severity} ↗
                      </a>
                    ))}
                    <small>The answer separates NVD evidence from general guidance. Verify applicability and remediation with the vendor.</small>
                  </div>
                )}
              </article>
            ))}
            {asking && <p className="empty-note">Reviewing NVD records…</p>}
            {assistantError && <div className="editorial-error" role="alert">{assistantError}</div>}
          </div>
          <form className="research-form" onSubmit={askAssistant}>
            <label htmlFor="research-question">Your question</label>
            <div className="spam-trap" aria-hidden="true">
              <label htmlFor="research-website">Leave this field empty</label>
              <input id="research-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            <textarea id="research-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a CVE, a product, or what to prioritize…" maxLength={1200} rows={3} required />
            <div className="form-bottom"><span>Answers may be incomplete. Verify important claims at the source.</span><button type="submit" disabled={asking || !question.trim()}>{asking ? "Researching…" : "Ask the desk →"}</button></div>
          </form>
        </div>
        <div className="research-intro">
          <span className="section-index">AN EVIDENCE-LED CONVERSATION</span>
          <h2>Start with a question.<br /><em>Stay with the evidence.</em></h2>
          <p>Answers are generated from recent NVD records retrieved for each question. Confirm remediation with the vendor’s own advisory.</p>
          <div className="research-suggestions">
            <span className="section-index">QUESTIONS TO BEGIN WITH</span>
            {prompts.map((prompt, index) => <button type="button" key={prompt} onClick={() => setQuestion(prompt)}><span>0{index + 1}</span><span className="prompt-copy">{prompt}</span><b>↗</b></button>)}
          </div>
          <div className="source-note"><span className="source-mark">N</span><span><strong>Primary source</strong><small>National Vulnerability Database</small></span></div>
        </div>
      </section>
    );
  }

  return (
    <main className={`editorial-shell edition-${page}`}>
      <div className="publication-topline"><span>Independent vulnerability intelligence</span><span className="edition-state" data-mode={sourceMode}><i aria-hidden="true" />{sourceMode === "demo" ? "Preview dataset" : loading ? "Updating the feed" : error ? "Feed interrupted" : "NVD / NIST records"}</span></div>
      <header className="masthead">
        <div className="masthead-context"><span className="edition-label">THE SECURITY JOURNAL</span><p>Public data.<br />Closer reading.</p></div>
        <PageSlideLink className={page === "dashboard" ? "wordmark" : "wordmark section-masthead"} href="/" aria-label={page === "dashboard" ? "VulnoScope briefing home" : `${pages[sectionIndex].label} — return to VulnoScope briefing`}>
          <span className="wordmark-title">{page === "dashboard" ? <>VulnoScope<span>.</span></> : pages[sectionIndex].label}</span>
          <span className="wordmark-subtitle">{page === "dashboard" ? "A clearer view of security." : "VulnoScope / Security journal"}</span>
        </PageSlideLink>
        <div className="masthead-edition"><span className="carousel-position"><b>{String(sectionIndex + 1).padStart(2, "0")} / {String(pages.length).padStart(2, "0")}</b><span>{pages[sectionIndex].label}</span></span><span className="carousel-instruction">Swipe or drag · ← →</span><span>{fetchedAt ? formatTime(fetchedAt) : "Awaiting the NVD feed"}</span><button className="masthead-refresh" onClick={() => void load()} aria-label="Refresh NVD data">Refresh feed <span aria-hidden="true">↻</span></button></div>
      </header>
      <nav className="carousel-jump-links" aria-label="Jump to a section">
        {pages.map((item) => <PageSlideLink key={item.id} href={item.href} aria-current={page === item.id ? "page" : undefined}>Open {item.label}</PageSlideLink>)}
      </nav>

      <div className="editorial-main">
        <section className="page-intro">
          <div className="page-heading"><span className="eyebrow">{copy.kicker}</span><h1>{copy.title}</h1><p>{copy.deck}</p></div>
          {page !== "dashboard" && <div className="section-visual" aria-hidden="true" />}
        </section>
        {page !== "assistant" && page !== "settings" && page !== "workspace" && <div className="edition-toolbar">
          <div className="period-control"><span>PUBLICATION WINDOW</span>{["7", "30", "90"].map((value) => <button type="button" key={value} className={days === value ? "selected" : ""} aria-pressed={days === value} onClick={() => setDays(value)}>{value} days</button>)}</div>
          {page === "dashboard" && <PageSlideLink className="primary-cta" href="/search">Explore the CVE index <span aria-hidden="true">↗</span></PageSlideLink>}
        </div>}
        {sourceMode === "demo" && <div className="editorial-error preview-notice" role="status"><strong>You're reading the preview edition.</strong><span>The live feed is unavailable. These sample records illustrate the workspace.</span></div>}

        {page === "inventory" && <>{renderInventory()}<IndexedInventoryPanel assets={inventory.assets} onSelect={setSelected} /></>}
        {page === "workspace" && <CloudWorkspacePanel />}
        {page !== "workspace" && <div className="workspace-sync-line"><PageSlideLink href="/workspace">{cloud.active ? `${cloud.active.name} · ${cloud.active.role}` : "Accounts & team workspace"}</PageSlideLink><span role="status">{cloud.status}</span>{cloud.error && <span role="alert">{cloud.error}</span>}</div>}

        {page === "dashboard" && (
          <>
            {error && sourceMode !== "demo" && <div className="editorial-error" role="alert"><strong>NVD feed unavailable.</strong><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>}
            <section className="briefing-metrics" aria-label="Current briefing at a glance">
              <div><span>RECORDS REVIEWED</span><strong>{loading ? "—" : records.length}</strong><small>Of {total.toLocaleString()} matching records</small></div>
              <div><span>CRITICAL IN VIEW</span><strong>{loading ? "—" : counts.Critical}</strong><small>Current page of results</small></div>
              <div><span>KNOWN EXPLOITED</span><strong>{loading ? "—" : records.filter((record) => record.knownExploited).length}</strong><small>CISA KEV · current page</small></div>
              <div><span>SAVED FOR TRIAGE</span><strong>{watchlistRecords.length}</strong><small>In this browser</small></div>
            </section>
            <div className="editorial-columns">
              <div className="primary-column">
            <section className="briefing-lead">
              <div className="lead-visual"><div className="story-photograph" aria-hidden="true" /><span className="photo-caption">THE CONNECTED WORLD / A CLOSER LOOK AT ITS PUBLIC RECORD</span></div>
              <div className="lead-main">
                <div className="lead-meta"><span>THE LEAD STORY</span><span>{featured ? formatDate(featured.published) : "LIVE NVD FEED"}</span></div>
                {featured ? <>
                  <div className="lead-id">{featured.id}<span className={`record-severity severity-${featured.severity.toLowerCase()}`}>{featured.severity} {featured.score !== null ? `· ${featured.score.toFixed(1)}` : ""}</span></div>
                  <h2>{featured.description}</h2>
                  <p className="lead-deck">A newly disclosed weakness enters the public record. Read the NVD summary, check affected configurations, and confirm applicability against vendor guidance.</p>
                  <button className="text-link" onClick={() => setSelected(featured)}>Read the record <span>↗</span></button>
                </> : <div className="lead-unavailable">{loading ? "The latest NVD record is on its way…" : error ? "The NVD feed could not be reached. Try again shortly." : "No disclosures in this publication window."}</div>}
              </div>

            </section>
                {renderRecordsTable()}
              </div>
              <aside className="secondary-column">
                <section className="editorial-section">
                  <div className="section-heading"><div><span className="section-index">02 / THE SIGNALS</span><h2>Severity, in brief</h2></div></div>
                  <div className="severity-breakdown">{severities.map((item) => {
                    const percent = records.length ? (counts[item] / records.length) * 100 : 0;
                    return <div className="breakdown-row" key={item}><div><span>{item}</span><strong>{counts[item]}</strong></div><i><b className={`bar-${item.toLowerCase()}`} style={{ width: `${percent}%` }} /></i></div>;
                  })}</div>
                </section>
                <section className="watchlist-panel editorial-section">
                  <div className="section-heading">
                    <div><span className="section-index">03 / TRIAGE QUEUE</span><h2>Priority CVEs</h2></div>
                    <p>{watchlistRecords.length} saved · highest priority first</p>
                  </div>
                  {watchlistRecords.length > 0 && <div className="export-actions">
                    <span>EXPORT QUEUE</span>
                    <button type="button" onClick={() => exportRemediation("csv")}>CSV</button>
                    <button type="button" onClick={() => exportRemediation("json")}>JSON</button>
                  </div>}
                  {watchlistRecords.length === 0 ? <p className="empty-note">Choose a CVE to pin it here for later review.</p> : (
                    <>
                      <div className="triage-score-guide">
                        <span>PRIORITY SCORE</span>
                        <p>CVSS contributes up to 60; CISA KEV adds 30; overdue dates add 10; due within seven days adds 5; matched critical/high assets add 10/6. Urgent: 75+ · Elevated: 50–74 · Routine: under 50.</p>
                      </div>
                      <div className="watchlist-filters">
                        <label>
                          Workflow
                          <select value={triageStatusFilter} onChange={(event) => setTriageStatusFilter(event.target.value as TriageStatusFilter)}>
                            <option value="all">All statuses</option>
                            {watchlistStatuses.map((status) => <option value={status} key={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
                          </select>
                        </label>
                        <label>
                          Priority
                          <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as PriorityFilter)}>
                            {priorityFilters.map((filter) => <option value={filter} key={filter}>{filter === "all" ? "All priorities" : filter[0].toUpperCase() + filter.slice(1)}</option>)}
                          </select>
                        </label>
                      </div>
                      {visibleWatchlistRecords.length === 0 ? (
                        <p className="empty-note">No saved CVEs match these filters.</p>
                      ) : (
                        <div className="watchlist-items">{visibleWatchlistRecords.map(({ id, status, record, priorityScore, owner, dueDate, notes }) => (
                          <div className="watchlist-item" key={id}>
                            <button className="watchlist-summary" type="button" onClick={() => setSelected(record)}>
                              <span className="watchlist-record">
                                <strong>{id}</strong>
                                <span>{record.severity}{record.knownExploited ? " · CISA KEV" : ""}</span>
                              </span>
                              <span className={`priority-score priority-${getPriorityBand(priorityScore)}`}>
                                <strong>{priorityScore}</strong><small>{getPriorityBand(priorityScore)}</small>
                              </span>
                            </button>
                            <div className="watchlist-actions" aria-label={`Triage status for ${id}`}>
                              {watchlistStatuses.map((option) => (
                                <button
                                  type="button"
                                  key={option}
                                  className={status === option ? "selected" : ""}
                                  aria-pressed={status === option}
                                  disabled={readOnly}
                                  onClick={() => updateWatchlistStatus(id, option)}
                                >
                                  {option}
                                </button>
                              ))}
                            </div>
                            <fieldset className="remediation-fields" disabled={readOnly}>
                              <label>Owner<input value={owner ?? ""} onChange={(event) => updateRemediation(id, { owner: event.target.value })} maxLength={100} placeholder="Assign an owner" /></label>
                              <label>Due date<input type="date" value={dueDate ?? ""} onChange={(event) => updateRemediation(id, { dueDate: event.target.value })} /></label>
                              <label className="remediation-notes">Remediation notes<textarea value={notes ?? ""} onChange={(event) => updateRemediation(id, { notes: event.target.value })} maxLength={1000} rows={2} placeholder="Record mitigation or verification notes" /></label>
                            </fieldset>
                          </div>
                        ))}</div>
                      )}
                      <p className="triage-disclaimer">A prioritization aid only—not a measure of your organization’s exposure. Verify affected assets and vendor guidance.</p>
                    </>
                  )}
                </section>
                <section className="editorial-note">
                  <span className="section-index">FROM THE RESEARCH DESK</span>
                  <p>Severity is a starting point—not a measure of your exposure. Check the product versions, network reachability, and official vendor guidance.</p>
                  <a href="/assistant">Ask the research desk <span>→</span></a>
                </section>
              </aside>
            </div>
          </>
        )}

        {page === "search" && <div className="index-layout">{renderRecordsTable()}{renderSearchNotebook()}</div>}

        {page === "analytics" && (
          <>
            <HistoricalTrends />
            <section className="signal-intro">
              <span className="signal-glyph" aria-hidden="true">∴</span>
              <div><span className="section-index">A READING OF THE CURRENT SAMPLE</span><p>Severity provides a useful first lens; recurring weaknesses and product families offer another. Neither alone confirms that a system is exposed.</p></div>
              <span className="signal-caption">NVD<br />SIGNALS</span>
            </section>
            <section className="analytics-summary">
              <div><span>RESULTS MATCHING THE CURRENT VIEW</span><strong>{loading ? "—" : total.toLocaleString()}</strong><small>NVD records · {days}-day window</small></div>
              {severities.map((item) => <div key={item}><span>{item.toUpperCase()}</span><strong className={`summary-${item.toLowerCase()}`}>{loading ? "—" : counts[item]}</strong><small>{records.length ? `${Math.round((counts[item] / records.length) * 100)}% of this page` : "No records in view"}</small></div>)}
            </section>
            {error && sourceMode !== "demo" && <div className="editorial-error" role="alert"><strong>Analytics unavailable while the feed is offline.</strong><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>}
            <div className="analytics-grid">
              <section className="editorial-section">
                <div className="section-heading"><div><span className="section-index">01 / COMPOSITION</span><h2>Severity mix</h2></div><p>Current page · {records.length} records</p></div>
                <div className="severity-breakdown analytics-bars">{severities.map((item) => {
                  const percent = records.length ? (counts[item] / records.length) * 100 : 0;
                  return <div className="breakdown-row" key={item}><div><span>{item}</span><strong>{counts[item]} <small>{percent.toFixed(0)}%</small></strong></div><i><b className={`bar-${item.toLowerCase()}`} style={{ width: `${percent}%` }} /></i></div>;
                })}</div>
              </section>
              <section className="editorial-section">
                <div className="section-heading"><div><span className="section-index">02 / AFFECTED ECOSYSTEM</span><h2>Vendors appearing most</h2></div><p>Distinct CVEs mentioning vendor</p></div>
                {vendors.length ? <div className="ranked-editorial-list">{vendors.map(([vendor, count], index) => <div key={vendor}><span>{String(index + 1).padStart(2, "0")}</span><strong>{vendor}</strong><i><b style={{ width: `${(count / Math.max(1, ...vendors.map(([, amount]) => amount))) * 100}%` }} /></i><b>{count}</b></div>)}</div> : <p className="empty-note">{loading ? "Reading product configurations…" : "No vendor configurations were supplied in these records."}</p>}
              </section>
              <section className="editorial-section wide-section">
                <div className="section-heading"><div><span className="section-index">03 / WEAKNESS TAXONOMY</span><h2>Weaknesses identified by NVD</h2></div><p>Common Weakness Enumeration</p></div>
                {weaknesses.length ? <div className="weakness-chips">{weaknesses.map(([weakness, count]) => <span key={weakness}><strong>{weakness}</strong><i>{count} records</i></span>)}</div> : <p className="empty-note">{loading ? "Reading weakness classifications…" : "NVD did not provide CWE data for this page."}</p>}
              </section>
            </div>
            <p className="editorial-caveat">These summaries describe the current page of results. NVD scoring and product configurations can be incomplete; consult the canonical record and vendor advisories.</p>
          </>
        )}

        {page === "assistant" && renderAssistant()}

        {page === "settings" && (
          <div className="settings-layout">
            <section className="editorial-section source-section">
              <div className="section-heading"><div><span className="section-index">01 / SOURCES</span><h2>Where the briefing comes from</h2></div></div>
              <div className="source-entry"><span className="source-mark">N</span><div><strong>National Vulnerability Database</strong><p>Public vulnerability records, CVSS scores, CPE configurations, weaknesses, references, and CISA KEV details when supplied by NVD.</p><a href="https://nvd.nist.gov/" target="_blank" rel="noreferrer">Visit NVD ↗</a></div><span className="source-status">{error ? "DEGRADED" : loading ? "CHECKING FEED" : fetchedAt ? "CONNECTED" : "WAITING"}</span></div>
              <div className="source-entry"><span className="source-mark">AI</span><div><strong>AI research provider</strong><p>Gemini is preferred when configured. Claude is used if Gemini is unavailable, or on its own when no Gemini key is configured. Both providers answer using NVD records retrieved on the server.</p><span className="provider-state">{providerStatus ? providerStatus.gemini ? "GEMINI READY · PRIMARY" : providerStatus.claude ? "CLAUDE READY · FALLBACK" : "NO PROVIDER KEY CONFIGURED" : "CHECKING CONFIGURATION…"}</span></div></div>
            </section>
            <section className="editorial-section configuration-section">
              <div className="section-heading"><div><span className="section-index">02 / CONFIGURATION</span><h2>Keep keys on the server</h2></div></div>
              <p>Optional API keys are read from the server environment. They are never required for the NVD feed and should never be placed in browser-visible variables.</p>
              <dl className="config-list"><div><dt>NVD API key</dt><dd>NVD_API_KEY</dd></div><div><dt>Claude provider</dt><dd>ANTHROPIC_API_KEY</dd></div><div><dt>Gemini provider</dt><dd>GEMINI_API_KEY</dd></div></dl>
              <p className="config-foot">Set these values in the server’s <code>.env.local</code> file during local development, then restart the app. Never share or commit secret values.</p>
            </section>
            <PageAppearanceSettings />
            <section className="editorial-note settings-note"><span className="section-index">READING THE DATA</span><p>Search windows apply to publication date. CVSS summaries and vendor counts describe the records currently displayed, not an exhaustive inventory of every affected system.</p><p>Verify exposure and remediation with official vendor guidance before taking action.</p></section>
            <aside className="settings-colophon"><span className="colophon-mark">V.</span><div><span className="section-index">VULNOSCOPE · EDITION 01</span><p>Built for careful reading of public vulnerability records—not a substitute for asset inventory, vendor guidance, or expert review.</p></div></aside>
          </div>
        )}
      </div>

      <footer className="publication-footer"><span>VULNOSCOPE <i>/</i> SECURITY BRIEFING</span><span>PUBLIC DATA · NVD / NIST</span><div className="legal-footer-links"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div><a href="https://nvd.nist.gov/" target="_blank" rel="noreferrer">SOURCE RECORDS ↗</a></footer>

      {selected && (
        <div className="record-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className="record-dialog" role="dialog" aria-modal="true" aria-label={`NVD details for ${selected.id}`}>
            <button className="dialog-close" type="button" onClick={() => setSelected(null)} aria-label="Close details">×</button>
            <span className="eyebrow">NVD RECORD · {formatDate(selected.published)}</span>
            <h2>{selected.id}</h2>
            <span className={`record-severity severity-${selected.severity.toLowerCase()}`}>{selected.severity}{selected.score !== null ? ` · CVSS ${selected.score.toFixed(1)}` : ""}</span>
            {selected.status?.toLowerCase() === "rejected" && <p className="dialog-warning">NVD marks this record as rejected. Do not treat it as an active vulnerability.</p>}
            <p className="dialog-description">{selected.description}</p>
            <dl className="dialog-facts">
              <div><dt>Published</dt><dd>{formatDate(selected.published)}</dd></div>
              <div><dt>Last modified</dt><dd>{formatDate(selected.lastModified)}</dd></div>
              <div><dt>Weaknesses</dt><dd>{selected.weaknesses.join(", ") || "Not specified by NVD"}</dd></div>
              <div><dt>Known exploited</dt><dd>{selected.knownExploited ? "Listed in CISA KEV" : "Not listed in this record"}</dd></div>
              <div><dt>CISA action deadline</dt><dd>{selected.cisaActionDue ? `${new Date(selected.cisaActionDue).getTime() < Date.now() ? "Overdue · " : ""}${formatDate(selected.cisaActionDue)}` : "No deadline supplied"}</dd></div>
              {selected.cisaRequiredAction && <div><dt>CISA required action</dt><dd>{selected.cisaRequiredAction}</dd></div>}
            </dl>
            {explainCvssVector(selected.vector).length > 0 && (
              <>
                <h3>CVSS vector breakdown</h3>
                <div className="cvss-breakdown">
                  {explainCvssVector(selected.vector).map((metric) => (
                    <div key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>
                  ))}
                </div>
              </>
            )}
            <h3>Affected configurations</h3>
            {selected.affectedConfigurations.length ? (
              <ul className="affected-configurations">
                {selected.affectedConfigurations.map((configuration, index) => (
                  <li key={`${configuration.product}-${configuration.versions}-${index}`}>
                    <strong>{configuration.product}</strong>
                    <span>{configuration.versions}</span>
                    <em className={
                      configuration.vulnerable === true
                        ? "configuration-vulnerable"
                        : configuration.vulnerable === false ? "configuration-context" : "configuration-unknown"
                    }>
                      {configuration.vulnerable === true
                        ? "Vulnerable"
                        : configuration.vulnerable === false ? "Context only" : "Status not stated"}
                    </em>
                  </li>
                ))}
              </ul>
            ) : <p className="dialog-muted">No affected configurations were supplied in this record.</p>}
            <h3>References</h3>
            <div className="dialog-links"><a href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(selected.id)}`} target="_blank" rel="noreferrer">Open NVD record ↗</a>{selected.references.slice(0, 4).map((reference) => <a href={reference.url} key={reference.url} target="_blank" rel="noreferrer">{reference.source || "Reference"} ↗</a>)}</div>
            <div className="dialog-actions">
              <button type="button" className="editorial-button" onClick={() => startResearch(selected)}>Ask the research desk about this CVE →</button>
              <button type="button" disabled={readOnly} className="watchlist-toggle" onClick={() => toggleWatchlist(selected)}>
                {isWatchlisted(selected.id) ? "Remove from watchlist" : "Add to watchlist"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
