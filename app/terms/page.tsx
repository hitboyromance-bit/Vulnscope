import type { Metadata } from "next";
import { getLegalSiteDetails } from "@/lib/services/site-config-service";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "Terms and limitations for using VulnoScope vulnerability information and research tools.",
};

export default function TermsPage() {
  const { operator, jurisdiction, privacyEmail: contact } = getLegalSiteDetails();
  return (
    <main className="legal-page">
      <a href="/">← Back to VulnoScope</a>
      <p className="eyebrow">VULNOSCOPE · TERMS</p>
      <h1>Terms of use</h1>
      <p>Last updated: November 4, 2026</p>
      <p>These terms apply to VulnoScope, operated by {operator}. Review them with qualified counsel and complete the operator-specific launch details before public launch.</p>

      <h2>Informational service</h2>
      <p>VulnoScope presents vulnerability information from NVD and other linked sources. Information may be incomplete, delayed, or inaccurate. CVSS severity and product matching do not establish whether your organization is affected. AI-generated guidance can be wrong or out of date.</p>
      <p>Verify vulnerabilities, affected versions, and remediation with the relevant vendor advisories and authoritative records before taking action. VulnoScope is not professional security, legal, or incident-response advice and does not replace your own testing or review.</p>

      <h2>Your use of the service</h2>
      <p>Use the service lawfully and do not attempt to disrupt it, bypass safeguards, or submit information you are not authorized to share. You are responsible for protecting browser-local inventory and notes on devices or profiles accessible to others.</p>

      <h2>Third-party services and availability</h2>
      <p>Protect your account credentials and verify collaborators before sharing workspace access. Indexed matches and scheduled notifications depend on collected coverage and a running worker; they do not guarantee detection or delivery. Notifications are available inside the application. Historical views begin when collection starts and do not reconstruct earlier upstream history.</p>
      <p>The site depends on NVD, configured AI providers, and hosting services. These services may change, limit, or interrupt access and are governed by their own terms. VulnoScope may change or discontinue features.</p>

      <h2>No warranty</h2>
      <p>To the extent permitted by applicable law, the service and its information are provided “as is” and “as available,” without guarantees of completeness, accuracy, availability, or fitness for a particular purpose. These terms do not limit rights that cannot legally be excluded.</p>

      <h2>Operator and contact</h2>
      {jurisdiction && contact
        ? <p>These terms are governed by the laws of {jurisdiction}. For questions, contact <a href={`mailto:${contact}`}>{contact}</a>.</p>
        : <p className="legal-launch-warning">Launch configuration required: set SITE_OPERATOR_NAME, TERMS_JURISDICTION, and PRIVACY_CONTACT_EMAIL, then obtain jurisdiction-specific legal review.</p>}
      <p><a href="/privacy">Read the privacy policy</a>.</p>
    </main>
  );
}
