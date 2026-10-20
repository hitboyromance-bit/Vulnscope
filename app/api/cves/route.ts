import { NextRequest, NextResponse } from "next/server";
import { normalizeCve } from "@/lib/models/cve";
import { getDemoCves } from "@/lib/services/demo-cve-service";
import { nvdHeaders } from "@/lib/services/nvd-service";

const NVD_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const PAGE_SIZE = 20;
const CWE_FILTER_PAGE_SIZE = 2000;

function integerParam(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = (params.get("q") ?? "").trim();
  const severity = (params.get("severity") ?? "").toUpperCase();
  const cweId = (params.get("cweId") ?? "").trim().toUpperCase();
  const period = params.get("days") ?? "30";
  const startIndex = integerParam(params.get("startIndex"), 0, 20000);
  const cveId = query.match(/^CVE-\d{4}-\d{4,}$/i)?.[0].toUpperCase();

  if (query.length > 120 || /[\u0000-\u001f]/.test(query)) {
    return NextResponse.json({ error: "Search must be 120 characters or fewer." }, { status: 400 });
  }
  if (query.length > 0 && query.length < 3) {
    return NextResponse.json({ error: "Use at least 3 characters to search NVD." }, { status: 400 });
  }
  if (cweId && !/^CWE-\d{1,5}$/.test(cweId)) {
    return NextResponse.json({ error: "Enter a weakness identifier such as CWE-79." }, { status: 400 });
  }
  if (startIndex === null) return NextResponse.json({ error: "Invalid page offset." }, { status: 400 });
  if (!["", "CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(severity)) {
    return NextResponse.json({ error: "Unsupported severity filter." }, { status: 400 });
  }
  if (!["7", "30", "90"].includes(period)) {
    return NextResponse.json({ error: "Select a 7, 30, or 90 day window." }, { status: 400 });
  }

  const nvdParams = new URLSearchParams({
    resultsPerPage: String(cweId ? CWE_FILTER_PAGE_SIZE : PAGE_SIZE),
    startIndex: "0",
  });
  if (cveId) {
    nvdParams.set("cveId", cveId);
  } else {
    const end = new Date();
    end.setUTCSeconds(0, 0);
    const start = new Date(end.getTime() - Number(period) * 24 * 60 * 60 * 1000);
    nvdParams.set("pubStartDate", start.toISOString());
    nvdParams.set("pubEndDate", end.toISOString());
    if (query) nvdParams.set("keywordSearch", query);
  }
  if (severity) nvdParams.set("cvssV3Severity", severity);

  try {
    const response = await fetch(`${NVD_URL}?${nvdParams}`, {
      headers: nvdHeaders(),
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const fallback = getDemoCves({ query, severity, cweId, days: Number(period) || 30 });
      return NextResponse.json(
        {
          records: fallback,
          totalResults: fallback.length,
          pageSize: PAGE_SIZE,
          startIndex,
          fetchedAt: new Date().toISOString(),
          source: "Offline preview dataset",
          mode: "demo",
          warning: response.status === 429
            ? "NVD rate limit reached. Using the offline preview dataset until the upstream feed recovers."
            : "NVD is currently unavailable. Showing the editor preview dataset so the briefing still works.",
        },
        { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
      );
    }

    let data = (await response.json()) as {
      totalResults?: number;
      vulnerabilities?: { cve: Parameters<typeof normalizeCve>[0] }[];
    };
    if (cweId && (data.totalResults ?? 0) > CWE_FILTER_PAGE_SIZE) {
      return NextResponse.json(
        { error: "Too many records to filter by weakness at once. Narrow the publication window or add a keyword." },
        { status: 422 },
      );
    }
    if (!cweId && !cveId && (data.totalResults ?? 0) > PAGE_SIZE) {
      const latestStartIndex = Math.max((data.totalResults ?? 0) - PAGE_SIZE - startIndex, 0);
      nvdParams.set("startIndex", String(latestStartIndex));
      const latestResponse = await fetch(`${NVD_URL}?${nvdParams}`, {
        headers: nvdHeaders(),
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(15000),
      });
      if (!latestResponse.ok) {
        throw new Error(`NVD latest-page request failed with HTTP ${latestResponse.status}.`);
      }
      data = await latestResponse.json();
    }

    const vulnerabilities = data.vulnerabilities ?? [];
    const matchingVulnerabilities = cweId
      ? vulnerabilities.filter(({ cve }) => cve.weaknesses?.some((weakness) =>
        weakness.description?.some((item) => item.lang === "en" && item.value.trim().toUpperCase() === cweId),
      ))
      : vulnerabilities;
    const records = matchingVulnerabilities
      .map(({ cve }) => normalizeCve(cve))
      .sort((left, right) =>
        Date.parse(right.published) - Date.parse(left.published) || right.id.localeCompare(left.id),
      );
    return NextResponse.json(
      {
        records: cweId ? records.slice(startIndex, startIndex + PAGE_SIZE) : records,
        totalResults: cweId ? records.length : data.totalResults ?? 0,
        pageSize: PAGE_SIZE,
        startIndex,
        fetchedAt: new Date().toISOString(),
        source: "National Vulnerability Database",
        mode: "live",
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch (error) {
    console.error("NVD request failed:", error);
    const fallback = getDemoCves({ query, severity, cweId, days: Number(period) || 30 });
    return NextResponse.json(
      {
        records: fallback,
        totalResults: fallback.length,
        pageSize: PAGE_SIZE,
        startIndex,
        fetchedAt: new Date().toISOString(),
        source: "Offline preview dataset",
        mode: "demo",
        warning: "Unable to reach NVD right now. The dashboard is showing the offline preview dataset while the live feed recovers.",
      },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  }
}
