import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PUBLIC_HTML_CACHE_CONTROL,
  PUBLIC_EDGE_S_MAXAGE_SECONDS,
  STATIC_ICON_CACHE_CONTROL,
  STATIC_ICON_S_MAXAGE_SECONDS,
  STATIC_ICON_PATHS,
  cloudflarePublicHtmlCacheExpression,
  cloudflareStaticIconCacheExpression,
  expandUrlsForCloudflarePurge,
  isPublicEdgeCachePath,
  publicEdgeCacheHeaderSource,
  PRIVATE_EDGE_BYPASS_PATH_PREFIXES,
} from "./public-edge-cache";

describe("public edge cache policy", () => {
  it("uses a short shared edge lifetime", () => {
    assert.equal(PUBLIC_EDGE_S_MAXAGE_SECONDS, 300);
    assert.match(PUBLIC_HTML_CACHE_CONTROL, /s-maxage=300/);
    assert.match(PUBLIC_HTML_CACHE_CONTROL, /max-age=60/);
  });

  it("gives favicon and icons a one-day edge lifetime without must-revalidate", () => {
    assert.equal(STATIC_ICON_S_MAXAGE_SECONDS, 86_400);
    assert.match(STATIC_ICON_CACHE_CONTROL, /s-maxage=86400/);
    assert.doesNotMatch(STATIC_ICON_CACHE_CONTROL, /must-revalidate/);
    assert.deepEqual(
      [...STATIC_ICON_PATHS],
      ["/favicon.ico", "/favicon.svg", "/icon", "/apple-icon"],
    );
    const expr = cloudflareStaticIconCacheExpression();
    assert.match(expr, /http\.request\.uri\.path eq "\/favicon\.ico"/);
    assert.match(expr, /http\.request\.uri\.path eq "\/apple-icon"/);
  });

  it("matches only anonymous reference route groups", () => {
    assert.equal(
      publicEdgeCacheHeaderSource(),
      "/(blog|irctc-train-food-menu|glossary|chart-times)/:path*",
    );
    assert.equal(isPublicEdgeCachePath("/blog/foo"), true);
    assert.equal(isPublicEdgeCachePath("/irctc-train-food-menu"), true);
    assert.equal(isPublicEdgeCachePath("/glossary/rac"), true);
    assert.equal(isPublicEdgeCachePath("/chart-times/123"), true);
    assert.equal(isPublicEdgeCachePath("/pnr-status"), false);
    assert.equal(isPublicEdgeCachePath("/search-credits"), false);
    assert.equal(isPublicEdgeCachePath("/dashboard"), false);
  });

  it("keeps personalized and transactional prefixes on the bypass list", () => {
    for (const prefix of [
      "/api/",
      "/pnr-status",
      "/search-credits",
      "/booking",
      "/dashboard",
      "/chart-alert",
    ]) {
      assert.ok(PRIVATE_EDGE_BYPASS_PATH_PREFIXES.includes(prefix));
    }
  });

  it("builds a Cloudflare expression that scopes host, GET, paths, and auth cookie", () => {
    const expr = cloudflarePublicHtmlCacheExpression();
    assert.match(expr, /http\.host eq "lastberth\.com"/);
    assert.match(expr, /http\.request\.method eq "GET"/);
    assert.match(expr, /starts_with\(http\.request\.uri\.path, "\/blog"\)/);
    assert.match(
      expr,
      /starts_with\(http\.request\.uri\.path, "\/irctc-train-food-menu"\)/,
    );
    assert.match(expr, /len\(http\.request\.cookies\["__session"\]\) eq 0/);
    assert.doesNotMatch(expr, /pnr-status/);
  });

  it("expands purge URLs with an RSC variant when _rsc is missing", () => {
    const urls = expandUrlsForCloudflarePurge([
      "https://lastberth.com/blog/hello",
      "https://lastberth.com/blog/hi?_rsc=abc",
      "  ",
    ]);
    assert.deepEqual(
      urls.sort(),
      [
        "https://lastberth.com/blog/hello",
        "https://lastberth.com/blog/hello?_rsc=1",
        "https://lastberth.com/blog/hi?_rsc=abc",
      ].sort(),
    );
  });
});
