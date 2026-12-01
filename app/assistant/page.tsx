import { Suspense } from "react";
import AiAssistance from "@/app/research/ai-assistance";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Assistance",
  description: "Ask evidence-grounded questions about current CVEs with citations to consulted NVD records.",
  robots: { index: false, follow: false },
};

export default function AssistantPage() {
  return <Suspense fallback={<p role="status">Opening AI Assistance…</p>}><AiAssistance /></Suspense>;
}
