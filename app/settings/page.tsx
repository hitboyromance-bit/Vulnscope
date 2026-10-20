import Workspace from "../views/workspace-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sources and Settings",
  description: "Learn how VulnScope sources public CVE data and configures server-side research providers.",
  robots: { index: false, follow: true },
};

export default function SettingsPage() {
  return <Workspace page="settings" />;
}
