import { redirect } from "next/navigation";
export const metadata = { title: "Shared workspace", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ invite?: string }> }) { const { invite } = await searchParams; redirect(`/?panel=workspace${invite ? `&invite=${encodeURIComponent(invite)}` : ""}`); }
