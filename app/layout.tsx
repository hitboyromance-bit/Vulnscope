import type { Metadata } from "next";
import StorageConsent from "@/app/components/storage-consent";
import ResearchShell from "@/app/research/research-shell";
import WorkspaceProvider from "@/app/components/workspace-provider";
import { getPublicSiteUrl } from "@/lib/services/site-config-service";
import "./studio-ui.css";

export const metadata: Metadata = {
  metadataBase: getPublicSiteUrl(),
  title: {
    default: "VulnoScope — Vulnerability Research Workspace",
    template: "%s | VulnoScope",
  },
  description: "Research vulnerabilities across computing domains. Connect NVD records, CVE identifiers, MITRE weaknesses, OWASP context, and evidence-grounded AI assistance.",
  applicationName: "VulnoScope",
  openGraph: {
    type: "website",
    siteName: "VulnoScope",
    title: "VulnoScope — Vulnerability Research Workspace",
    description: "Evidence-led vulnerability intelligence: CVE details, severity, affected products, and remediation context.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VulnoScope — evidence-led vulnerability intelligence" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "VulnoScope — Vulnerability Research Workspace",
    description: "Evidence-led vulnerability intelligence based on public NVD records.",
    images: ["/opengraph-image"],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><link rel="preload" href="/fonts/manrope-variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous" /><script dangerouslySetInnerHTML={{ __html: 'try{document.documentElement.dataset.theme=localStorage.getItem("vulnoscope.research-theme")==="dark"?"dark":"light"}catch{document.documentElement.dataset.theme="light"}' }} /></head>
      <body className="site-theme">
        <WorkspaceProvider><ResearchShell>{children}</ResearchShell></WorkspaceProvider>
        <StorageConsent />
      </body>
    </html>
  );
}
