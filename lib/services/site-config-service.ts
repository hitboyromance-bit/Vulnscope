const LOCAL_SITE_URL = "http://localhost:3000";

export type LegalSiteDetails = {
  operator: string;
  privacyEmail: string;
  jurisdiction: string;
};

export function getPublicSiteUrl(): URL {
  const vercelDomain = process.env.VERCEL === "1"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim()
    : undefined;
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
    || (vercelDomain ? `https://${vercelDomain}` : undefined);
  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_SITE_URL must be set to the public HTTPS origin before production builds.");
    }
    return new URL(LOCAL_SITE_URL);
  }

  let siteUrl: URL;
  try {
    siteUrl = new URL(configuredUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an absolute URL.");
  }
  if (siteUrl.username || siteUrl.password || siteUrl.search || siteUrl.hash || siteUrl.pathname !== "/") {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an origin without credentials, path, query, or fragment.");
  }
  if (process.env.NODE_ENV === "production" && siteUrl.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS in production.");
  }
  return siteUrl;
}

export function getLegalSiteDetails(): LegalSiteDetails {
  const operator = process.env.SITE_OPERATOR_NAME?.trim() ?? "";
  const privacyEmail = process.env.PRIVACY_CONTACT_EMAIL?.trim() ?? "";
  const jurisdiction = process.env.TERMS_JURISDICTION?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    const missing = [
      !operator && "SITE_OPERATOR_NAME",
      !privacyEmail && "PRIVACY_CONTACT_EMAIL",
      !jurisdiction && "TERMS_JURISDICTION",
    ].filter(Boolean);
    if (missing.length) {
      throw new Error(`Set ${missing.join(", ")} before generating the production legal pages.`);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(privacyEmail)) {
      throw new Error("PRIVACY_CONTACT_EMAIL must be a valid email address.");
    }
  }
  return {
    operator: operator || "Site operator",
    privacyEmail,
    jurisdiction,
  };
}
