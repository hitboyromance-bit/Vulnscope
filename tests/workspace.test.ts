import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDatabase, closeDatabase } from "../lib/server/database";
import { hashPassword, verifyPassword, sameOrigin, rateLimit, createSession } from "../lib/server/security";
import { acceptInvitation, accessForUser, createWorkspace, inviteMember, readDocument, writeDocument } from "../lib/server/workspaces";
import { ingestRecords, indexMetadata, matchIndexedInventory, synchronizeNvd } from "../lib/server/cve-index";
import { checkWorkspace, runMonitoringCycle } from "../lib/server/monitoring";
import { sharedDocumentSchema } from "../lib/models/cloud-workspace";
import { POST as authPost } from "../app/api/auth/[action]/route";
import { GET as jobGet } from "../app/api/jobs/route";
import { GET as workspaceGet, PUT as workspacePut, POST as workspacePost } from "../app/api/workspaces/[[...path]]/route";
import { asset, cve } from "./fixtures";
process.env.DATABASE_PATH = ":memory:"; delete process.env.DATABASE_URL; delete process.env.NEXT_PUBLIC_SITE_URL;
process.env.REGISTRATION_ENABLED = "true";
after(closeDatabase);
const user = { id: randomUUID(), name: "Owner", email: "owner@example.test" };
const editor = { id: randomUUID(), name: "Editor", email: "editor@example.test" };
const viewer = { id: randomUUID(), name: "Viewer", email: "viewer@example.test" };
let workspaceId = "";
const context = (path: string[]) => ({ params: Promise.resolve({ path }) });
const req = (method: string, body?: unknown, cookie = "", origin = "http://localhost") => new Request("http://localhost/api/workspaces", { method, headers: { origin, cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
test("password hashing uses unique salts and rejects incorrect passwords", async () => {
  const first = await hashPassword("a sufficiently long password"); const second = await hashPassword("a sufficiently long password");
  assert.notEqual(first, second); assert.equal(await verifyPassword("a sufficiently long password", first), true); assert.equal(await verifyPassword("wrong", first), false);
});
test("same-origin mutations and database rate limits", async () => {
  assert.throws(() => sameOrigin(req("POST", {}, "", "https://evil.test")), /this site/);
  sameOrigin(req("POST", {})); await rateLimit("test", 1, 60); await assert.rejects(rateLimit("test", 1, 60), /Too many/);
  sameOrigin(new Request("http://localhost:3001/api", { method: "POST", headers: { host: "127.0.0.1:3001", origin: "http://127.0.0.1:3001" } }));
});
test("workspaces isolate tenants; invitations bind email, expire, and cannot be reused", async () => {
  const db = await getDatabase(); for (const person of [user, editor, viewer]) await db.query("INSERT INTO users(id,email,name,password_hash,created_at) VALUES($1,$2,$3,'unused',$4)", [person.id, person.email, person.name, new Date().toISOString()]);
  workspaceId = (await db.transaction((sql) => createWorkspace(sql, user.id, "Test team"))).id;
  await assert.rejects(accessForUser(editor, workspaceId), /not found/);
  const invite = await inviteMember(workspaceId, user.id, editor.email, "editor");
  await assert.rejects(acceptInvitation(viewer, invite), /another email/);
  assert.equal(await acceptInvitation(editor, invite), workspaceId);
  await assert.rejects(acceptInvitation(editor, invite), /already used/);
  await acceptInvitation(viewer, await inviteMember(workspaceId, user.id, viewer.email, "viewer"));
  assert.equal((await accessForUser(editor, workspaceId, "write")).role, "editor");
  await assert.rejects(accessForUser(viewer, workspaceId, "write"), /read-only/);
  await assert.rejects(accessForUser(editor, workspaceId, "owner"), /owners/);
});
test("revision conflicts preserve the latest shared copy and rollback failed transactions", async () => {
  const document = { ...(await readDocument(workspaceId)).document, inventory: [asset] };
  await writeDocument(workspaceId, user.id, 0, document);
  await assert.rejects(writeDocument(workspaceId, editor.id, 0, { ...document, inventory: [] }), /Another team/);
  assert.equal((await readDocument(workspaceId)).document.inventory.length, 1);
  const db = await getDatabase(); await assert.rejects(db.transaction(async (sql) => { await sql.query("UPDATE workspaces SET name='should rollback' WHERE id=$1", [workspaceId]); throw new Error("rollback"); }), /rollback/);
  assert.equal((await accessForUser(user, workspaceId)).name, "Test team");
});
test("API routes enforce authentication, roles, origins, and comment ownership", async () => {
  const db = await getDatabase(); const cookie = `vulnoscope-session=${(await createSession(viewer.id, db)).token}`;
  assert.equal((await workspaceGet(req("GET"), context([workspaceId, "document"]))).status, 401);
  assert.equal((await workspacePut(req("PUT", { revision: 1, document: (await readDocument(workspaceId)).document }, cookie), context([workspaceId, "document"]))).status, 403);
  assert.equal((await workspacePost(req("POST", { cveId: "CVE-2026-12345", body: "no permission" }, cookie), context([workspaceId, "comments"]))).status, 403);
  const ownerCookie = `vulnoscope-session=${(await createSession(user.id, db)).token}`;
  assert.equal((await workspacePost(req("POST", {}, ownerCookie, "https://evil.test"), context([workspaceId, "check"]))).status, 403);
  assert.equal((await workspacePost(req("POST", { cveId: "CVE-2026-12345", body: "Check vendor update" }, ownerCookie), context([workspaceId, "comments"]))).status, 201);
  const response = await workspaceGet(req("GET", undefined, cookie), context([workspaceId, "comments"])); assert.equal((await response.json()).length, 1);
});
test("index ingestion is idempotent, observes changes, and matches beyond live pages", async () => {
  const record = cve(); assert.equal(await ingestRecords([record]), 1); assert.equal(await ingestRecords([record]), 0);
  assert.equal((await matchIndexedInventory([asset])).matches[0].record.id, record.id);
  assert.equal((await indexMetadata()).count, 1);
  assert.equal(await ingestRecords([{ ...record, score: 9.8, severity: "Critical" }]), 1);
  assert.equal((await (await getDatabase()).query("SELECT id FROM cve_observations")).length, 2);
});
test("monitoring establishes a quiet baseline, notifies once on changes, and records history", async () => {
  assert.equal((await checkWorkspace(workspaceId, true)).notifications, 0);
  await ingestRecords([cve("CVE-2026-10002")]); assert.equal((await checkWorkspace(workspaceId, true)).notifications, 1);
  assert.equal((await checkWorkspace(workspaceId, true)).notifications, 0);
  const db = await getDatabase(); assert.equal((await db.query("SELECT id FROM notifications WHERE workspace_id=$1", [workspaceId])).length, 1);
  assert.equal((await db.query("SELECT day FROM daily_snapshots WHERE workspace_id=$1", [workspaceId])).length, 1);
  assert.equal((await checkWorkspace(workspaceId)).skipped, true);
  await runMonitoringCycle({ synchronize: false }); assert.equal((await db.query("SELECT day FROM daily_snapshots WHERE workspace_id='public-index'")).length, 1);
});
test("NVD pagination resumes without skipping pages", async () => {
  const original = globalThis.fetch; const offsets: string[] = [];
  globalThis.fetch = async (input) => { const url = new URL(String(input)); offsets.push(url.searchParams.get("startIndex")!); const offset = Number(offsets.at(-1)); return Response.json({ totalResults: 2, vulnerabilities: [{ cve: { id: `CVE-2026-${20000 + offset}`, descriptions: [{ lang: "en", value: "Test record" }] } }] }); };
  try { assert.equal((await synchronizeNvd()).complete, false); assert.equal((await synchronizeNvd()).complete, true); assert.deepEqual(offsets, ["0", "1"]); } finally { globalThis.fetch = original; }
});
test("authentication rejects weak registration, authenticates, and invalidates sessions on password change", async () => {
  const ctx = (action: string) => ({ params: Promise.resolve({ action }) });
  const credentials = { email: "new@example.test", name: "New user", password: "secure long passphrase" };
  assert.equal((await authPost(req("POST", { ...credentials, password: "weak" }), ctx("register"))).status, 400);
  const registered = await authPost(req("POST", credentials), ctx("register")); assert.equal(registered.status, 201);
  assert.match(registered.headers.get("set-cookie")!, /HttpOnly/i); const cookie = registered.headers.get("set-cookie")!.split(";")[0];
  const login = await authPost(req("POST", credentials), ctx("login")); assert.equal(login.status, 200);
  const changed = await authPost(req("POST", { currentPassword: credentials.password, password: "new secure long passphrase" }, cookie), ctx("password")); assert.equal(changed.status, 200);
  const oldCookie = login.headers.get("set-cookie")!.split(";")[0]; assert.equal((await workspaceGet(req("GET", undefined, oldCookie), context([]))).status, 401);
  assert.equal(sharedDocumentSchema.safeParse({ inventory: [], watchlist: [], searches: [] }).success, true);
});
test("cron endpoint rejects missing and invalid secrets; worker leases suppress overlapping cycles", async () => {
  const old = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET; assert.equal((await jobGet(req("GET"))).status, 503);
    process.env.CRON_SECRET = "a".repeat(40); assert.equal((await jobGet(req("GET"))).status, 401);
    const db = await getDatabase(); await db.query("INSERT INTO job_leases(key,owner,expires_at) VALUES('monitor','other-worker',$1)", [new Date(Date.now() + 60000).toISOString()]);
    assert.equal((await runMonitoringCycle({ synchronize: false })).skipped, true);
    await db.query("DELETE FROM job_leases WHERE key='monitor'");
  } finally { if (old === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = old; }
});
test("an expired invitation cannot create membership and invalid document IDs are rejected", async () => {
  const token = await inviteMember(workspaceId, user.id, "expired@example.test", "viewer");
  await (await getDatabase()).query("UPDATE invitations SET expires_at='2000-01-01T00:00:00.000Z' WHERE email='expired@example.test'");
  await assert.rejects(acceptInvitation({ id: randomUUID(), name: "Expired", email: "expired@example.test" }, token), /expired/);
  assert.equal(sharedDocumentSchema.safeParse({ inventory: [asset, asset], watchlist: [], searches: [] }).success, false);
  assert.equal(sharedDocumentSchema.safeParse({ inventory: [], searches: [], watchlist: [{ id: "CVE-2026-12345", status: "monitor", addedAt: new Date().toISOString(), cachedRecord: cve() }] }).success, false);
});
