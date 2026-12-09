"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/app/research/research-icon";
import { indexHref, severityLabel, type ResearchDashboard } from "@/lib/models/research";

const bands = ["Critical", "High", "Medium", "Low", "None", "Unknown"] as const;

type Band = (typeof bands)[number];

export default function CollectionProfile({ data, days }: {
  data: ResearchDashboard | null;
  days: string;
}) {
  const [selected, setSelected] = useState<Band | null>(null);
  const counts = new Map(data?.severities.map(({ severity, count }) => [severity, count]));
  const segments = bands.map((id) => ({ id, count: counts.get(id) ?? 0 }));
  const largest = segments.reduce((best, item) => item.count > best.count ? item : best);
  const active = segments.find(({ id }) => id === selected) ?? largest;
  const total = data?.summary.published ?? 0;
  const share = total ? Math.round(active.count / total * 100) : 0;

  return (
    <section className="collection-profile" aria-labelledby="collection-profile-heading">
      <div className="collection-profile-heading">
        <h2 id="collection-profile-heading">Severity profile</h2>
        <span>Past {days} days</span>
      </div>
      {total > 0 && largest.count > 0 ? (
        <>
          <div className="profile-chart" role="group" aria-label="Select a severity">
            {segments.map((band) => {
              const label = severityLabel(band.id);
              return (
                <button
                  key={band.id}
                  type="button"
                  className={"profile-band profile-band-" + band.id.toLowerCase()}
                  aria-label={label + ", " + band.count.toLocaleString() + " records"}
                  aria-pressed={band.id === active.id}
                  onClick={() => setSelected(band.id)}
                >
                  <span className="profile-band-caption" aria-hidden="true">{label}</span>
                  <span className="profile-band-slot" aria-hidden="true">
                    <span className="profile-band-fill" style={{ width: band.count / total * 100 + "%" }} />
                  </span>
                  <span className="profile-band-count" aria-hidden="true">{band.count.toLocaleString()}</span>
                </button>
              );
            })}
          </div>
          <div className="profile-selection">
            <div aria-live="polite">
              <strong>{active.count.toLocaleString()}</strong>
              <span>{severityLabel(active.id)} · {share}% of {total.toLocaleString()} records</span>
            </div>
            <Link className="profile-index-link" href={indexHref({ days, severity: active.id })}>
              Browse <span className="sr-only">{severityLabel(active.id)} CVEs</span> <Icon name="arrow" size={15} />
            </Link>
          </div>
        </>
      ) : (
        <p className="profile-empty">{data?.summary.published === 0 ? "No records were published in this period." : "Severity counts will appear when the collection is available."}</p>
      )}
    </section>
  );
}
