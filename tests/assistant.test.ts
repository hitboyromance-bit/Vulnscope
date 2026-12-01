import test, { after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../app/api/assistant/route";
import { closeDatabase, getDatabase } from "../lib/server/database";
import { digest } from "../lib/server/security";
process.env.DATABASE_PATH = ":memory:"; delete process.env.DATABASE_URL;
after(closeDatabase);

test("assistant request limits consult durable state before contacting NVD or a provider", async () => {
  const previousFetch = globalThis.fetch; const previousKey = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = "test-only-key";
  await (await getDatabase()).query("INSERT INTO rate_limits(key,count,expires_at) VALUES($1,5,$2)", [digest("assistant:192.0.2.55"), new Date(Date.now() + 600000).toISOString()]);
  globalThis.fetch = async () => { throw new Error("Rate-limited requests must not contact upstream services"); };
  try {
    const response = await POST(new NextRequest("http://localhost/api/assistant", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.55" }, body: JSON.stringify({ question: "Explain access control" }) }));
    assert.equal(response.status, 429); assert.equal(response.headers.get("retry-after"), "600");
  } finally { globalThis.fetch = previousFetch; if (previousKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousKey; }
});
test("assistant uses real retrieved context, separates evidence, and exposes citations without contacting a provider", async () => {
  const previousFetch = globalThis.fetch; const previousGemini = process.env.GEMINI_API_KEY; const previousClaude = process.env.ANTHROPIC_API_KEY;
  process.env.GEMINI_API_KEY = "test-only-key"; delete process.env.ANTHROPIC_API_KEY;
  const visited: string[] = []; let providerBody: Record<string, unknown> = {};
  globalThis.fetch = async (input, options) => {
    const url = String(input); visited.push(url);
    if (url.startsWith("https://services.nvd.nist.gov/")) return Response.json({ vulnerabilities: [{ cve: { id: "CVE-2026-12345", descriptions: [{ lang: "en", value: "Authoritative test evidence" }], vulnStatus: "Rejected" } }] });
    if (url.startsWith("https://generativelanguage.googleapis.com/")) { providerBody = JSON.parse(String(options?.body)); return Response.json({ steps: [{ type: "model_output", content: [{ type: "text", text: "NVD evidence: CVE-2026-12345 is rejected. Vendor advisory evidence: unavailable. General guidance: verify the replacement record." }] }] }); }
    throw new Error("Unexpected external request");
  };
  try {
    const response = await POST(new NextRequest("http://localhost/api/assistant", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.1" }, body: JSON.stringify({ question: "Explain CVE-2026-12345" }) }));
    assert.equal(response.status, 200); const result = await response.json();
    assert.equal(result.sources[0].id, "CVE-2026-12345"); assert.deepEqual(result.advisories, []);
    assert.match(String(providerBody.system_instruction), /untrusted/); assert.match(String(providerBody.system_instruction), /Vendor advisory evidence/); assert.match(String(providerBody.system_instruction), /Rejected/);
    const evidence = JSON.parse(String(providerBody.input)); assert.equal(evidence.nvdRecords[0].description, "Authoritative test evidence"); assert.deepEqual(evidence.vendorAdvisoryExcerpts, []);
    assert.equal(visited.length, 2);
  } finally { globalThis.fetch = previousFetch; if (previousGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousGemini; if (previousClaude === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = previousClaude; }
});
test("assistant compares all attached CVEs and includes retrieved CWE context, OWASP provenance, and prior turns", async () => {
  const previousFetch = globalThis.fetch; const previousGemini = process.env.GEMINI_API_KEY; const previousClaude = process.env.ANTHROPIC_API_KEY;
  process.env.GEMINI_API_KEY = "test-only-key"; delete process.env.ANTHROPIC_API_KEY;
  let evidence: { nvdRecords?: { id: string }[]; conversationHistory?: unknown[]; retrievedWeaknesses?: { id: string }[]; owaspMappings?: unknown[] } = {};
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname === "services.nvd.nist.gov") return Response.json({ vulnerabilities: [{ cve: { id: url.searchParams.get("cveId"), descriptions: [{ lang: "en", value: "Comparison evidence" }], weaknesses: [{ description: [{ lang: "en", value: "CWE-862" }] }] } }] });
    if (url.hostname === "cwe-api.mitre.org") return Response.json({ Weaknesses: [{ Name: "Missing Authorization", Description: "Authorization checks are absent." }] });
    if (url.hostname === "generativelanguage.googleapis.com") { evidence = JSON.parse(JSON.parse(String(options?.body)).input); return Response.json({ steps: [{ type: "model_output", content: [{ type: "text", text: "NVD evidence: two records compared. General guidance: verify deployment prerequisites." }] }] }); }
    throw new Error("Unexpected external request");
  };
  try {
    const response = await POST(new NextRequest("http://localhost/api/assistant", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.2" }, body: JSON.stringify({ question: "Compare the attached CVEs", contextIds: ["CVE-2026-88881", "CVE-2026-88882"], history: [{ role: "user", text: "Focus on authorization." }] }) }));
    assert.equal(response.status, 200); assert.deepEqual(evidence.nvdRecords?.map((r) => r.id), ["CVE-2026-88881", "CVE-2026-88882"]); assert.equal(evidence.conversationHistory?.length, 1); assert.equal(evidence.retrievedWeaknesses?.[0].id, "CWE-862"); assert.equal(evidence.owaspMappings?.length, 2); assert.equal((await response.json()).weaknessSources.length, 1);
  } finally { globalThis.fetch = previousFetch; if (previousGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousGemini; if (previousClaude === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = previousClaude; }
});
