import { withSentryConfig } from "@sentry/nextjs";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  PUBLIC_HTML_CACHE_CONTROL,
  STATIC_ICON_CACHE_CONTROL,
  publicEdgeCacheHeaderSource,
} from "./lib/cdn/public-edge-cache.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @param {string} phase */
export default function configFactory(phase) {
  /** @type {import('next').NextConfig} */
  const nextConfig = {
    distDir: process.env.NEXT_DIST_DIR || ".next",
    output: process.env.NEXT_EXPORT === "true" ? "export" : undefined,
    images: {
      ...(process.env.NEXT_EXPORT === "true" ? { unoptimized: true } : {}),
      remotePatterns: [
        {
          protocol: "https",
          hostname: "s6.imgcdn.dev",
        },
        {
          protocol: "https",
          hostname: "**.imgcdn.dev",
        },
      ],
    },
    compress: true,
    poweredByHeader: false,
    turbopack: {
      root: __dirname,
    },
    outputFileTracingExcludes: {
      "*": ["./next.config.mjs", "content/chart-times/**"],
    },
    cacheMaxMemorySize: 25 * 1024 * 1024,
    experimental: {
      optimizePackageImports: [
        "lucide-react",
        "flowbite",
        "clsx",
        "tailwind-merge",
      ],
    },
    env: {
      IS_BUILD_PHASE: phase === PHASE_PRODUCTION_BUILD ? "1" : "",
    },
    webpack: (config) => {
      config.module = {
        ...config.module,
        exprContextCritical: false,
      };
      return config;
    },
    async redirects() {
      return [
        {
          // Chart-vacancy tool moved from /seat-status; keep the old URL working (301).
          source: "/seat-status",
          destination: "/chart-vacancy",
          statusCode: 301,
        },
        {
          source: "/irctc-train-food-menu/ac-2a-3a-cc",
          destination: "/irctc-train-food-menu/ac-coach-food-menu-prices",
          statusCode: 308,
        },
        {
          source: "/irctc-train-food-menu/duronto-sleeper",
          destination:
            "/irctc-train-food-menu/duronto-sleeper-class-food-menu-prices",
          statusCode: 308,
        },
        {
          source: "/trains/diwali",
          destination: "/special-trains/diwali",
          statusCode: 308,
        },
        {
          source: "/special-trains/dusshera",
          destination: "/special-trains/dussehra",
          statusCode: 308,
        },
        {
          source: "/trains/vande_bharat",
          destination: "/trains/vande-bharat",
          statusCode: 308,
        },
        {
          source: "/v1",
          destination: "/",
          statusCode: 308,
        },
        {
          source: "/blog/irctc-vikalp-scheme-guide",
          destination: "/blog/irctc-vikalp-scheme-explained",
          statusCode: 308,
        },
        {
          source: "/blog/:lang(mr|hi|bn|ta|te|ml)/irctc-vikalp-scheme-guide",
          destination: "/blog/:lang/irctc-vikalp-scheme-explained",
          statusCode: 308,
        },
        {
          source: "/irctc-retiring-room-booking-rules-dormitory",
          destination: "/blog/irctc-retiring-room-booking-rules-dormitory",
          statusCode: 308,
        },
        {
          source: "/irctc-train-food-menu/duronto",
          destination:
            "/irctc-train-food-menu/duronto-express-food-menu-prices",
          statusCode: 308,
        },
        ...[
          "chennai-to-bangalore",
          "bangalore-to-chennai",
          "mumbai-to-bangalore",
          "bangalore-to-mumbai",
          "delhi-to-bangalore",
          "bangalore-to-delhi",
          "hyderabad-to-bangalore",
          "bangalore-to-hyderabad",
          "ernakulam-to-bangalore",
          "bangalore-to-ernakulam",
          "coimbatore-to-bangalore",
          "bangalore-to-coimbatore",
          "mysuru-to-bangalore",
          "bangalore-to-mysuru",
        ].map((legacySlug) => ({
          source: `/routes/${legacySlug}`,
          destination: `/routes/${legacySlug.replace("bangalore", "bengaluru")}`,
          statusCode: 308,
        })),
      ];
    },
    async headers() {
      return [
        {
          // Stable public icons — one-day shared TTL, no must-revalidate.
          // Served from public/ (favicon) so Last-Modified/ETag stay content-stable.
          source: "/favicon.ico",
          headers: [{ key: "Cache-Control", value: STATIC_ICON_CACHE_CONTROL }],
        },
        {
          source: "/favicon.svg",
          headers: [{ key: "Cache-Control", value: STATIC_ICON_CACHE_CONTROL }],
        },
        {
          source: "/icon",
          headers: [{ key: "Cache-Control", value: STATIC_ICON_CACHE_CONTROL }],
        },
        {
          source: "/apple-icon",
          headers: [{ key: "Cache-Control", value: STATIC_ICON_CACHE_CONTROL }],
        },
        {
          // Anonymous blog + reference HTML only. Cloudflare still needs Cache
          // Rules to honor s-maxage on HTML (default CF behavior is DYNAMIC).
          source: publicEdgeCacheHeaderSource(),
          headers: [
            {
              key: "Cache-Control",
              value: PUBLIC_HTML_CACHE_CONTROL,
            },
          ],
        },
        {
          // Personalized / transactional surfaces — never share at the edge.
          source:
            "/(pnr-status|chart-vacancy|dashboard|search-credits|booking|split-booking|chart-alert|login|register|refund|admin)/:path*",
          headers: [
            {
              key: "Cache-Control",
              value: PRIVATE_NO_STORE_CACHE_CONTROL,
            },
          ],
        },
        {
          source: "/:path*",
          headers: [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains; preload",
            },
            {
              key: "X-Content-Type-Options",
              value: "nosniff",
            },
            {
              key: "X-Frame-Options",
              value: "DENY",
            },
            {
              key: "X-XSS-Protection",
              value: "1; mode=block",
            },
            {
              key: "Referrer-Policy",
              value: "strict-origin-when-cross-origin",
            },
            {
              key: "Permissions-Policy",
              value: "camera=(), microphone=(), geolocation=()",
            },
            {
              key: "Link",
              value:
                '</.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc"; type="application/json", </blog>; rel="service-doc"; type="text/html", </llms.txt>; rel="describedby"; type="text/plain", </llms-full.txt>; rel="alternate"; type="text/plain"',
            },
          ],
        },
        {
          source: "/:path*",
          has: [
            {
              type: "query",
              key: "from",
            },
          ],
          headers: [
            {
              key: "X-Robots-Tag",
              value: "noindex, nofollow",
            },
          ],
        },
        {
          source: "/:path*",
          has: [
            {
              type: "query",
              key: "to",
            },
          ],
          headers: [
            {
              key: "X-Robots-Tag",
              value: "noindex, nofollow",
            },
          ],
        },
        {
          source: "/:path*",
          has: [
            {
              type: "query",
              key: "train",
            },
          ],
          headers: [
            {
              key: "X-Robots-Tag",
              value: "noindex, nofollow",
            },
          ],
        },
      ];
    },
  };

  if (phase !== PHASE_PRODUCTION_BUILD) {
    return nextConfig;
  }

  return withSentryConfig(nextConfig, {
    silent: !process.env.CI,
    widenClientFileUpload: true,
    tunnelRoute: "/monitoring",
    webpack: {
      treeshake: {
        removeDebugLogging: true,
      },
    },
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
  });
}
