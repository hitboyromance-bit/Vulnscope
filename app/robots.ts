import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "@/lib/services/site-config-service";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getPublicSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/inventory", "/assistant", "/settings"],
    },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
  };
}
