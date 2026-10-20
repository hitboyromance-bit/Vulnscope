import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "@/lib/services/site-config-service";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getPublicSiteUrl();
  return ["/", "/analytics", "/privacy", "/terms"].map((path) => ({
    url: new URL(path, siteUrl).toString(),
    changeFrequency: path === "/" ? "daily" : "monthly",
    priority: path === "/" ? 1 : 0.5,
  }));
}
