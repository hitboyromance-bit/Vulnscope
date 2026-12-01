import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, type Sql } from "@/lib/server/database";
import type { CloudUser } from "@/lib/models/cloud-workspace";

const derive = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key));
});
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const opaqueToken = () => randomBytes(32).toString("base64url");
export const sessionCookie = () => process.env.NODE_ENV === "production" ? "__Host-vulnoscope-session" : "vulnoscope-session";
export const registrationEnabled = () => process.env.REGISTRATION_ENABLED === "true" || (process.env.NODE_ENV !== "production" && process.env.REGISTRATION_ENABLED !== "false");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password.normalize("NFKC"), salt);
  return `scrypt:${salt}:${key.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [, salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const key = await derive(password.normalize("NFKC"), salt);
  const known = Buffer.from(expected, "hex");
  return known.length === key.length && timingSafeEqual(known, key);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const incoming = new URL(request.url);
  // Next development servers may normalize request.url to localhost even when the browser uses 127.0.0.1.
  if (request.headers.get("host")) incoming.host = request.headers.get("host")!;
  const expected = new URL(process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_SITE_URL ? process.env.NEXT_PUBLIC_SITE_URL : incoming.origin).origin;
  if (!origin || origin !== expected || request.headers.get("sec-fetch-site") === "cross-site") throw new HttpError(403, "This action must be submitted from this site.");
}
export async function readBody<T>(request: Request, validator: z.ZodType<T>, maximum = 1_500_000): Promise<T> {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "A JSON request body is required.");
  const chunks: Uint8Array[] = []; let length = 0;
  while (true) { const result = await reader.read(); if (result.done) break; length += result.value.byteLength; if (length > maximum) { await reader.cancel(); throw new HttpError(413, "Request is too large."); } chunks.push(result.value); }
  let parsed: unknown;
  try { parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new HttpError(400, "Send valid JSON."); }
  const checked = validator.safeParse(parsed);
  if (!checked.success) throw new HttpError(400, checked.error.issues.map((issue) => `${issue.path.join(".") || "Request"}: ${issue.message}`).slice(0, 3).join("; "));
  return checked.data;
}
export async function rateLimit(key: string, limit: number, seconds: number) {
  const database = await getDatabase(); const now = new Date().toISOString(); const expiry = new Date(Date.now() + seconds * 1000).toISOString();
  await database.transaction(async (sql) => {
    const rows = await sql.query<{ count: number }>("INSERT INTO rate_limits(key,count,expires_at) VALUES($1,1,$2) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<$3 THEN 1 ELSE rate_limits.count+1 END,expires_at=CASE WHEN rate_limits.expires_at<$3 THEN $2 ELSE rate_limits.expires_at END RETURNING count", [digest(key), expiry, now]);
    if (rows[0].count > limit) throw new HttpError(429, "Too many attempts. Please wait before trying again.");
  });
}
export async function requireUser(request: Request): Promise<CloudUser> {
  const cookies = request.headers.get("cookie") || "";
  const token = cookies.split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith(sessionCookie() + "="))?.slice(sessionCookie().length + 1);
  if (!token || !/^[A-Za-z0-9_-]{40,80}$/.test(token)) throw new HttpError(401, "Sign in to use shared workspaces.");
  const rows = await (await getDatabase()).query<CloudUser>("SELECT u.id,u.email,u.name FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>$2", [digest(token), new Date().toISOString()]);
  if (!rows[0]) throw new HttpError(401, "Your session expired. Please sign in again.");
  return rows[0];
}
export async function createSession(userId: string, sql: Sql) {
  const token = opaqueToken(); const expires = new Date(Date.now() + 7 * 86400000);
  await sql.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)", [digest(token), userId, expires.toISOString()]);
  return { token, expires };
}
export function setSession(response: NextResponse, session: { token: string; expires: Date }) { response.cookies.set(sessionCookie(), session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: session.expires }); return response; }
export function json(value: unknown, status = 200) { return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } }); }
export async function api(work: () => Promise<NextResponse>) {
  try { return await work(); } catch (error) {
    const id = opaqueToken().slice(0, 12);
    if (!(error instanceof HttpError)) console.error(JSON.stringify({ event: "api_error", requestId: id, type: error instanceof Error ? error.name : "Unknown" }));
    return json({ error: error instanceof HttpError ? error.message : "The workspace service is unavailable. Check the server configuration.", requestId: id }, error instanceof HttpError ? error.status : 503);
  }
}
