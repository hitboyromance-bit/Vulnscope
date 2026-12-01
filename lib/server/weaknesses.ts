import type { CveRecord } from "@/lib/models/cve";
import { weaknessIds } from "@/lib/models/research";
export type WeaknessEvidence = { id: string; name: string | null; description: string | null; url: string };
export async function retrieveWeaknesses(records: CveRecord[]): Promise<WeaknessEvidence[]> {
  const ids = [...new Set(records.flatMap(weaknessIds))].slice(0, 5);
  return Promise.all(ids.map(async (id) => {
    const base = { id, name: null, description: null, url: `https://cwe.mitre.org/data/definitions/${id.slice(4)}.html` };
    try {
      const response = await fetch(`https://cwe-api.mitre.org/api/v1/cwe/weakness/${id.slice(4)}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(5000) });
      if (!response.ok) return base;
      const data = await response.json(); const entry = data.Weaknesses?.[0] || data.Weakness || data;
      return { ...base, name: typeof entry.Name === "string" ? entry.Name : null, description: typeof entry.Description === "string" ? entry.Description.slice(0, 1600) : null };
    } catch { return base; }
  }));
}
