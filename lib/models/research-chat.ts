import { z } from "zod";
const sourceUrl = z.string().url().max(2000).refine((value) => /^https?:\/\//i.test(value));
const source = z.object({ id: z.string().min(1).max(100), url: sourceUrl });
export const researchMessageSchema = z.object({
  role: z.enum(["user", "assistant"]), text: z.string().min(1).max(50000), provider: z.string().max(100).optional(),
  sources: z.array(source).max(20).optional(),
  advisories: z.array(z.object({ url: sourceUrl, retrievedAt: z.string().max(50) })).max(20).optional(),
  weaknessSources: z.array(source).max(20).optional(),
});
export type ResearchMessage = z.infer<typeof researchMessageSchema>;
const threadSchema = z.object({
  id: z.string().min(1).max(100), title: z.string().max(100), updatedAt: z.string().datetime(),
  contextIds: z.array(z.string().regex(/^CVE-\d{4}-\d{4,}$/).max(40)).max(5),
  messages: z.array(researchMessageSchema).min(1).max(60),
});
export type ResearchThread = z.infer<typeof threadSchema>;
export function parseResearchHistory(raw: string): ResearchThread[] {
  try {
    if (raw.length > 4000000) return [];
    const value: unknown = JSON.parse(raw); if (!Array.isArray(value)) return [];
    const ids = new Set<string>();
    return value.slice(0, 20).flatMap((item) => {
      const result = threadSchema.safeParse(item); if (!result.success || ids.has(result.data.id)) return [];
      ids.add(result.data.id); return [{ ...result.data, contextIds: [...new Set(result.data.contextIds)] }];
    });
  } catch { return []; }
}
