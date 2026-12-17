function normalizeHttpBaseUrl(
  raw: string | undefined,
  fallback: string,
): string {
  return typeof raw === "string" && raw.startsWith("http")
    ? raw.replace(/\/+$/, "")
    : fallback;
}

/**
 * Helper to get the canonical base URL for the application across environments.
 */
export function getBaseUrl(): string {
  const siteUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);

  return normalizeHttpBaseUrl(siteUrl, "https://lastberth.com");
}

/**
 * Canonical public API base URL for backend endpoints (/api/booking-v2/*, /api/search-credits/*).
 */
export function getApiBaseUrl(): string {
  return normalizeHttpBaseUrl(
    process.env.NEXT_PUBLIC_API_URL || process.env.API_URL,
    "https://api.lastberth.com",
  );
}
