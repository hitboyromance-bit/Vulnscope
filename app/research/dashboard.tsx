"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ChatbotLink from "@/app/research/chatbot-link";
import CollectionProfile from "@/app/research/collection-profile";
import Icon from "@/app/research/research-icon";
import ResearchSearch from "@/app/research/research-search";
import TechnologyBrowser from "@/app/research/technology-browser";
import { EmptyState, ErrorState, LoadingState, ScopeNote, SeverityBadge, SyncStamp } from "@/app/research/primitives";
import { indexHref, researchDate, type ResearchDashboard } from "@/lib/models/research";
import { useBookmarks, useResearchData } from "@/lib/viewmodels/use-research";

const days = "30";
const rubric = [
  { severity: "Critical", range: "9.0–10.0", guidance: "Review first" },
  { severity: "High", range: "7.0–8.9", guidance: "Prioritize review" },
  { severity: "Medium", range: "4.0–6.9", guidance: "Assess the context" },
  { severity: "Low", range: "0.1–3.9", guidance: "Track and plan" },
];

export default function Dashboard() {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const overview = useResearchData<ResearchDashboard>(`/api/research/dashboard?days=${days}`, 60000);

  return <div className="dashboard-page">
    <TechnologyBrowser data={overview.data} days={days} />

    <section className="dashboard-hero" aria-labelledby="dashboard-heading">
      <div className="dashboard-hero-copy">
        <h1 id="dashboard-heading">Search vulnerabilities</h1>
        <p>Find a CVE or product and check affected versions, severity, and sources.</p>
        <ResearchSearch className="dashboard-search" label="Search by product, CVE ID, or a word" placeholder="Product, vendor, or CVE ID" buttonLabel="Search records" value={draft} onChange={setDraft} onSearch={(q) => router.push(indexHref({ q }, undefined, new URLSearchParams(location.search)))} />
      </div>
      <Link className="dashboard-hero-collection" href={indexHref({ days })}>
        <span className="hero-collection-icon"><Icon name="clock" size={20} /></span>
        <div>
          <h2>Published in the past 30 days</h2>
          <strong>{overview.data?.summary.published.toLocaleString() ?? "—"}</strong>
        </div>
        <Icon name="arrow" className="hero-collection-arrow" size={18} />
      </Link>
    </section>

    <DashboardOverview overview={overview} />
  </div>;
}

function DashboardOverview({ overview }: { overview: ReturnType<typeof useResearchData<ResearchDashboard>> }) {
  const { data, loading, refreshing, error, reload, checkedAt } = overview;
  const bookmarks = useBookmarks();
  const priorityCount = data?.severities.reduce(
    (count, band) => band.severity === "Critical" || band.severity === "High" ? count + band.count : count,
    0,
  );

  return <>
    <section className="dashboard-metrics" aria-label="NVD collection snapshot">
      <div className="dashboard-metric">
        <span className="metric-icon"><Icon name="database" size={19} /></span>
        <div><h2>Indexed CVEs</h2><strong>{data?.scope.count.toLocaleString() ?? "—"}</strong></div>
        {data && <SyncStamp scope={data.scope} />}
      </div>
      <Link className="dashboard-metric metric-priority" href={indexHref({ days, severity: "critical-high" })}>
        <span className="metric-icon"><Icon name="warning" size={19} /></span>
        <div><h2>Critical &amp; high</h2><strong>{priorityCount?.toLocaleString() ?? "—"}</strong></div>
        <small>Published in the past 30 days</small>
        <Icon name="arrow" className="metric-arrow" size={16} />
      </Link>
    </section>

    <section className="start-here" aria-labelledby="start-heading">
      <h2 id="start-heading" className="sr-only">Quick actions</h2>
      <div className="start-paths">
        <Link href="/?panel=inventory" className="start-path start-path-inventory"><Icon name="layers" size={17} />Check my products</Link>
      </div>
    </section>

    <div className="dashboard-feed-meta"><span className={`feed-live ${error ? "feed-unavailable" : ""}`} role="status"><i className={refreshing ? "pulse" : ""} />{refreshing ? "Refreshing the collection…" : error ? data ? "Showing the last available feed" : "Feed unavailable" : "FROM THE COLLECTION"}</span><span>{checkedAt && <>Checked <time dateTime={checkedAt}>{new Date(checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time> · </>}Updates every minute</span></div>
    {error && <ErrorState message={error} retry={reload} />}

    <div className="dashboard-content-grid">
      <section className="panel recent-panel" aria-labelledby="latest-heading">
        <div className="panel-heading"><h2 id="latest-heading">Latest updates</h2><Link className="text-link" href={indexHref({ days, basis: "modified", sort: "modified" })}>See all updates <Icon name="arrow" size={15} /></Link></div>
        <p className="panel-subtitle">Most recently modified NVD records.</p>
        {error && !data ? null : loading ? <LoadingState label="Opening the latest research records…" /> : !data?.latest.length ? <EmptyState title="Your collection starts here.">Search for a product or CVE to get started.</EmptyState> : <div className="briefing-records">{data.latest.map((record) => <article className={`briefing-record record-${record.severity.toLowerCase()}`} key={record.id}>
          <header><h3><Link className="cve-id" prefetch={false} href={indexHref({ days, basis: "modified", sort: "modified" }, record.id)}>{record.id}</Link></h3><SeverityBadge severity={record.severity} score={record.score} /></header>
          <p className="record-product" title={record.products[0]}>{record.products[0] || "Product unspecified"}{record.knownExploited && <span className="kev-tag">CISA KEV</span>}</p>
          <Link className="record-description" prefetch={false} href={indexHref({ days, basis: "modified", sort: "modified" }, record.id)}>{record.description}</Link>
          <footer><span>UPDATED <time dateTime={record.lastModified}>{researchDate(record.lastModified, true)}</time></span><ChatbotLink cves={record.id} className="record-ai" aria-label={`Ask Zen about ${record.id}`}><Icon name="chat" size={16} /><span>Ask Zen</span></ChatbotLink></footer>
        </article>)}</div>}
      </section>

      <aside className="dashboard-side" aria-label="Severity information">
        <CollectionProfile data={data} days={days} />
        <details className="risk-rubric"><summary>How to read the score <Icon name="plus" size={16} /></summary><p>CVSS v3 / v4 reference</p><dl>{rubric.map((band) => <div key={band.severity}><dt><span className={`severity-dot dot-${band.severity.toLowerCase()}`} />{band.severity}<small>{band.range}</small></dt><dd>{band.guidance}</dd></div>)}</dl><p>0.0 = None. Unscored = no assessment.<br />CVSS v2 uses different bands.</p></details>
      </aside>
    </div>

    {bookmarks.entries.length > 0 && <section className="panel dashboard-bookmarks" aria-labelledby="bookmarks-heading"><div className="panel-heading"><div><span className="eyebrow">YOUR ONGOING RESEARCH</span><h2 id="bookmarks-heading">Saved for a closer look.</h2></div><span className="domain-period">{bookmarks.entries.length} bookmarked</span></div><div className="bookmark-list">{bookmarks.entries.slice(0, 5).map((entry) => <Link key={entry.id} href={indexHref({ days }, entry.id)}><span className="bookmark-glyph"><Icon name="bookmark" size={17} /></span><div><strong>{entry.id}</strong><small>{entry.cachedRecord?.products[0] || "Product unspecified"}</small></div><SeverityBadge severity={entry.cachedRecord?.severity || "Unknown"} /></Link>)}</div></section>}
    <ScopeNote scope={data?.scope} />
  </>;
}
