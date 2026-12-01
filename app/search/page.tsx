import { Suspense } from "react";
import CveIndex from "@/app/research/cve-index";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CVE Index",
  description: "Search and filter recent CVE disclosures by product, severity, weakness, or identifier.",
  robots: { index: false, follow: true },
};

export default function SearchPage() {
  return <Suspense fallback={<p role="status">Opening the CVE Index…</p>}><CveIndex /></Suspense>;
}
