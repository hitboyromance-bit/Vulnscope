import { randomUUID } from "node:crypto";
import { z } from "zod";
import { sharedDocumentSchema } from "@/lib/models/cloud-workspace";
import { getDatabase } from "@/lib/server/database";
import { api, HttpError, json, rateLimit, readBody, requireUser, sameOrigin } from "@/lib/server/security";
import { checkWorkspace } from "@/lib/server/monitoring";
import { acceptInvitation, createWorkspace, inviteMember, listWorkspaces, readDocument, recordActivity, workspaceAccess, writeDocument } from "@/lib/server/workspaces";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path?: string[] }> };
async function handle(request: Request, context: Context) {
  return api(async () => {
    const path = (await context.params).path || []; const [id, resource, item] = path; const method = request.method;
    if (method !== "GET") sameOrigin(request);
    const database = await getDatabase();
    if (!id) {
      const user = await requireUser(request);
      if (method === "GET") return json(await listWorkspaces(user.id));
      if (method !== "POST") throw new HttpError(405, "Method not allowed.");
      const body = await readBody(request, z.object({ name: z.string().trim().min(1).max(80) }));
      const count = await listWorkspaces(user.id); if (count.filter((w) => w.role === "owner").length >= 10) throw new HttpError(400, "An account can own up to ten workspaces.");
      return json(await database.transaction((sql) => createWorkspace(sql, user.id, body.name)), 201);
    }
    if (id === "accept") {
      if (method !== "POST") throw new HttpError(405, "Method not allowed.");
      const user = await requireUser(request); const body = await readBody(request, z.object({ token: z.string().min(20).max(100) }));
      return json({ workspaceId: await acceptInvitation(user, body.token) });
    }
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, "Workspace not found.");
    const { user, workspace } = await workspaceAccess(request, id, method === "GET" ? "read" : resource === "document" || resource === "comments" ? "write" : resource === "notifications" ? "read" : "owner");
    if (resource === "document") {
      if (method === "GET") return json(await readDocument(id));
      if (method !== "PUT") throw new HttpError(405, "Method not allowed.");
      const body = await readBody(request, z.object({ revision: z.number().int().min(0), document: sharedDocumentSchema }));
      return json(await writeDocument(id, user.id, body.revision, body.document));
    }
    if (resource === "members") {
      if (method === "GET") return json(await database.query("SELECT u.id,u.name,u.email,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=$1 ORDER BY u.name", [id]));
      const body = await readBody(request, z.object({ userId: z.string().uuid(), role: z.enum(["editor", "viewer"]).optional() }));
      await database.transaction(async (sql) => {
        const [target] = await sql.query<{ role: string }>("SELECT role FROM memberships WHERE workspace_id=$1 AND user_id=$2", [id, body.userId]);
        if (!target || target.role === "owner") throw new HttpError(400, "The owner cannot be removed or demoted.");
        if (method === "DELETE") await sql.query("DELETE FROM memberships WHERE workspace_id=$1 AND user_id=$2", [id, body.userId]);
        else if (method === "PATCH" && body.role) await sql.query("UPDATE memberships SET role=$1 WHERE workspace_id=$2 AND user_id=$3", [body.role, id, body.userId]);
        else throw new HttpError(400, "Choose a member role.");
        await recordActivity(sql, id, user.id, "member.changed", `${body.userId}: ${method === "DELETE" ? "removed" : body.role}`);
      }); return json({ ok: true });
    }
    if (resource === "invitations" && method === "POST") {
      await rateLimit(`invite:${user.id}`, 20, 3600);
      const body = await readBody(request, z.object({ email: z.string().email().max(254).transform((s) => s.toLowerCase()), role: z.enum(["editor", "viewer"]) }));
      const token = await inviteMember(id, user.id, body.email, body.role);
      return json({ token, path: `/workspace?invite=${encodeURIComponent(token)}`, expiresInDays: 7 }, 201);
    }
    if (resource === "activity" && method === "GET") return json(await database.query("SELECT a.id,a.action,a.detail,a.created_at,u.name AS actor FROM activity a LEFT JOIN users u ON u.id=a.user_id WHERE a.workspace_id=$1 ORDER BY a.created_at DESC LIMIT 100", [id]));
    if (resource === "comments") {
      if (method === "GET") return json(await database.query("SELECT c.id,c.cve_id,c.body,c.created_at,c.user_id,u.name AS author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.workspace_id=$1 ORDER BY c.created_at DESC LIMIT 100", [id]));
      if (method === "POST") {
        const body = await readBody(request, z.object({ cveId: z.string().regex(/^CVE-\d{4}-\d{4,}$/i).transform((s) => s.toUpperCase()), body: z.string().trim().min(1).max(2000) }));
        await database.transaction(async (sql) => { await sql.query("INSERT INTO comments(id,workspace_id,user_id,cve_id,body,created_at) VALUES($1,$2,$3,$4,$5,$6)", [randomUUID(), id, user.id, body.cveId, body.body, new Date().toISOString()]); await recordActivity(sql, id, user.id, "comment.added", body.cveId); }); return json({ ok: true }, 201);
      }
      if (method === "DELETE" && item) { await database.query("DELETE FROM comments WHERE id=$1 AND workspace_id=$2 AND (user_id=$3 OR $4='owner')", [item, id, user.id, workspace.role]); return json({ ok: true }); }
    }
    if (resource === "notifications") {
      if (method === "GET") return json(await database.query("SELECT n.id,n.cve_id,n.title,n.detail,n.created_at,r.read_at FROM notifications n LEFT JOIN notification_reads r ON n.id=r.notification_id AND r.user_id=$2 WHERE n.workspace_id=$1 ORDER BY n.created_at DESC LIMIT 100", [id, user.id]));
      if (method !== "POST") throw new HttpError(405, "Method not allowed.");
      const body = await readBody(request, z.object({ id: z.string().uuid() }));
      const valid = await database.query("SELECT id FROM notifications WHERE id=$1 AND workspace_id=$2", [body.id, id]); if (!valid.length) throw new HttpError(404, "Notification not found.");
      await database.query("INSERT INTO notification_reads(notification_id,user_id,read_at) VALUES($1,$2,$3) ON CONFLICT(notification_id,user_id) DO NOTHING", [body.id, user.id, new Date().toISOString()]); return json({ ok: true });
    }
    if (resource === "monitor") {
      if (method === "GET") return json((await database.query("SELECT enabled,interval_minutes,minimum_severity,last_checked_at FROM monitor_settings WHERE workspace_id=$1", [id]))[0]);
      if (method !== "PUT") throw new HttpError(405, "Method not allowed.");
      const body = await readBody(request, z.object({ enabled: z.boolean(), intervalMinutes: z.union([z.literal(15), z.literal(60), z.literal(1440)]), minimumSeverity: z.enum(["all", "Critical", "High", "Medium", "Low"]) }));
      await database.query("UPDATE monitor_settings SET enabled=$1,interval_minutes=$2,minimum_severity=$3 WHERE workspace_id=$4", [Number(body.enabled), body.intervalMinutes, body.minimumSeverity, id]);
      await recordActivity(database, id, user.id, "monitor.changed", body.enabled ? "Scheduled monitoring enabled" : "Scheduled monitoring paused"); return json({ ok: true });
    }
    if (resource === "history" && method === "GET") return json(await database.query("SELECT day,data FROM daily_snapshots WHERE workspace_id=$1 ORDER BY day DESC LIMIT 90", [id]));
    if (resource === "check" && method === "POST") { await rateLimit(`check:${id}`, 5, 60); return json(await checkWorkspace(id, true)); }
    if (resource === "runs" && method === "GET" && workspace.role === "owner") return json(await database.query("SELECT started_at,finished_at,status,records_updated FROM job_runs ORDER BY started_at DESC LIMIT 10"));
    throw new HttpError(404, "Resource not found.");
  });
}
export const GET = handle; export const POST = handle; export const PUT = handle; export const PATCH = handle; export const DELETE = handle;
