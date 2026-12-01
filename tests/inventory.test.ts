import test from "node:test";
import assert from "node:assert/strict";
import { compareVersions, matchInventoryAsset, versionInRange } from "../lib/models/inventory";
import { normalizeCve } from "../lib/models/cve";
import { asset, cve } from "./fixtures";
import { mergeInventoryAssets, parseInventoryImport } from "../lib/services/inventory-service";
test("numeric, prerelease, build metadata, and unknown vendor versions", () => {
  assert.equal(compareVersions("1.10", "1.9"), 1); assert.equal(compareVersions("1.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.0.0-rc.2", "1.0.0-rc.10"), -1); assert.equal(compareVersions("1.0.0-rc.1", "1.0.0"), -1);
  assert.equal(compareVersions("v1.0+build1", "1.0+build2"), 0); assert.equal(compareVersions("Vendor release A", "release B"), null);
});
test("inclusive and exclusive configuration bounds", () => {
  const config = cve().affectedConfigurations[0];
  assert.equal(versionInRange("1.0", "", config), true); assert.equal(versionInRange("2.0", "", config), false);
  assert.equal(versionInRange("1.0", "", { ...config, versionStartIncluding: undefined, versionStartExcluding: "1.0" }), false);
  assert.equal(versionInRange("2.0", "", { ...config, versionEndExcluding: undefined, versionEndIncluding: "2.0" }), true);
  assert.equal(versionInRange("5.6.1", "Versions 5.6.0–5.6.1"), true);
  assert.equal(versionInRange("", "Versions unknown"), null);
});
test("matching distinguishes exposure leads, uncertain versions, and rejected records", () => {
  assert.equal(matchInventoryAsset(asset, cve())?.certainty, "affected");
  assert.equal(matchInventoryAsset({ ...asset, version: "" }, cve())?.certainty, "potential");
  assert.equal(matchInventoryAsset({ ...asset, version: "3.0" }, cve()), null);
  assert.equal(matchInventoryAsset(asset, cve(undefined, { status: "Rejected" })), null);
  const record = cve(); record.affectedConfigurations[0].vulnerable = null;
  assert.equal(matchInventoryAsset(asset, record)?.certainty, "potential");
});
test("NVD normalization retains structured boundaries and advisory tags", () => {
  const record = normalizeCve({ id: "CVE-2026-12345", configurations: [{ nodes: [{ cpeMatch: [{ criteria: "cpe:2.3:a:acme:widget:*:*:*:*:*:*:*:*", vulnerable: true, versionEndExcluding: "2.0" }] }] }], references: [{ url: "https://ubuntu.com/security/CVE-2026-12345", tags: ["Vendor Advisory"] }] });
  assert.equal(record.affectedConfigurations[0].versionEndExcluding, "2.0"); assert.deepEqual(record.references[0].tags, ["Vendor Advisory"]);
});

test("normalization distinguishes CVSS zero from missing metrics and preserves escaped CPE products", () => {
  assert.equal(normalizeCve({ metrics: { cvssMetricV31: [{ cvssData: { baseScore: 0, baseSeverity: "NONE" } }] } }).severity, "None");
  assert.equal(normalizeCve({}).severity, "Unknown");
  const record = normalizeCve({ configurations: [{ cpeMatch: [{ criteria: "cpe:2.3:a:acme:widget\\:pro:1.2:*:*:*:*:*:*:*", vulnerable: true }] }] });
  assert.equal(record.products[0], "acme / widget:pro"); assert.equal(record.affectedConfigurations[0].versions, "Version 1.2");
  assert.equal(normalizeCve({ metrics: { cvssMetricV2: [{ cvssData: { baseScore: 0 } }] } }).severity, "Low");
  assert.equal(normalizeCve({ metrics: { cvssMetricV2: [{ cvssData: { version: "2.0", baseScore: 9.8 } }] } }).severity, "High");
});

test("CNA affected data retains exact versions and structured range bounds", () => {
  const record = normalizeCve({ affected: [{ affectedData: [{ vendor: "Acme", product: "Widget", versions: [{ version: "1.0", lessThan: "2.0", status: "affected" }, { version: "3.0", status: "affected" }] }] }] });
  assert.equal(versionInRange("0.9", record.affectedConfigurations[0].versions, record.affectedConfigurations[0]), false);
  assert.equal(versionInRange("1.5", record.affectedConfigurations[0].versions, record.affectedConfigurations[0]), true);
  assert.equal(versionInRange("2.0", record.affectedConfigurations[0].versions, record.affectedConfigurations[0]), false);
  assert.equal(versionInRange("3.0", record.affectedConfigurations[1].versions), true);
});

test("inventory import keeps unique IDs, distinct environments, and refuses overflow atomically", () => {
  const incoming = parseInventoryImport([{ ...asset, id: "duplicate" }, { ...asset, id: "duplicate", product: "Other" }]);
  assert.notEqual(incoming[0].id, incoming[1].id);
  const merged = mergeInventoryAssets([asset], [{ ...asset, environment: "Other", version: "2.0" }]);
  assert.equal(merged.length, 2); assert.notEqual(merged[0].id, merged[1].id);
  assert.equal(mergeInventoryAssets([asset], [{ ...asset }]).length, 1);
  const full = Array.from({ length: 500 }, (_, i) => ({ ...asset, id: String(i), product: String(i) }));
  assert.throws(() => mergeInventoryAssets(full, [{ ...asset, product: "New product" }]), /nothing was imported/); assert.equal(full.length, 500);
});
