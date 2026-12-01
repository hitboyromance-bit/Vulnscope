import test from "node:test";
import assert from "node:assert/strict";
import { parseResearchHistory } from "../lib/models/research-chat";

test("chat history rejects broken messages and unsafe citations without losing healthy conversations", () => {
  const good = { id: "good", title: "Research", updatedAt: new Date().toISOString(), contextIds: ["CVE-2026-12345"], messages: [{ role: "assistant", text: "Evidence", sources: [{ id: "CVE-2026-12345", url: "https://nvd.nist.gov/vuln/detail/CVE-2026-12345" }] }] };
  const broken = { ...good, id: "broken", messages: [{ role: "assistant", text: {} }] };
  const unsafe = { ...good, id: "unsafe", messages: [{ role: "assistant", text: "Click", sources: [{ id: "bad", url: "javascript:alert(1)" }] }] };
  assert.deepEqual(parseResearchHistory(JSON.stringify([broken, good, unsafe, good])), [good]);
  assert.deepEqual(parseResearchHistory("invalid JSON"), []); assert.deepEqual(parseResearchHistory("null"), []);
});
