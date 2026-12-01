import { randomUUID } from "node:crypto";
import type { CloudUser, CloudWorkspace, SharedDocument, WorkspaceRole } from "@/lib/models/cloud-workspace";
import { emptySharedDocument } from "@/lib/models/cloud-workspace";
import { getDatabase, type Sql } from "@/lib/server/database";
import { digest, HttpError, opaqueToken, requireUser } from "@/lib/server/security";

export async function recordActivity(sql: Sql, workspaceId: string, userId: string | null, action: string, detail: string) {
  await sql.query("INSERT INTO activity(id,workspace_id,user_id,action,detail,created_at) VALUES($1,$2,$3,$4,$5,$6)", [randomUUID(), workspaceId, userId, action, detail.slice(0, 1000), new Date().toISOString()]);
}
export async function createWorkspace(sql: Sql, userId: string, name: string): Promise<CloudWorkspace> {
  const id = randomUUID(); const now = new Date().toISOString();
  await sql.query("INSERT INTO workspaces(id,name,created_at) VALUES($1,$2,$3)", [id, name, now]);
  await sql.query("INSERT INTO memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')", [id, userId]);
  await sql.query("INSERT INTO workspace_documents(workspace_id,revision,data,updated_at) VALUES($1,0,$2,$3)", [id, JSON.stringify(emptySharedDocument()), now]);
  await sql.query("INSERT INTO monitor_settings(workspace_id) VALUES($1)", [id]);
  await recordActivity(sql, id, userId, "workspace.created", name);
  return { id, name, role: "owner" };
}
export async function listWorkspaces(userId: string) {
  return (await getDatabase()).query<CloudWorkspace>("SELECT w.id,w.name,m.role FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.created_at", [userId]);
}
export async function workspaceAccess(request: Request, workspaceId: string, permission: "read" | "write" | "owner" = "read") {
  const user = await requireUser(request);
  return { user, workspace: await accessForUser(user, workspaceId, permission) };
}
export async function accessForUser(user: CloudUser, workspaceId: string, permission: "read" | "write" | "owner" = "read") {
  const [workspace] = await (await getDatabase()).query<CloudWorkspace>("SELECT w.id,w.name,m.role FROM workspaces w JOIN memberships m ON w.id=m.workspace_id WHERE w.id=$1 AND m.user_id=$2", [workspaceId, user.id]);
  if (!workspace) throw new HttpError(404, "Workspace not found.");
  if ((permission === "write" && workspace.role === "viewer") || (permission === "owner" && workspace.role !== "owner")) throw new HttpError(403, permission === "owner" ? "Only workspace owners can manage membership and monitoring." : "This workspace is read-only for your account.");
  return workspace;
}
export async function readDocument(workspaceId: string) {
  const [row] = await (await getDatabase()).query<{ data: string; revision: number }>("SELECT data,revision FROM workspace_documents WHERE workspace_id=$1", [workspaceId]);
  if (!row) throw new HttpError(404, "Workspace not found.");
  return { document: JSON.parse(row.data) as SharedDocument, revision: row.revision };
}
export async function writeDocument(workspaceId: string, userId: string, revision: number, document: SharedDocument) {
  return (await getDatabase()).transaction(async (sql) => {
    const rows = await sql.query<{ revision: number }>("UPDATE workspace_documents SET data=$1,revision=revision+1,updated_at=$2 WHERE workspace_id=$3 AND revision=$4 RETURNING revision", [JSON.stringify(document), new Date().toISOString(), workspaceId, revision]);
    if (!rows[0]) throw new HttpError(409, "Another team member updated this workspace. Your local edits are retained; export them or reload the shared copy before continuing.");
    await recordActivity(sql, workspaceId, userId, "workspace.saved", `${document.inventory.length} assets, ${document.watchlist.length} triage records, ${document.searches.length} saved searches; revision ${rows[0].revision}`);
    return { revision: rows[0].revision };
  });
}
export async function inviteMember(workspaceId: string, userId: string, email: string, role: "editor" | "viewer") {
  const token = opaqueToken();
  await (await getDatabase()).transaction(async (sql) => {
    await sql.query("INSERT INTO invitations(id,workspace_id,email,role,token_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6)", [randomUUID(), workspaceId, email, role, digest(token), new Date(Date.now() + 7 * 86400000).toISOString()]);
    await recordActivity(sql, workspaceId, userId, "member.invited", `${email} as ${role}`);
  });
  return token;
}
export async function acceptInvitation(user: CloudUser, token: string) {
  return (await getDatabase()).transaction(async (sql) => {
    const [invitation] = await sql.query<{ workspace_id: string; role: WorkspaceRole }>("UPDATE invitations SET used=1 WHERE token_hash=$1 AND email=$2 AND used=0 AND expires_at>$3 RETURNING workspace_id,role", [digest(token), user.email, new Date().toISOString()]);
    if (!invitation) throw new HttpError(400, "This invitation is expired, already used, or addressed to another email.");
    await sql.query("INSERT INTO memberships(workspace_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(workspace_id,user_id) DO NOTHING", [invitation.workspace_id, user.id, invitation.role]);
    await recordActivity(sql, invitation.workspace_id, user.id, "member.joined", user.name);
    return invitation.workspace_id;
  });
}
