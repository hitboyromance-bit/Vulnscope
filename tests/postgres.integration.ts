import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { closeDatabase, getDatabase } from "../lib/server/database";
import { createWorkspace, readDocument, writeDocument } from "../lib/server/workspaces";
import { ingestRecords, matchIndexedInventory } from "../lib/server/cve-index";
import { checkWorkspace } from "../lib/server/monitoring";
import { asset, cve } from "./fixtures";
test("PostgreSQL schema, isolation, revision conflicts, indexing, and monitoring", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  // A dedicated temporary schema keeps the test out of application tables.
  const namespace = `test_${randomUUID().replaceAll("-", "")}`; const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await admin.query(`CREATE SCHEMA ${namespace}`);
  const url = new URL(process.env.TEST_DATABASE_URL!); url.searchParams.set("options", `-c search_path=${namespace}`); process.env.DATABASE_URL = url.href;
  try {
    const db = await getDatabase(); assert.equal(db.kind, "postgresql"); const userId = randomUUID();
    await db.query("INSERT INTO users(id,email,name,password_hash,created_at) VALUES($1,'pg@example.test','PG test','unused',$2)", [userId, new Date().toISOString()]);
    const workspace = await db.transaction((sql) => createWorkspace(sql, userId, "PostgreSQL test"));
    const original = await readDocument(workspace.id);
    await writeDocument(workspace.id, userId, original.revision, { ...original.document, inventory: [asset] });
    await assert.rejects(writeDocument(workspace.id, userId, original.revision, original.document), /Another team/);
    await ingestRecords([cve()]); assert.equal((await matchIndexedInventory([asset])).matches.length, 1);
    assert.equal((await checkWorkspace(workspace.id, true)).notifications, 0);
    await ingestRecords([cve("CVE-2026-10002")]); assert.equal((await checkWorkspace(workspace.id, true)).notifications, 1);
    await assert.rejects(db.transaction(async (sql) => { await sql.query("DELETE FROM memberships WHERE workspace_id=$1", [workspace.id]); throw new Error("rollback"); }), /rollback/);
    assert.equal((await db.query("SELECT user_id FROM memberships WHERE workspace_id=$1", [workspace.id])).length, 1);
  } finally { await closeDatabase(); await admin.query(`DROP SCHEMA ${namespace} CASCADE`); await admin.end(); }
});
