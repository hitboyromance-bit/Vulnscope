import { resultsHref } from "@/lib/models/research";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  params.delete("view");
  const location = resultsHref(params);
  return new Response(null, { status: 307, headers: { location } });
}
