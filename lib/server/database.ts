import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Pool, type PoolClient } from "pg";
import { schema } from "@/lib/server/schema";

export type Row = Record<string, unknown>;
export type Sql = { query<T = Row>(sql: string, parameters?: unknown[]): Promise<T[]> };
type Store = Sql & { kind: "sqlite" | "postgresql"; transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T>; close(): Promise<void> };
const globalStore = globalThis as typeof globalThis & { vulnoscopeStore?: Promise<Store> };

function postgresSql(client: Pool | PoolClient): Sql {
  return { query: async <T>(sql: string, parameters: unknown[] = []) => (await client.query(sql, parameters)).rows as T[] };
}
async function connect(): Promise<Store> {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000 });
    pool.on("error", () => console.error(JSON.stringify({ event: "database_pool_error" })));
    try {
      const client = await pool.connect();
      try {
        // Keep initialization and its lock on one transaction even behind a transaction pooler.
        await client.query("BEGIN"); await client.query("SELECT pg_advisory_xact_lock(878014)");
        await client.query(schema); await client.query("COMMIT");
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    } catch (error) { await pool.end(); throw error; }
    return { ...postgresSql(pool), kind: "postgresql", transaction: async (work) => {
      const connection = await pool.connect();
      try { await connection.query("BEGIN"); const result = await work(postgresSql(connection)); await connection.query("COMMIT"); return result; }
      catch (error) { await connection.query("ROLLBACK"); throw error; }
      finally { connection.release(); }
    }, close: () => pool.end() };
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PERSISTENT_SQLITE !== "true") throw new Error("Set DATABASE_URL, or ALLOW_PERSISTENT_SQLITE=true on a host with durable local storage.");
  const configuredPath = process.env.DATABASE_PATH || ".data/vulnoscope.sqlite";
  const path = configuredPath === ":memory:" ? configuredPath : resolve(configuredPath);
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=15000; PRAGMA journal_mode=WAL;");
  database.exec(schema);
  const raw: Sql = { query: async <T>(sql: string, parameters: unknown[] = []) => {
    const bindings: SQLInputValue[] = [];
    const statement = database.prepare(sql.replace(/\$(\d+)/g, (_, index: string) => { const value = parameters[Number(index) - 1]; bindings.push((value === undefined ? null : typeof value === "boolean" ? Number(value) : value) as SQLInputValue); return "?"; }));
    return statement.all(...bindings) as T[];
  } };
  let tail: Promise<void> = Promise.resolve();
  async function exclusive<T>(work: () => Promise<T>) {
    const previous = tail;
    let release!: () => void;
    tail = new Promise<void>((done) => { release = done; });
    await previous;
    try { return await work(); } finally { release(); }
  }
  return { kind: "sqlite", query: <T>(sql: string, parameters?: unknown[]) => exclusive(() => raw.query<T>(sql, parameters)), transaction: (work) => exclusive(async () => {
    database.exec("BEGIN IMMEDIATE");
    try { const result = await work(raw); database.exec("COMMIT"); return result; }
    catch (error) { database.exec("ROLLBACK"); throw error; }
  }), close: async () => { await exclusive(async () => database.close()); } };
}
export function getDatabase(): Promise<Store> {
  return globalStore.vulnoscopeStore ??= connect().catch((error) => { globalStore.vulnoscopeStore = undefined; throw error; });
}
export async function closeDatabase() { const store = await globalStore.vulnoscopeStore; globalStore.vulnoscopeStore = undefined; await store?.close(); }
