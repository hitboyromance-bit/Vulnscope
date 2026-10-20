import type { Metadata } from "next";
import StorageConsent from "@/app/components/storage-consent";
import { getPublicSiteUrl } from "@/lib/services/site-config-service";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: getPublicSiteUrl(),
  title: {
    default: "VulnScope — The Security Brief",
    template: "%s | VulnScope",
  },
  description: "Explore current CVE disclosures, severity, affected products, and remediation context grounded in public NVD records.",
  applicationName: "VulnScope",
  openGraph: {
    type: "website",
    siteName: "VulnScope",
    title: "VulnScope — The Security Brief",
    description: "Evidence-led vulnerability intelligence: CVE details, severity, affected products, and remediation context.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VulnScope — evidence-led vulnerability intelligence" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "VulnScope — The Security Brief",
    description: "Evidence-led vulnerability intelligence based on public NVD records.",
    images: ["/opengraph-image"],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <StorageConsent />
      </body>
    </html>
  );
}
