/**
 * Shared edge-cache policy for anonymous public HTML (and RSC `_rsc` variants).
 * Imported by `next.config.mjs` and re-exported from `public-edge-cache.ts`.
 *
 * Short edge TTL + publish-time Cloudflare purge (see docs/cdn-caching.md).
 * Keep personalized PNR / balances / payments off this list.
 */

/** Browser hint; keep short so edits show up without a hard refresh. */
export const PUBLIC_EDGE_BROWSER_MAX_AGE_SECONDS = 60;

/** Cloudflare / shared CDN freshness window (short; purge on publish). */
export const PUBLIC_EDGE_S_MAXAGE_SECONDS = 300;

/** Soft-serve stale while revalidating at the edge. */
export const PUBLIC_EDGE_STALE_WHILE_REVALIDATE_SECONDS = 86_400;

export const PUBLIC_HTML_CACHE_CONTROL = [
  "public",
  `max-age=${PUBLIC_EDGE_BROWSER_MAX_AGE_SECONDS}`,
  `s-maxage=${PUBLIC_EDGE_S_MAXAGE_SECONDS}`,
  `stale-while-revalidate=${PUBLIC_EDGE_STALE_WHILE_REVALIDATE_SECONDS}`,
].join(", ");

/** Never share these across users or store at a shared CDN. */
export const PRIVATE_NO_STORE_CACHE_CONTROL =
  "private, no-cache, no-store, max-age=0, must-revalidate";

/**
 * Stable public icons (`/favicon.ico`, `/favicon.svg`, `/icon`, `/apple-icon`).
 * One-day edge TTL initially — high request volume, rarely changes.
 * Avoid `must-revalidate` so Cloudflare can serve HIT within the TTL.
 */
export const STATIC_ICON_BROWSER_MAX_AGE_SECONDS = 86_400;
export const STATIC_ICON_S_MAXAGE_SECONDS = 86_400;
export const STATIC_ICON_STALE_WHILE_REVALIDATE_SECONDS = 604_800;

export const STATIC_ICON_CACHE_CONTROL = [
  "public",
  `max-age=${STATIC_ICON_BROWSER_MAX_AGE_SECONDS}`,
  `s-maxage=${STATIC_ICON_S_MAXAGE_SECONDS}`,
  `stale-while-revalidate=${STATIC_ICON_STALE_WHILE_REVALIDATE_SECONDS}`,
].join(", ");

/** Exact paths covered by the favicon/icon edge-cache rule. */
export const STATIC_ICON_PATHS = Object.freeze([
  "/favicon.ico",
  "/favicon.svg",
  "/icon",
  "/apple-icon",
]);

export function cloudflareStaticIconCacheExpression(host = "lastberth.com") {
  const pathClause = STATIC_ICON_PATHS.map(
    (path) => `http.request.uri.path eq "${path}"`,
  ).join(" or ");
  return `(http.host eq "${host}" and http.request.method eq "GET" and (${pathClause}))`;
}

/**
 * Anonymous reference surfaces safe for shared edge HTML caching.
 * Excludes PNR results, dashboards, booking, payments, and credit wallets.
 */
export const PUBLIC_EDGE_CACHE_ROUTE_GROUPS = Object.freeze([
  "blog",
  "irctc-train-food-menu",
  "glossary",
  "chart-times",
]);

/** Next.js `headers()` `source` matcher for the public groups above. */
export function publicEdgeCacheHeaderSource() {
  return `/(${PUBLIC_EDGE_CACHE_ROUTE_GROUPS.join("|")})/:path*`;
}

/** Path prefixes that must never be eligible for shared HTML/API caching. */
export const PRIVATE_EDGE_BYPASS_PATH_PREFIXES = Object.freeze([
  "/api/",
  "/auth/",
  "/callback",
  "/dashboard",
  "/search-credits",
  "/booking",
  "/split-booking",
  "/admin",
  "/pnr-status",
  "/chart-vacancy",
  "/chart-alert",
  "/login",
  "/register",
  "/refund",
]);

/**
 * Cloudflare Cache Rules expression for lastberth.com anonymous public pages.
 * Keeps full query string in the default cache key so Next.js `_rsc` variants
 * do not collide with HTML (CDN must not strip query params).
 */
export function cloudflarePublicHtmlCacheExpression(host = "lastberth.com") {
  const pathClause = PUBLIC_EDGE_CACHE_ROUTE_GROUPS.map(
    (group) => `starts_with(http.request.uri.path, "/${group}")`,
  ).join(" or ");

  return [
    `(http.host eq "${host}"`,
    `and http.request.method eq "GET"`,
    `and (${pathClause})`,
    // Auth0 encrypted session — never share personalized chrome.
    `and len(http.request.cookies["__session"]) eq 0)`,
  ].join("\n ");
}

/**
 * Expand publish URLs so Cloudflare purges cover HTML and a common RSC key.
 * Next.js may use hashed `_rsc` values; prefix/host purges remain the reliable
 * bulk option when many variants exist.
 */
export function expandUrlsForCloudflarePurge(urls) {
  const out = new Set();
  for (const raw of urls) {
    const trimmed = String(raw).trim();
    if (!trimmed) continue;
    out.add(trimmed);
    try {
      const u = new URL(trimmed);
      if (!u.searchParams.has("_rsc")) {
        const rsc = new URL(u.href);
        rsc.searchParams.set("_rsc", "1");
        out.add(rsc.toString());
      }
    } catch {
      // Non-URL strings are passed through unchanged.
    }
  }
  return [...out];
}

export function isPublicEdgeCachePath(pathname) {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return PUBLIC_EDGE_CACHE_ROUTE_GROUPS.some(
    (group) => path === `/${group}` || path.startsWith(`/${group}/`),
  );
}
