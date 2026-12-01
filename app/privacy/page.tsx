import type { Metadata } from "next";
import { getLegalSiteDetails } from "@/lib/services/site-config-service";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How VulnoScope handles browser-local data, vulnerability searches, and AI research requests.",
};

export default function PrivacyPage() {
  const { operator, privacyEmail } = getLegalSiteDetails();
  return (
    <main className="legal-page">
      <a href="/">← Back to VulnoScope</a>
      <p className="eyebrow">VULNOSCOPE · PRIVACY</p>
      <h1>Privacy policy</h1>
      <p>Last updated: November 11, 2026</p>
      <p>This policy describes the current VulnoScope application, operated by {operator}. It should be reviewed against the operator’s jurisdiction and practices before public launch.</p>

      <h2>Information stored in your browser</h2>
      <p>Theme preferences and AI conversation history are saved in this browser. Conversations are scoped to the selected workspace and are not synchronized with team members. Use Clear local chat history in AI Assistance to remove saved conversations for that workspace. Clearing browser site data removes local preferences and any older stored appearance selections.</p>
      <p>You can browse without an account. Guest inventory, watchlists, searches, alerts, and observed CVE changes use browser local storage. Signing in opens a separate server-backed workspace. Its inventory, triage notes, and saved searches synchronize between devices and are readable by its members. Guest data is uploaded only when you choose to import it. Indexed inventory checks send the submitted inventory to this application’s server for comparison.</p>
      <p>Shared documents are cached in this browser while signed in. Guest data is restored on sign-out. Unsaved or conflicting shared edits may remain as recovery copies in browser storage until saved or explicitly reloaded. Clear site data on shared devices after signing out.</p>
      <p>The current application does not use advertising, analytics, or tracking cookies. It may use essential browser storage for the features described above.</p>

      <h2>Accounts and shared workspaces</h2>
      <p>The server stores your email, name, a salted password hash, hashed session and invitation tokens, membership permissions, shared documents, comments, monitoring preferences, notifications, and activity history. A secure HTTP-only session cookie supports sign-in. Invitations are bound to an email address; email ownership is not independently verified. Owners should verify collaborators before granting access. Workspace content persists until removed by an authorized member or the operator. Activity, notifications, monitoring runs, and daily snapshots have a rolling 90-day retention period when the worker runs; displayed lists may be shorter. Hosting backups may retain earlier copies under the operator’s backup policy. Contact the operator to request account or workspace deletion or account recovery.</p>
      <h2>Searches and external services</h2>
      <p>When you search the CVE index, the request is sent to VulnoScope and relevant search terms are used to request public records from the National Vulnerability Database (NVD). NVD’s handling of requests is governed by its own policies.</p>
      <p>If you use the AI research desk, your question and retrieved CVE context are sent from the VulnoScope server to the configured AI provider (Anthropic or Google, depending on server configuration). Do not include secrets, personal information, or sensitive internal details in prompts. Those providers process data under their own terms and privacy policies.</p>

      <h2>Server and operational data</h2>
      <p>The hosting provider may process connection and security logs, such as IP address, request time, and requested URL, to operate and protect the service. Application rate limits use hashed identifiers with expiring counters. Vendor advisory excerpts may be fetched from approved public vendor sites and supplied alongside NVD records to the configured AI provider when you request research. Inventory, comments, and private triage notes are not included in AI context by the application; anything you type into a prompt is sent to the provider. Contact the operator for questions about hosting logs or this policy.</p>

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
