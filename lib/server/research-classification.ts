import { accessControlMappings, classifyRecord, CLASSIFICATION_VERSION, weaknessIds } from "@/lib/models/research";
import type { CveRecord } from "@/lib/models/cve";
import type { Sql } from "@/lib/server/database";
export async function storeClassifications(sql: Sql, records: CveRecord[]) {
  for (let start = 0; start < records.length; start += 50) {
    const batch = records.slice(start, start + 50);
    const classifications = batch.map((record) => ({ record, value: classifyRecord(record) }));
    const params = classifications.flatMap(({ record, value }) => [record.id, value.primary, JSON.stringify(value.secondary), JSON.stringify(value), Number(accessControlMappings(record).length > 0), CLASSIFICATION_VERSION]);
    const values = batch.map((_, row) => `(${Array.from({ length: 6 }, (_, col) => `$${row * 6 + col + 1}`).join(",")})`).join(",");
    await sql.query(`INSERT INTO cve_classifications(cve_id,primary_domain,secondary_domains,evidence,access_control,rule_version) VALUES ${values} ON CONFLICT(cve_id) DO UPDATE SET primary_domain=excluded.primary_domain,secondary_domains=excluded.secondary_domains,evidence=excluded.evidence,access_control=excluded.access_control,rule_version=excluded.rule_version`, params);
    const ids = batch.map((record) => record.id);
    const keys = ids.map((_, i) => `$${i + 1}`).join(",");
    await sql.query(`DELETE FROM cve_subcategories WHERE cve_id IN (${keys})`, ids);
    const categories = classifications.flatMap(({ record, value }) => value.subcategories.map((id) => [record.id, id]));
    if (categories.length) await sql.query(`INSERT INTO cve_subcategories(cve_id,subcategory) VALUES ${categories.map((_, i) => `($${i * 2 + 1},$${i * 2 + 2})`).join(",")}`, categories.flat());
    await sql.query(`DELETE FROM cve_weaknesses WHERE cve_id IN (${keys})`, ids);
    const weaknesses = batch.flatMap((record) => weaknessIds(record).map((id) => [record.id, id]));
    if (weaknesses.length) await sql.query(`INSERT INTO cve_weaknesses(cve_id,cwe_id) VALUES ${weaknesses.map((_, i) => `($${i * 2 + 1},$${i * 2 + 2})`).join(",")}`, weaknesses.flat());
  }
}
