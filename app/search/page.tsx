import Workspace from "../views/workspace-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CVE Index",
  description: "Search and filter recent CVE disclosures by product, severity, weakness, or identifier.",
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cweId?: string; days?: string }>;
}) {
  const { q = "", cweId = "", days = "30" } = await searchParams;
  return <Workspace page="search" initialQuery={q} initialCweId={cweId} initialDays={days} />;
}
