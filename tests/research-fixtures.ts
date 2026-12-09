import { cve } from "./fixtures";
const products = ["WordPress", "Cisco IOS XE", "Linux kernel", "PostgreSQL", "FreeRTOS", "Kubernetes", "Android", "Intel Xeon", "OpenSSL", "Unknown Widget"];
const overrides: Record<number, string> = { 1: "Chromium", 2: "Nginx", 9: "n/a", 11: "OpenVPN", 21: "FortiGate" };
export function researchFixtures() {
  return Array.from({ length: 65 }, (_, i) => {
    const product = overrides[i] ?? products[i % products.length]; const severity = ["Critical", "High", "Medium", "Low", "Unknown"] as const;
    return cve(`CVE-2026-${40000 + i}`, { products: [`Example / ${product}`], description: `A documented test issue in ${product} may affect an explicitly configured deployment. This record is a test fixture, not a live advisory.`, affectedConfigurations: [{ product: `Example / ${product}`, vulnerable: true, versions: "Version range not specified" }], published: new Date(Date.now() - (i % 50 + 1) * 86400000).toISOString(), lastModified: new Date(Date.now() - (i % 5 + 1) * 86400000).toISOString(), severity: severity[i % 5], score: [9.8, 8.1, 5.3, 2.1, null][i % 5], vector: i % 5 === 4 ? null : "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", cvssVersion: i % 5 === 4 ? null : "3.1", scoringSource: i % 5 === 4 ? null : "test@example.test", weaknesses: i % 4 ? ["CWE-79"] : ["CWE-862"], references: [], cisaRequiredAction: null });
  });
}
