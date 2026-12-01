"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useCloudWorkspace } from "@/app/components/workspace-provider";
import { cloudRequest } from "@/lib/services/workspace-sync-service";
import { formatTime } from "@/lib/models/workspace";

type Member = { id: string; name: string; email: string; role: string };
type Comment = { id: string; cve_id: string; body: string; author: string; user_id: string; created_at: string };
type Notice = { id: string; title: string; detail: string; created_at: string; read_at: string | null };
type Activity = { id: string; actor: string; action: string; detail: string; created_at: string };
type Monitor = { enabled: number; interval_minutes: number; minimum_severity: string; last_checked_at: string | null };
type History = { day: string; data: string };
type Run = { started_at: string; status: string; records_updated: number };

export default function CloudWorkspacePanel() {
  const cloud = useCloudWorkspace(); const { active, session } = cloud;
  const selectedWorkspace = useRef(active?.id); selectedWorkspace.current = active?.id;
  const [mode, setMode] = useState("login"); const [invite, setInvite] = useState("");
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]); const [comments, setComments] = useState<Comment[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]); const [activity, setActivity] = useState<Activity[]>([]);
  const [history, setHistory] = useState<History[]>([]); const [runs, setRuns] = useState<Run[]>([]);
  const [monitor, setMonitor] = useState<Monitor>({ enabled: 0, interval_minutes: 60, minimum_severity: "all", last_checked_at: null });
  const [inviteLink, setInviteLink] = useState("");
  useEffect(() => { const url = new URL(location.href); const token = url.searchParams.get("invite"); if (token) { setInvite(token); url.searchParams.delete("invite"); window.history.replaceState(null, "", url); } }, []);
  const load = useCallback(async () => {
    if (!active) return;
    const base = `workspaces/${active.id}/`;
    const results = await Promise.all([
      cloudRequest<Member[]>(base + "members"), cloudRequest<Comment[]>(base + "comments"), cloudRequest<Notice[]>(base + "notifications"),
      cloudRequest<Activity[]>(base + "activity"), cloudRequest<Monitor>(base + "monitor"), cloudRequest<History[]>(base + "history"),
      active.role === "owner" ? cloudRequest<Run[]>(base + "runs") : Promise.resolve([]),
    ]);
    if (selectedWorkspace.current !== active.id) return;
    setMembers(results[0]); setComments(results[1]); setNotices(results[2]); setActivity(results[3]); setMonitor(results[4]); setHistory(results[5]); setRuns(results[6]);
  }, [active?.id, active?.role]); // Reload only when the selected workspace or permission changes.
  useEffect(() => { setMembers([]); setComments([]); setNotices([]); setActivity([]); setHistory([]); setInviteLink(""); void load().catch((failure) => setError(failure.message)); }, [load]);
  async function perform(action: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : "The action failed."); } finally { setBusy(false); }
  }
  function form(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<void>) { event.preventDefault(); const node = event.currentTarget; const data = new FormData(node); void perform(async () => { await action(data); node.reset(); }); }
  const request = <T,>(resource: string, method = "GET", body?: unknown) => cloudRequest<T>(`workspaces/${active!.id}/${resource}`, method, body);
  const owner = active?.role === "owner"; const editable = active && active.role !== "viewer";
  return <div className="cloud-workspace">
    <div className="workspace-status" role="status"><strong>{cloud.status}</strong><span>{session?.user ? `${session.user.name} · ${session.storage}` : "Guest mode · browser storage"}</span></div>
    {(error || cloud.error) && <p className="editorial-error" role="alert">{error || cloud.error}</p>}
    {message && <p className="workspace-message" role="status">{message}</p>}
    {cloud.conflict && <section className="workspace-conflict"><h2>Your edits need review</h2><p>Export the edits in this browser before reloading. Reloading replaces them with the current shared copy.</p><button onClick={cloud.exportEdits}>Export pending edits</button><button onClick={() => void perform(cloud.reload)}>Reload shared copy</button></section>}
    {!session?.user ? <section className="editorial-section workspace-account">
      <span className="section-index">ACCOUNTS & SYNC</span><h2>{mode === "login" ? "Welcome back." : "Create your account."}</h2>
      <p>Guest inventory stays in this browser. Signing in opens a separate shared workspace; import guest data explicitly when you want to share it.</p>
      <form className="workspace-form" onSubmit={(event) => form(event, async (data) => { await cloud.authenticate(mode, { email: data.get("email"), password: data.get("password"), ...(mode === "register" ? { name: data.get("name"), invite: invite || undefined } : {}) }); })}>
        {mode === "register" && <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Password<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 15 : 1} maxLength={128} /></label>
        {mode === "register" && <p>Use at least 15 characters. Passwords are hashed on the server.</p>}
        <button className="editorial-button" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      {(session?.registrationEnabled || invite || mode === "register") && <button className="workspace-text-button" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Already have an account? Sign in"}</button>}
      {invite && <p>An invitation is ready. Sign in or register using the email address it was sent to, then accept it below.</p>}
    </section> : <>
      <section className="editorial-section workspace-picker"><div className="section-heading"><div><span className="section-index">ACCOUNT & SHARED DATA</span><h2>Your workspaces</h2></div><button disabled={busy} onClick={() => void perform(cloud.logout)}>Sign out</button></div>
        <label>Active workspace<select aria-label="Active workspace" value={active?.id || ""} onChange={(event) => void perform(() => cloud.select(event.target.value))}>{session.workspaces.map((w) => <option value={w.id} key={w.id}>{w.name} · {w.role}</option>)}</select></label>
        <div className="workspace-actions"><button disabled={!editable || cloud.conflict} onClick={cloud.importGuest}>Import browser data into this workspace</button><button disabled={busy} onClick={() => void perform(async () => { await cloud.refresh(); await load(); })}>Refresh shared activity</button></div>
        <form className="workspace-inline-form" onSubmit={(event) => form(event, async (data) => { const created = await cloudRequest<{ id: string }>("workspaces", "POST", { name: data.get("workspaceName") }); await cloud.refresh(); await cloud.select(created.id); })}><label>New workspace<input name="workspaceName" required maxLength={80} placeholder="Security operations" /></label><button disabled={busy}>Create workspace</button></form>
        <details><summary>Change password</summary><form className="workspace-form" onSubmit={(event) => form(event, async (data) => { await cloud.authenticate("password", { currentPassword: data.get("currentPassword"), password: data.get("newPassword") }); setMessage("Password changed. Other sessions have been signed out."); })}><label>Current password<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label><label>New password<input name="newPassword" type="password" autoComplete="new-password" required minLength={15} maxLength={128} /></label><button disabled={busy}>Update password</button></form></details>
      </section>
      {active && <div className="workspace-grid">
        <section className="editorial-section"><span className="section-index">TEAM & PERMISSIONS</span><h2>The people behind the work.</h2><p>Owners manage membership and monitoring. Editors change shared data and comments. Viewers can read it.</p>
          <ul className="workspace-list">{members.map((m) => <li key={m.id}><strong>{m.name}</strong><span>{m.email}</span>{owner && m.role !== "owner" ? <div className="workspace-actions"><select aria-label={`Role for ${m.email}`} value={m.role} onChange={(event) => void perform(async () => { await request("members", "PATCH", { userId: m.id, role: event.target.value }); await load(); })}><option value="editor">Editor</option><option value="viewer">Viewer</option></select><button onClick={() => void perform(async () => { await request("members", "DELETE", { userId: m.id }); await load(); })}>Remove</button></div> : <small>{m.role}</small>}</li>)}</ul>
          {owner && <form className="workspace-form" onSubmit={(event) => form(event, async (data) => { const result = await request<{ path: string }>("invitations", "POST", { email: data.get("inviteEmail"), role: data.get("role") }); setInviteLink(new URL(result.path, location.origin).href); await load(); })}><label>Invite email<input name="inviteEmail" type="email" required /></label><label>Permission<select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option></select></label><button disabled={busy}>Create invitation link</button></form>}
          {inviteLink && <label className="invitation-link">Share this private link with the invited person. It expires in seven days.<input aria-label="Invitation link" readOnly value={inviteLink} onFocus={(event) => event.target.select()} /></label>}
        </section>
        <section className="editorial-section"><span className="section-index">AUTOMATIC MONITORING</span><h2>Stay ahead of changes.</h2><p>A running worker or configured cron checks the persistent index. The first check establishes a baseline; later new or changed matches create in-app notifications.</p>
          <form className="workspace-form" onSubmit={(event) => { event.preventDefault(); void perform(async () => { await request("monitor", "PUT", { enabled: Boolean(monitor.enabled), intervalMinutes: monitor.interval_minutes, minimumSeverity: monitor.minimum_severity }); setMessage("Monitoring preferences saved. A worker or cron must be running to schedule checks."); await load(); }); }}>
            <label>Monitoring<select disabled={!owner} value={monitor.enabled} onChange={(event) => setMonitor({ ...monitor, enabled: Number(event.target.value) })}><option value={0}>Paused</option><option value={1}>Enabled</option></select></label>
            <label>Minimum interval<select disabled={!owner} value={monitor.interval_minutes} onChange={(event) => setMonitor({ ...monitor, interval_minutes: Number(event.target.value) })}><option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={1440}>1 day</option></select></label>
            <label>Minimum severity<select disabled={!owner} value={monitor.minimum_severity} onChange={(event) => setMonitor({ ...monitor, minimum_severity: event.target.value })}>{["all", "Low", "Medium", "High", "Critical"].map((s) => <option key={s} value={s}>{s === "all" ? "All severities" : s}</option>)}</select></label>
            {owner && <div className="workspace-actions"><button disabled={busy}>Save monitoring</button><button type="button" disabled={busy || cloud.status.includes("Saving") || cloud.status.includes("waiting")} onClick={() => void perform(async () => { const result = await request<{ notifications: number; reason?: string }>("check", "POST", {}); setMessage(result.reason || `Check complete: ${result.notifications} new notifications.`); await load(); })}>Check indexed data now</button></div>}
          </form><small>Last workspace check: {formatTime(monitor.last_checked_at || undefined)}</small>
          {runs.length > 0 && <details><summary>Recent worker runs</summary><ul className="workspace-list">{runs.map((run) => <li key={run.started_at}><span>{formatTime(run.started_at)}</span><strong>{run.status} · {run.records_updated} records updated</strong></li>)}</ul></details>}
        </section>
        <section className="editorial-section"><span className="section-index">IN-APP NOTIFICATIONS</span><h2>New signals for your team.</h2><ul className="workspace-list">{notices.map((n) => <li key={n.id}><strong>{n.title}</strong><p>{n.detail}</p><small>{formatTime(n.created_at)}</small>{!n.read_at && <button onClick={() => void perform(async () => { await request("notifications", "POST", { id: n.id }); await load(); })}>Mark as read</button>}</li>)}</ul>{!notices.length && <p>No notifications yet. Complete a baseline check and keep monitoring running.</p>}</section>
        <section className="editorial-section"><span className="section-index">ANALYST CONVERSATION</span><h2>Keep the context together.</h2>{editable && <form className="workspace-form" onSubmit={(event) => form(event, async (data) => { await request("comments", "POST", { cveId: data.get("cveId"), body: data.get("comment") }); await load(); })}><label>CVE identifier<input name="cveId" placeholder="CVE-2026-12345" pattern="[Cc][Vv][Ee]-[0-9]{4}-[0-9]{4,}" required maxLength={40} /></label><label>Comment<textarea name="comment" required maxLength={2000} rows={3} /></label><button disabled={busy}>Post comment</button></form>}
          <ul className="workspace-list">{comments.map((c) => <li key={c.id}><strong>{c.cve_id} · {c.author}</strong><p className="comment-body">{c.body}</p><small>{formatTime(c.created_at)}</small>{editable && (owner || c.user_id === session.user!.id) && <button onClick={() => void perform(async () => { await request(`comments/${c.id}`, "DELETE"); await load(); })}>Delete comment</button>}</li>)}</ul>{!comments.length && <p>No team comments yet.</p>}
        </section>
        <section className="editorial-section workspace-wide"><span className="section-index">WORKSPACE HISTORY · UP TO 90 DAYS</span><h2>Progress over time.</h2>{history.length ? <div className="workspace-table-wrap"><table><thead><tr><th>Day (UTC)</th><th>Assets</th><th>Indexed matches</th><th>Open triage</th><th>Resolved</th><th>Coverage</th></tr></thead><tbody>{history.map((row) => { const d = JSON.parse(row.data); return <tr key={row.day}><td>{row.day}</td><td>{d.assets}</td><td>{d.matches}</td><td>{d.open}</td><td>{d.resolved}</td><td>{d.partial ? "Limited" : "Within check limits"}</td></tr>; })}</tbody></table></div> : <p>Daily snapshots appear after monitoring checks. History begins when collection starts.</p>}</section>
        <section className="editorial-section workspace-wide"><span className="section-index">ACTIVITY HISTORY · LATEST 100</span><h2>A record of shared work.</h2><ul className="workspace-list activity-list">{activity.map((a) => <li key={a.id}><small>{formatTime(a.created_at)} · {a.actor || "System"}</small><strong>{a.action}</strong><span>{a.detail}</span></li>)}</ul></section>
      </div>}
    </>}
    {session?.user && <section className="editorial-section"><h2>Have an invitation?</h2><form className="workspace-inline-form" onSubmit={(event) => { event.preventDefault(); void perform(async () => { const result = await cloudRequest<{ workspaceId: string }>("workspaces/accept", "POST", { token: invite }); await cloud.refresh(); await cloud.select(result.workspaceId); setInvite(""); setMessage("Invitation accepted."); }); }}><label>Invitation token<input value={invite} onChange={(event) => setInvite(event.target.value)} autoComplete="off" required maxLength={100} /></label><button disabled={busy}>Accept invitation</button></form></section>}
  </div>;
}
