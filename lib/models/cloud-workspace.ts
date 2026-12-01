import { z } from "zod";
const referenceUrl = z.string().url().max(2000).refine((value) => /^https?:\/\//i.test(value), "References must use HTTP or HTTPS.");

export const assetSchema = z.object({
  id: z.string().min(1).max(100), vendor: z.string().trim().min(1).max(120), product: z.string().trim().min(1).max(120),
  version: z.string().max(80), environment: z.string().max(80), criticality: z.enum(["critical", "high", "medium", "low"]),
  addedAt: z.string().datetime(), cpe: z.string().max(500).optional(),
});
const recordSchema = z.object({
  id: z.string().regex(/^CVE-\d{4}-\d{4,}$/), description: z.string().max(50000), severity: z.enum(["Critical", "High", "Medium", "Low", "None", "Unknown"]),
  score: z.number().min(0).max(10).nullable(), vector: z.string().max(300).nullable(), published: z.string().max(50), lastModified: z.string().max(50),
  cvssVersion: z.string().max(20).nullable().optional(), scoringSource: z.string().max(500).nullable().optional(),
  products: z.array(z.string().max(500)).max(500), affectedConfigurations: z.array(z.object({ product: z.string().max(500), versions: z.string().max(1000), vulnerable: z.boolean().nullable(), criteria: z.string().max(1000).optional(), versionStartIncluding: z.string().optional(), versionStartExcluding: z.string().optional(), versionEndIncluding: z.string().optional(), versionEndExcluding: z.string().optional() })).max(500),
  weaknesses: z.array(z.string().max(1000)).max(100), references: z.array(z.object({ url: referenceUrl, source: z.string().max(500).nullable(), tags: z.array(z.string().max(100)).max(20).optional() })).max(100),
  knownExploited: z.boolean(), cisaActionDue: z.string().max(100).nullable(), cisaRequiredAction: z.string().max(5000).nullable(), status: z.string().max(100).nullable(),
});
export const sharedDocumentSchema = z.object({
  inventory: z.array(assetSchema).max(500),
  watchlist: z.array(z.object({ id: z.string().regex(/^CVE-\d{4}-\d{4,}$/), status: z.enum(["monitor", "investigate", "mitigate", "resolved"]), addedAt: z.string().datetime(), owner: z.string().max(100).optional(), dueDate: z.string().max(10).optional(), notes: z.string().max(1000).optional(), cachedRecord: recordSchema.optional() })).max(500),
  searches: z.array(z.object({ id: z.string().min(1).max(100), name: z.string().trim().min(1).max(80), query: z.string().max(120), cweId: z.string().max(9), severity: z.enum(["all", "CRITICAL", "HIGH", "MEDIUM", "LOW"]), days: z.enum(["7", "30", "90"]), seenIds: z.array(z.string().max(40)).max(500), lastCheckedAt: z.string().max(50) })).max(50),
}).superRefine((document, context) => {
  for (const key of ["inventory", "watchlist", "searches"] as const) if (new Set(document[key].map((item) => item.id)).size !== document[key].length) context.addIssue({ code: "custom", path: [key], message: "Identifiers must be unique." });
  document.watchlist.forEach((entry, index) => { if (entry.cachedRecord && entry.cachedRecord.id !== entry.id) context.addIssue({ code: "custom", path: ["watchlist", index], message: "Cached record must match the watchlist identifier." }); });
});
export type SharedDocument = z.infer<typeof sharedDocumentSchema>;
export type WorkspaceRole = "owner" | "editor" | "viewer";
export type CloudWorkspace = { id: string; name: string; role: WorkspaceRole };
export type CloudUser = { id: string; email: string; name: string };
export const emptySharedDocument = (): SharedDocument => ({ inventory: [], watchlist: [], searches: [] });
export type DocumentVersion = { document: SharedDocument; revision: number };
export type SessionState = { user: CloudUser | null; workspaces: CloudWorkspace[]; registrationEnabled: boolean; storage: "sqlite" | "postgresql" | "unavailable" };
