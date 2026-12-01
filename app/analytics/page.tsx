import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Vulnerability Signals",
  description: "Review severity, affected vendors, and weakness trends across current NVD CVE results.",
};

export default function AnalyticsPage() {
  redirect("/");
}
