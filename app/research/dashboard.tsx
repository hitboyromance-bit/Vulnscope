"use client";
import Link from "next/link";
import Icon from "@/app/research/research-icon";
import { EmptyState, ErrorState, LoadingState, ScopeNote, SeverityBadge, SyncStamp } from "@/app/research/primitives";
import { domains, indexHref, researchDate, severityLabel, type ResearchDashboard } from "@/lib/models/research";
import { useBookmarks, useResearchData } from "@/lib/viewmodels/use-research";

const days = "30";
const severities = ["Critical", "High", "Medium", "Low", "None", "Unknown"];
const rubric = [
  { severity: "Critical", range: "9.0–10.0", guidance: "Review first" },
  { severity: "High", range: "7.0–8.9", guidance: "Prioritize review" },
  { severity: "Medium", range: "4.0–6.9", guidance: "Assess the context" },
  { severity: "Low", range: "0.1–3.9", guidance: "Track and plan" },
];

const browseGuides: Record<string, { plain: string; examples: { label: string; query: string }[] }> = {
  web: { plain: "Websites, portals, and browsers", examples: [{ label: "Browsers", query: "browser" }, { label: "Web servers", query: "server" }, { label: "Site platforms", query: "wordpress" }] },
  networking: { plain: "Routers, firewalls, VPN, and DNS", examples: [{ label: "Firewalls", query: "firewall" }, { label: "VPN", query: "vpn" }, { label: "DNS", query: "dns" }] },
  os: { plain: "Computers, servers, and system software", examples: [{ label: "Windows", query: "windows" }, { label: "Linux", query: "linux" }, { label: "macOS", query: "macos" }] },
  databases: { plain: "Data stores and database platforms", examples: [{ label: "PostgreSQL", query: "postgresql" }, { label: "MySQL", query: "mysql" }, { label: "MongoDB", query: "mongodb" }] },
  embedded: { plain: "Connected devices and device software", examples: [{ label: "Firmware", query: "firmware" }, { label: "Cameras", query: "camera" }, { label: "Controllers", query: "controller" }] },
  cloud: { plain: "Cloud systems, containers, and virtual machines", examples: [{ label: "Containers", query: "container" }, { label: "Kubernetes", query: "kubernetes" }, { label: "VMware", query: "vmware" }] },
  mobile: { plain: "Phones, tablets, and mobile apps", examples: [{ label: "Android", query: "android" }, { label: "Apple", query: "ios" }, { label: "Mobile apps", query: "mobile" }] },
  hardware: { plain: "Processors, firmware, and physical devices", examples: [{ label: "Processors", query: "processor" }, { label: "BIOS / UEFI", query: "uefi" }, { label: "Chipsets", query: "chipset" }] },
  libraries: { plain: "Software building blocks and developer tools", examples: [{ label: "Frameworks", query: "framework" }, { label: "Packages", query: "package" }, { label: "Build tools", query: "build" }] },
  unclassified: { plain: "Records without enough reliable product evidence", examples: [] },
};

