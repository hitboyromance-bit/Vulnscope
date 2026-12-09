import type { Metadata } from "next";
import { Suspense } from "react";
import CveIndex from "@/app/research/cve-index";

export const metadata: Metadata = { title: "CVE results" };

export default function ResultsPage() {
  return <Suspense fallback={null}><CveIndex /></Suspense>;
}
