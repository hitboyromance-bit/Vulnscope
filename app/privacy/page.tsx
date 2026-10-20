import type { Metadata } from "next";
import { getLegalSiteDetails } from "@/lib/services/site-config-service";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How VulnScope handles browser-local data, vulnerability searches, and AI research requests.",
};

export default function PrivacyPage() {
  const { operator, privacyEmail } = getLegalSiteDetails();
  return (
    <main className="legal-page">
      <a href="/">← Back to VulnScope</a>
      <p className="eyebrow">VULNSCOPE · PRIVACY</p>
      <h1>Privacy policy</h1>
      <p>Last updated: October 19, 2026</p>
      <p>This policy describes the current VulnScope application, operated by {operator}. It should be reviewed against the operator’s jurisdiction and practices before public launch.</p>

      <h2>Information stored in your browser</h2>
      <p>VulnScope does not require an account. Inventory entries, watchlist items, saved searches, alerts, and locally observed CVE changes are stored in this browser using local storage. They are not synchronized to a VulnScope account or server. Clearing browser site data removes them. Do not enter confidential asset details if others can access this browser profile.</p>
      <p>The current application does not use advertising, analytics, or tracking cookies. It may use essential browser storage for the features described above.</p>

      <h2>Searches and external services</h2>
      <p>When you search the CVE index, the request is sent to VulnScope and relevant search terms are used to request public records from the National Vulnerability Database (NVD). NVD’s handling of requests is governed by its own policies.</p>
      <p>If you use the AI research desk, your question and retrieved CVE context are sent from the VulnScope server to the configured AI provider (Anthropic or Google, depending on server configuration). Do not include secrets, personal information, or sensitive internal details in prompts. Those providers process data under their own terms and privacy policies.</p>

      <h2>Server and operational data</h2>
      <p>The hosting provider may process connection and security logs, such as IP address, request time, and requested URL, to operate and protect the service. VulnScope does not currently provide an account-based retention or deletion control. Contact the site operator for questions about hosting logs or this policy.</p>

      <h2>Children and changes</h2>
      <p>This technical vulnerability-information service is not directed to children. This policy should be reviewed and updated when the operator, hosting, AI providers, data practices, or applicable legal requirements change.</p>

      <h2>Privacy contact</h2>
      {privacyEmail
        ? <p>For privacy questions, contact <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a>.</p>
        : <p className="legal-launch-warning">Launch configuration required: set SITE_OPERATOR_NAME and PRIVACY_CONTACT_EMAIL to identify the operator and publish a monitored privacy contact.</p>}
      <p><a href="/terms">Read the terms of use</a>.</p>
    </main>
  );
}