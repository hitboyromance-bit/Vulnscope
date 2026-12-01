import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDatabase } from "@/lib/server/database";
import { api, createSession, digest, hashPassword, HttpError, json, rateLimit, readBody, registrationEnabled, requireUser, sameOrigin, sessionCookie, setSession, verifyPassword } from "@/lib/server/security";
import { createWorkspace, listWorkspaces } from "@/lib/server/workspaces";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const credentials = z.object({ email, password: z.string().min(1).max(128) });
export async function GET(request: Request, context: Context) {
  return api(async () => {
    if ((await context.params).action !== "session") throw new HttpError(404, "Not found.");
    const database = await getDatabase();
    try { const user = await requireUser(request); return json({ user, workspaces: await listWorkspaces(user.id), registrationEnabled: registrationEnabled(), storage: database.kind }); }
    catch (error) { if (error instanceof HttpError && error.status === 401) return json({ user: null, workspaces: [], registrationEnabled: registrationEnabled(), storage: database.kind }); throw error; }
  });
}
export async function POST(request: Request, context: Context) {
  return api(async () => {
    sameOrigin(request);
    const { action } = await context.params;
    const database = await getDatabase();
    if (action === "logout") {
      const token = (request.headers.get("cookie") || "").split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith(sessionCookie() + "="))?.slice(sessionCookie().length + 1);
      if (token) await database.query("DELETE FROM sessions WHERE token_hash=$1", [digest(token)]);
      const response = json({ ok: true }); response.cookies.set(sessionCookie(), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 }); return response;
    }
    if (action === "password") {
      const user = await requireUser(request);
      const body = await readBody(request, z.object({ currentPassword: z.string().min(1).max(128), password: z.string().min(15).max(128) }), 4096);
      await rateLimit(`password:${user.id}`, 5, 900);
      const [row] = await database.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=$1", [user.id]);
      if (!await verifyPassword(body.currentPassword, row.password_hash)) throw new HttpError(400, "The current password is incorrect.");
      const hash = await hashPassword(body.password);
      const session = await database.transaction(async (sql) => { await sql.query("UPDATE users SET password_hash=$1 WHERE id=$2", [hash, user.id]); await sql.query("DELETE FROM sessions WHERE user_id=$1", [user.id]); return createSession(user.id, sql); });
      return setSession(json({ ok: true }), session);
    }
    if (action !== "register" && action !== "login") throw new HttpError(404, "Not found.");
    const body = await readBody(request, credentials.extend({ name: z.string().trim().min(1).max(80).optional(), invite: z.string().max(100).optional() }), 4096);
    const address = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
    await rateLimit(`auth-ip:${address}`, 12, 900);
    await rateLimit(`auth-email:${body.email}`, 6, 900);
    if (action === "register") {
      if (!registrationEnabled()) {
        const rows = await database.query("SELECT id FROM invitations WHERE token_hash=$1 AND email=$2 AND used=0 AND expires_at>$3", [digest(body.invite || ""), body.email, new Date().toISOString()]);
        if (!rows.length) throw new HttpError(403, "Registration requires a valid invitation for this email.");
      }
      if (body.password.normalize("NFKC").length < 15) throw new HttpError(400, "Use a password or passphrase of at least 15 characters.");
      const hash = await hashPassword(body.password); const user = { id: randomUUID(), email: body.email, name: body.name || body.email.split("@")[0] };
      const session = await database.transaction(async (sql) => {
        const exists = await sql.query("SELECT id FROM users WHERE email=$1", [user.email]);
        if (exists.length) throw new HttpError(409, "Unable to register this email. Try signing in.");
        await sql.query("INSERT INTO users(id,email,name,password_hash,created_at) VALUES($1,$2,$3,$4,$5)", [user.id, user.email, user.name, hash, new Date().toISOString()]);
        await createWorkspace(sql, user.id, `${user.name}'s workspace`);
        return createSession(user.id, sql);
      });
      return setSession(json({ user }, 201), session);
    }
    const [user] = await database.query<{ id: string; email: string; name: string; password_hash: string }>("SELECT id,email,name,password_hash FROM users WHERE email=$1", [body.email]);
    const valid = await verifyPassword(body.password, user?.password_hash || `scrypt:00000000000000000000000000000000:${"0".repeat(128)}`);
    if (!user || !valid) throw new HttpError(401, "Email or password is incorrect.");
    const session = await createSession(user.id, database);
    return setSession(json({ user: { id: user.id, email: user.email, name: user.name } }), session);
  });
}
