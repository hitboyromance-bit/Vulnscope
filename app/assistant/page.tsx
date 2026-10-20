import Workspace from "../views/workspace-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Research Desk",
  description: "Ask evidence-grounded questions about current CVEs with citations to consulted NVD records.",
  robots: { index: false, follow: false },
};

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ cve?: string; question?: string }>;
}) {
  const { cve = "", question = "" } = await searchParams;
  return <Workspace page="assistant" initialCve={cve} initialQuestion={question} />;
}
