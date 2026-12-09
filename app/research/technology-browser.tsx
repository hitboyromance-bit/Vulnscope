"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Icon from "@/app/research/research-icon";
import { domains, indexHref, type DomainId, type ResearchDashboard } from "@/lib/models/research";
import { subcategoriesFor } from "@/lib/models/research-subcategories";

export default function TechnologyBrowser({ data, days }: { data: ResearchDashboard | null; days: string }) {
  const params = useSearchParams();
  const domain = domains.find(({ id }) => id === params.get("technology")) ?? domains[0];
  const label = domain.id === "unclassified" ? "Needs review" : domain.label;

  function select(id: DomainId) {
    const target = new URL(location.href);
    if (id === "web") target.searchParams.delete("technology");
    else target.searchParams.set("technology", id);
    window.history.replaceState(null, "", target);
  }

  return (
    <section className="technology-browser" id="browse-technology" aria-labelledby="technology-heading">
      <div className="panel-heading">
        <h2 id="technology-heading">Browse by technology</h2>
        <span className="domain-period">Past 30 days</span>
      </div>
      <div className="technology-selector" role="group" aria-label="Technology domains">
        {domains.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-pressed={id === domain.id} onClick={() => select(id)}>
            <Icon name={icon} size={15} />{id === "unclassified" ? "Needs review" : label}
          </button>
        ))}
      </div>
      <section className="technology-category-panel" aria-labelledby="selected-technology-heading">
        <div className="panel-heading">
          <h3 id="selected-technology-heading">{label}</h3>
          <Link className="text-link" href={indexHref({ days, domain: domain.id })}>View results <Icon name="arrow" size={15} /></Link>
        </div>
        <div className="subcategory-grid">
          {subcategoriesFor(domain.id).map(({ id, label, icon }) => {
            const count = data?.subcategories?.find((row) => row.id === id)?.count ?? 0;
            return (
              <Link className="subcategory-tile" key={id} href={indexHref({ days, domain: domain.id, subcategory: id })}>
                <span className="technology-icon"><Icon name={icon} size={19} /></span>
                <span><strong>{label}</strong>{data && <small>{count.toLocaleString()} {count === 1 ? "CVE" : "CVEs"}</small>}</span>
                <Icon name="arrow" className="category-arrow" size={17} />
              </Link>
            );
          })}
        </div>
      </section>
    </section>
  );
}
