import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sources and Settings",
  description: "Learn how VulnoScope sources public CVE data and configures server-side research providers.",
  robots: { index: false, follow: true },
};

export default function SettingsPage() {
  redirect("/?panel=sources");
}