export default function Dashboard() {
  const { data, loading, refreshing, error, reload, checkedAt } = useResearchData<ResearchDashboard>(`/api/research/dashboard?days=${days}`, 60000);
  const bookmarks = useBookmarks();

  return <div className="dashboard-page">
    <section className="dashboard-hero" aria-labelledby="dashboard-heading">
      <div className="dashboard-hero-copy">
        <span className="eyebrow">PUBLIC VULNERABILITY RESEARCH</span>
        <h1 id="dashboard-heading">Find the risk that<br />matters<span className="heading-period">.</span></h1>
        <p>Start with a product you use, an urgent risk, or a technology you want to understand. VulnoScope keeps the public evidence in one place.</p>
        <form className="dashboard-search" action="/search" role="search">
          <Icon name="search" size={20} />
          <label className="sr-only" htmlFor="dashboard-search">Search by product, CVE ID, or a word</label>
          <input id="dashboard-search" name="q" placeholder="Search a product, CVE ID, or word" maxLength={120} aria-keyshortcuts="Control+K Meta+K" />
          <kbd className="dashboard-search-shortcut" aria-hidden="true">Ctrl+K / ⌘K</kbd>
          <input type="hidden" name="days" value="30" />
          <button className="button primary" type="submit">Search records <Icon name="arrow" size={15} /></button>
        </form>
        <p className="search-helper">Try &quot;Chrome&quot;, &quot;CVE-2026-1234&quot;, or &quot;firewall&quot;. <Link href="/search">Open the full CVE Index</Link></p>
      </div>
      <div className="dashboard-hero-signal" aria-label="Collection at a glance">
        <span className="eyebrow">COLLECTION AT A GLANCE</span>
        <strong>{loading || !data ? "-" : data.summary.published.toLocaleString()}</strong>
        <span>new public disclosures<br />in the past 30 days</span>
        <div><span>{data ? data.scope.count.toLocaleString() : "-"}</span> collected NVD records</div>
      </div>
    </section>

    <section className="start-here" aria-labelledby="start-heading">
      <div className="section-intro"><span className="eyebrow">START HERE</span><h2 id="start-heading">Choose the path that fits your question.</h2><p>You can always change your mind. Your search and filters stay visible as you explore.</p></div>
      <div className="start-paths">
        <Link href="/?panel=inventory" className="start-path path-products"><Icon name="layers" size={22} /><div><strong>Check my products</strong><span>Add a product and compare it with the collection.</span></div><Icon name="arrow" size={16} /></Link>
        <Link href={indexHref({ days, severity: "critical-high" })} className="start-path path-urgent"><Icon name="warning" size={22} /><div><strong>See urgent risks</strong><span>Review critical and high severity records first.</span></div><Icon name="arrow" size={16} /></Link>
        <a href="#browse-technology" className="start-path path-browse"><Icon name="grid" size={22} /><div><strong>Browse technology</strong><span>Follow a plain-language technology map.</span></div><Icon name="arrow" size={16} /></a>
        <Link href="/assistant" className="start-path path-assistant"><Icon name="spark" size={22} /><div><strong>Ask a question</strong><span>Get help reading public vulnerability evidence.</span></div><Icon name="arrow" size={16} /></Link>
      </div>
    </section>

    <section className="technology-map" id="browse-technology" aria-labelledby="technology-heading">
      <div className="panel-heading"><div><span className="eyebrow">BROWSE TECHNOLOGY</span><h2 id="technology-heading">Follow the systems you recognize.</h2></div><span className="domain-period">New disclosures - past 30 days</span></div>
      <p className="browse-explainer">Choose a broad area, then use a familiar product type to narrow the list. Every result keeps its filters visible.</p>
      <div className="technology-grid">{domains.map((domain) => {
        const guide = browseGuides[domain.id]; const count = data?.domains.find((row) => row.id === domain.id)?.count || 0;
        return <article key={domain.id} className={`technology-card ${domain.id === "unclassified" ? "needs-review-card" : ""}`}>
          <div className="technology-card-heading"><span className="technology-icon"><Icon name={domain.icon} size={20} /></span><div><Link prefetch={false} href={indexHref({ days, domain: domain.id })}><strong>{domain.id === "unclassified" ? "Needs review" : domain.label}</strong></Link><span>{loading ? "Reading collection..." : `${count.toLocaleString()} records`}</span></div><Link className="technology-open" prefetch={false} href={indexHref({ days, domain: domain.id })} aria-label={`Browse ${domain.id === "unclassified" ? "needs review" : domain.label}`}><Icon name="arrow" size={14} /></Link></div>
          <p>{guide.plain}</p>
          {guide.examples.length ? <div className="subcategory-links">{guide.examples.map((example) => <Link key={example.label} prefetch={false} href={indexHref({ days, domain: domain.id, q: example.query })}>{example.label}</Link>)}</div> : <Link className="review-link" prefetch={false} href={indexHref({ days, domain: domain.id })}>Why is this here? <Icon name="arrow" size={13} /></Link>}
        </article>;
      })}</div>
    </section>
    <div className="page-title-row dashboard-title">
      <div><span className="eyebrow">PUBLIC RECORDS. CONNECTED CONTEXT.</span><h1>Research overview<span className="heading-period">.</span></h1><p>A clearer path from the latest vulnerability updates to your next investigation.</p></div>
      <div className="studio-collection"><span className="eyebrow">THE COLLECTION</span><strong>{data ? data.scope.count.toLocaleString() : "—"}</strong><span>collected NVD records</span></div>
    </div>

    <section className="panel domain-overview" aria-labelledby="domain-heading">
      <div className="panel-heading"><div><span className="eyebrow">COMPUTING DOMAINS</span><h2 id="domain-heading">Explore by domain</h2></div><span className="domain-period">New disclosures · past 30 days</span></div>
      <div className="domain-atlas">
        <div className="domain-card-grid">{domains.map((domain) => <Link key={domain.id} prefetch={false} href={indexHref({ days, domain: domain.id })} className="domain-card"><span className="domain-icon"><Icon name={domain.icon} size={20} /></span><div><strong>{domain.label}</strong><span>{loading ? "Reading collection…" : data ? `${(data.domains.find((d) => d.id === domain.id)?.count || 0).toLocaleString()} records` : "Unavailable"}</span></div><Icon name="arrow" size={14} /></Link>)}</div>
      </div>
    </section>

    <div className="dashboard-feed-meta"><span className={`feed-live ${error ? "feed-unavailable" : ""}`} role="status"><i className={refreshing ? "pulse" : ""} />{refreshing ? "Refreshing the collection…" : error ? data ? "Showing the last available feed" : "Feed unavailable" : "FROM THE COLLECTION"}</span><span>{checkedAt && <>Checked <time dateTime={checkedAt}>{new Date(checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time> · </>}Updates every minute</span></div>
    {error && <ErrorState message={error} retry={reload} />}

    <div className="dashboard-content-grid">
      <section className="panel recent-panel" aria-labelledby="latest-heading">
        <div className="panel-heading"><div><span className="eyebrow">THE RESEARCH BRIEFING</span><h2 id="latest-heading">Latest record updates.</h2></div><Link className="text-link" href={indexHref({ days, basis: "modified", sort: "modified" })}>Full index <Icon name="arrow" size={15} /></Link></div>
        <p className="panel-subtitle">Newest NVD modifications first, including updates to older publications.</p>
        {error && !data ? null : loading ? <LoadingState label="Opening the latest research records…" /> : !data?.latest.length ? <EmptyState title="Your collection starts here.">Search or refresh the CVE Index to begin collecting vulnerability records.</EmptyState> : <div className="briefing-records">{data.latest.map((record) => <article className={`briefing-record record-${record.severity.toLowerCase()}`} key={record.id}>
          <header><h3><Link className="cve-id" prefetch={false} href={indexHref({ days, basis: "modified", sort: "modified" }, record.id)}>{record.id}</Link></h3><SeverityBadge severity={record.severity} score={record.score} /></header>
          <p className="record-product" title={record.products[0]}>{record.products[0] || "Product unspecified"}{record.knownExploited && <span className="kev-tag">CISA KEV</span>}</p>
          <Link className="record-description" prefetch={false} href={indexHref({ days, basis: "modified", sort: "modified" }, record.id)}>{record.description}</Link>
          <footer><span>UPDATED <time dateTime={record.lastModified}>{researchDate(record.lastModified, true)}</time></span><Link prefetch={false} href={`/assistant?cve=${record.id}`} className="record-ai" aria-label={`Ask AI about ${record.id}`}><Icon name="spark" size={16} /><span>Ask AI</span></Link></footer>
        </article>)}</div>}
      </section>

      <aside className="panel severity-panel" aria-labelledby="risk-heading">
        <div className="panel-heading"><div><span className="eyebrow">THE 30-DAY PICTURE</span><h2 id="risk-heading">A view of severity.</h2></div><Icon name="sliders" size={19} /></div>
        <div className="risk-total"><strong>{loading || !data ? "—" : data.summary.published.toLocaleString()}</strong><span>new disclosures in this collection</span></div>
        <div className="severity-legend">{severities.map((severity) => {
          const count = data?.severities.find((s) => s.severity === severity)?.count || 0;
          const share = data?.summary.published ? count / data.summary.published * 100 : 0;
          return <Link key={severity} href={indexHref({ days, severity })}><span className={`severity-dot dot-${severity.toLowerCase()}`} /><span>{severityLabel(severity)}</span><strong>{loading || !data ? "—" : count.toLocaleString()}</strong><small>{Math.round(share)}%</small><span className="severity-track" aria-hidden="true"><i className={`stack-${severity.toLowerCase()}`} style={{ width: `${share}%` }} /></span></Link>;
        })}</div>
        <details className="risk-rubric"><summary>How to read the score <Icon name="plus" size={16} /></summary><p>CVSS v3 / v4 reference</p><dl>{rubric.map((band) => <div key={band.severity}><dt><span className={`severity-dot dot-${band.severity.toLowerCase()}`} />{band.severity}<small>{band.range}</small></dt><dd>{band.guidance}</dd></div>)}</dl><p>0.0 = None. Unscored = no assessment.<br />CVSS v2 uses different bands.</p></details>
        <p className="panel-footnote">A score is a starting point. Confirm affected versions and your exposure before choosing an action.</p>
      </aside>
    </div>

    {bookmarks.entries.length > 0 && <section className="panel dashboard-bookmarks" aria-labelledby="bookmarks-heading"><div className="panel-heading"><div><span className="eyebrow">YOUR ONGOING RESEARCH</span><h2 id="bookmarks-heading">Saved for a closer look.</h2></div><span className="domain-period">{bookmarks.entries.length} bookmarked</span></div><div className="bookmark-list">{bookmarks.entries.slice(0, 5).map((entry) => <Link key={entry.id} href={indexHref({ days }, entry.id)}><span className="bookmark-glyph"><Icon name="bookmark" size={17} /></span><div><strong>{entry.id}</strong><small>{entry.cachedRecord?.products[0] || "Product unspecified"}</small></div><SeverityBadge severity={entry.cachedRecord?.severity || "Unknown"} /></Link>)}</div></section>}
    <div className="dashboard-collection-status"><SyncStamp scope={data?.scope} /><span>Collected NVD records · partial catalog</span></div>
    <ScopeNote scope={data?.scope} />
  </div>;
}
