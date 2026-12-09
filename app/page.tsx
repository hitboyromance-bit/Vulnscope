import Dashboard from "@/app/research/dashboard";
import { legacyChatbotHref, resultsHref } from "@/lib/models/research";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  if (query.view === "records" || query.view === "assistant") {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "view" || value === undefined) continue;
      for (const entry of Array.isArray(value) ? value : [value]) params.append(key, entry);
    }
    redirect(query.view === "records" ? resultsHref(params) : legacyChatbotHref(params));
  }
  return <Suspense fallback={null}><Dashboard /></Suspense>;
}
