import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import type { CveRecord } from "@/lib/models/cve";
export type AdvisoryEvidence = { url: string; excerpt: string; retrievedAt: string };
const officialHosts = ["msrc.microsoft.com", "access.redhat.com", "ubuntu.com", "www.debian.org", "security-tracker.debian.org", "www.apache.org", "httpd.apache.org", "tomcat.apache.org", "www.mozilla.org", "tools.cisco.com", "sec.cloudapps.cisco.com", "www.openssl.org", "openssl-library.org", "security.paloaltonetworks.com", "support.apple.com", "www.cisa.gov"];
export function allowedAdvisoryUrl(value: string): URL | null {
  try {
    const url = new URL(value); const hosts = [...officialHosts, ...(process.env.ADVISORY_ALLOWED_HOSTS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)];
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || isIP(url.hostname) || !hosts.includes(url.hostname)) return null;
    return url;
  } catch { return null; }
}
export function publicAddress(address: string) {
  // Only globally routable IPv4 is used. IPv6 is deliberately excluded, including mapped private IPv4.
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0));
}
export function advisoryText(html: string) {
  return html.replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => { const value = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code); return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : " "; }).replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[name.toLowerCase()] || " ")).replace(/\s+/g, " ").trim().slice(0, 5000);
}
async function fetchAdvisory(url: URL): Promise<string> {
  const addresses = await Promise.race([lookup(url.hostname, { all: true }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("DNS timeout")), 1500))]);
  // Reject the entire answer when DNS includes a private address. Pin the connection to an approved IP.
  if (!addresses.length || addresses.some((entry) => isIP(entry.address) === 4 && !publicAddress(entry.address))) throw new Error("Non-public advisory address");
  const selected = addresses.find((entry) => publicAddress(entry.address)); if (!selected) throw new Error("No public IPv4 address");
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "GET", agent: false, servername: url.hostname, family: 4,
      lookup: (_hostname, _options, callback) => callback(null, selected.address, 4),
      headers: { accept: "text/html,text/plain", "user-agent": "VulnoScope/1.0 advisory evidence" },
    }, (response) => {
      // Redirects are never followed; every URL must be independently approved and supplied by NVD.
      if (response.statusCode !== 200 || !/^text\/(html|plain)(?:;|$)/i.test(response.headers["content-type"] || "")) { response.resume(); reject(new Error("Advisory unavailable")); return; }
      const chunks: Buffer[] = []; let bytes = 0;
      response.on("data", (chunk: Buffer) => { bytes += chunk.length; if (bytes > 262144) req.destroy(new Error("Advisory too large")); else chunks.push(chunk); });
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8"))); response.on("error", reject);
    });
    const timeout = setTimeout(() => req.destroy(new Error("Advisory timeout")), 4000);
    req.once("close", () => clearTimeout(timeout)); req.on("error", reject); req.end();
  });
}
export async function retrieveAdvisories(records: CveRecord[], fetcher = fetchAdvisory): Promise<AdvisoryEvidence[]> {
  const urls = [...new Set(records.flatMap((record) => record.references.filter((ref) => ref.tags?.includes("Vendor Advisory")).map((ref) => ref.url)))].map(allowedAdvisoryUrl).filter((url): url is URL => Boolean(url)).slice(0, 2);
  const results = await Promise.allSettled(urls.map(async (url) => {
    const excerpt = advisoryText(await fetcher(url)); if (excerpt.length < 80) throw new Error("No usable advisory text");
    return { url: url.href, excerpt, retrievedAt: new Date().toISOString() };
  }));
  return results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
}
