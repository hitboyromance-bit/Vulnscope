import type { SharedDocument } from "@/lib/models/cloud-workspace";

export const REMOTE_CHANGE = "vulnoscope:remote-change";
export const LOCAL_CHANGE = "vulnoscope:local-change";
const keys = ["vulnscope.inventory", "vulnscope.watchlist", "vulnscope.saved-searches"];
let writable = true;
export function setWorkspaceWritable(value: boolean) { writable = value; }
export function canEditWorkspace() { return writable; }
export function saveLocalValue(key: string, value: unknown) {
  const text = JSON.stringify(value);
  if (localStorage.getItem(key) === text) return;
  if (!writable) return;
  localStorage.setItem(key, text);
  window.dispatchEvent(new Event(LOCAL_CHANGE));
}
export function readLocalDocument(): SharedDocument {
  const values = keys.map((key) => JSON.parse(localStorage.getItem(key) || "[]"));
  return { inventory: values[0], watchlist: values[1], searches: values[2] };
}
export function replaceLocalDocument(document: SharedDocument) {
  [document.inventory, document.watchlist, document.searches].forEach((value, i) => localStorage.setItem(keys[i], JSON.stringify(value)));
  localStorage.removeItem("vulnscope.search-alerts");
  window.dispatchEvent(new Event(REMOTE_CHANGE));
}
export async function cloudRequest<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(30000) });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || "Request failed."), { status: response.status });
  return result as T;
}
