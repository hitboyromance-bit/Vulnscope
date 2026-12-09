import { legacyChatbotHref } from "@/lib/models/research";

export function GET(request: Request) {
  const location = legacyChatbotHref(new URL(request.url).searchParams);
  return new Response(null, { status: 307, headers: { location } });
}
