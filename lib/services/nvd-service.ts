export function nvdHeaders(): HeadersInit {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (process.env.NVD_API_KEY) headers.apiKey = process.env.NVD_API_KEY;
  return headers;
}
