import type { MetadataRoute } from "next";
import { listBlogPosts } from "@/lib/blog";
import { indexableTranslations } from "@/lib/blog-quality";
import {
  getAllGlossaryTerms,
  listAvailableGlossaryLangs,
} from "@/lib/seo/glossary-db";
import { listIndexedRoutes } from "@/lib/seo/route-timetable";
import { listChartTimesIndex } from "@/lib/chartTimes";
import { listTrainFoodMenuIndex } from "@/lib/trainFoodMenu";
import { listStandardMenuSlugs } from "@/lib/standardMenu";
import { HOME_LANGS } from "@/lib/home/home-langs";
import { buildLocalizedHreflang } from "@/lib/seo/metadata";
import type { SitemapBucket } from "@/lib/seo/sitemap-buckets";
import { getBaseUrl } from "@/lib/site-url";
import { listSorankArticles } from "@/lib/sorank";

export const SITEMAP_BASE_URL = getBaseUrl();

function url(pathname: string): string {
  const p = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${SITEMAP_BASE_URL}${p}`;
}

function parseValidDate(iso?: string, now = new Date()): Date | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.getTime() > now.getTime() ? now : d;
}

// The "pages" bucket: homepages, tool routes, glossary, train-route pages, and
// the localized blog (index + posts) — everything content/money-page and every
// URL that carries hreflang alternates.
async function pagesBucket(): Promise<MetadataRoute.Sitemap> {
  // Static core routes.
  // NOTE: /search is a noindex results page and /booking/v2 redirects to "/",
  // so neither belongs in the sitemap.
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: url("/chart-times") },
    { url: url("/chart-times/rajdhani-express") },
    { url: url("/chart-times/shatabdi-express") },
    { url: url("/chart-times/garib-rath") },
    { url: url("/chart-times/vande-bharat") },
    { url: url("/pnr-status") },
    { url: url("/tatkal-planner") },
    { url: url("/special-trains") },
    { url: url("/special-trains/diwali") },
    { url: url("/special-trains/chhath") },
    { url: url("/special-trains/dussehra") },
    { url: url("/special-trains/puja") },
    { url: url("/trains") },
    { url: url("/trains/vande-bharat") },
    { url: url("/trains/shatabdi") },
    { url: url("/trains/rajdhani") },
    { url: url("/trains/garib-rath") },
    { url: url("/trains/humsafar") },
    { url: url("/trains/duronto") },
    { url: url("/trains/tejas") },
    { url: url("/trains/amrit-bharat") },
    { url: url("/routes") },
    { url: url("/refund") },
    { url: url("/cancel-booking") },
    { url: url("/about") },
    { url: url("/contact") },
    { url: url("/terms") },
    { url: url("/privacy") },
    { url: url("/disclaimer") },
  ];

  // Localized homepage (/ for English, /<lang> for the rest) with hreflang.
  const homeAlternates = buildLocalizedHreflang(HOME_LANGS, (l) =>
    l === "en" ? url("/") : url(`/${l}`),
  );
  const homeRoutes: MetadataRoute.Sitemap = HOME_LANGS.map((lang) => ({
    url: lang === "en" ? url("/") : url(`/${lang}`),
    alternates: { languages: homeAlternates },
  }));

  // Localized chart-vacancy pages (/chart-vacancy and /hi/chart-vacancy).
  const chartVacancyLangs = ["en", "hi"] as const;
  const chartVacancyAlternates = buildLocalizedHreflang(
    chartVacancyLangs,
    (l) => (l === "hi" ? url("/hi/chart-vacancy") : url("/chart-vacancy")),
  );
  const chartVacancyRoutes: MetadataRoute.Sitemap = chartVacancyLangs.map(
    (lang) => ({
      url: lang === "hi" ? url("/hi/chart-vacancy") : url("/chart-vacancy"),
      alternates: { languages: chartVacancyAlternates },
    }),
  );

  // Glossary: index + term pages, per language that has a translation file.
  const glossaryTerms = getAllGlossaryTerms();
  const glossaryLangs = listAvailableGlossaryLangs(); // ["en", ...translated]
  const glossaryIndexAlternates = buildLocalizedHreflang(glossaryLangs, (l) =>
    url(l === "en" ? "/glossary" : `/glossary/${l}`),
  );
  const glossaryRoutes: MetadataRoute.Sitemap = [];
  for (const lang of glossaryLangs) {
    const indexPath = lang === "en" ? "/glossary" : `/glossary/${lang}`;
    glossaryRoutes.push({
      url: url(indexPath),
      alternates: { languages: glossaryIndexAlternates },
    });
  }
  for (const term of glossaryTerms) {
    const termAlternates = buildLocalizedHreflang(glossaryLangs, (l) =>
      url(l === "en" ? `/glossary/${term.id}` : `/glossary/${l}/${term.id}`),
    );
    for (const lang of glossaryLangs) {
      const termPath =
        lang === "en" ? `/glossary/${term.id}` : `/glossary/${lang}/${term.id}`;
      glossaryRoutes.push({
        url: url(termPath),
        alternates: { languages: termAlternates },
      });
    }
  }

  // Train route pages.
  const routes = listIndexedRoutes();
  const trainRouteRoutes: MetadataRoute.Sitemap = routes.map((r) => ({
    url: url(`/routes/${r.slug}`),
  }));

  // Localized blog index routes (e.g. /blog, /blog/hi, etc.)
  const langs = ["en", "mr", "hi", "bn", "ta", "te", "ml"];
  const blogIndexAlternates = buildLocalizedHreflang(langs, (l) =>
    l === "en" ? url("/blog") : url(`/blog/${l}`),
  );
  const blogIndexRoutes: MetadataRoute.Sitemap = langs.map((lang) => ({
    url: lang === "en" ? url("/blog") : url(`/blog/${lang}`),
    alternates: { languages: blogIndexAlternates },
  }));

  // Localized blog post routes.
  const posts = listBlogPosts();
  const postRoutes: MetadataRoute.Sitemap = [];
  for (const p of posts) {
    // Only emit indexable languages — broken machine translations are dropped
    // from both the sitemap and the hreflang alternates (see lib/blog-quality).
    const availableLangs = indexableTranslations(p.slug);
    const alternates = buildLocalizedHreflang(availableLangs, (l) =>
      l === "en" ? url(`/blog/${p.slug}`) : url(`/blog/${l}/${p.slug}`),
    );

    const lastModified = parseValidDate(
      `${(p.updated ?? p.date).slice(0, 10)}T00:00:00Z`,
    );
    for (const l of availableLangs) {
      postRoutes.push({
        url: l === "en" ? url(`/blog/${p.slug}`) : url(`/blog/${l}/${p.slug}`),
        ...(lastModified ? { lastModified } : {}),
        alternates: { languages: alternates },
      });
    }
  }

  const sorankPosts = await listSorankArticles();
  const sorankRoutes: MetadataRoute.Sitemap = sorankPosts.map((article) => {
    const lastModified = parseValidDate(article.updatedAt);
    return {
      url: article.canonicalUrl,
      ...(lastModified ? { lastModified } : {}),
    };
  });

  return [
    ...homeRoutes,
    ...chartVacancyRoutes,
    ...staticRoutes,
    ...glossaryRoutes,
    ...trainRouteRoutes,
    ...blogIndexRoutes,
    ...postRoutes,
    ...sorankRoutes,
  ];
}

// The "trains" bucket: the top-500 slugged train detail pages that
// generateStaticParams pre-renders (/trains/12015-ajmer-shatabdi).
async function trainsBucket(): Promise<MetadataRoute.Sitemap> {
  const { getTopTrainSlugs } = await import("@/lib/trainSlug");
  return getTopTrainSlugs(500).map((slug) => ({
    url: url(`/trains/${slug}`),
  }));
}

// The "confirmed-tickets" bucket: the top-500 slugged train confirmed tickets pages
// (/train/confirmed_tickets/12015-ajmer-shatabdi).
async function confirmedTicketsBucket(): Promise<MetadataRoute.Sitemap> {
  const { getTopTrainSlugs } = await import("@/lib/trainSlug");
  return getTopTrainSlugs(500).map((slug) => ({
    url: url(`/train/confirmed_tickets/${slug}`),
  }));
}

// The "chart-times" bucket: only pages with published chart times, using each
// file's real generatedAt timestamp rather than a uniform build-time clock.
function chartTimesBucket(): MetadataRoute.Sitemap {
  return listChartTimesIndex()
    .filter((t) => t.hasChartTimes)
    .map((t) => {
      const lastModified = parseValidDate(t.generatedAt);
      return {
        url: url(`/chart-times/${t.slug}`),
        ...(lastModified ? { lastModified } : {}),
      };
    });
}

// The "food-menu" bucket: index + every committed food-menu page.
function foodMenuBucket(): MetadataRoute.Sitemap {
  return [
    { url: url("/irctc-train-food-menu") },
    { url: url("/irctc-train-food-menu/mail-express-humsafar") },
    ...listStandardMenuSlugs().map((slug) => ({
      url: url(`/irctc-train-food-menu/${slug}`),
    })),
    ...listTrainFoodMenuIndex().map((m) => ({
      url: url(`/irctc-train-food-menu/${m.slug}`),
    })),
  ];
}

/** Build the URL entries for one sitemap bucket. */
export async function buildSitemapBucket(
  id: SitemapBucket,
): Promise<MetadataRoute.Sitemap> {
  switch (id) {
    case "pages":
      return pagesBucket();
    case "trains":
      return trainsBucket();
    case "confirmed-tickets":
      return confirmedTicketsBucket();
    case "chart-times":
      return chartTimesBucket();
    case "food-menu":
      return foodMenuBucket();
    default:
      return [];
  }
}

// Performance Optimization: Fast regex check (!/[&<>"']/.test(s)) bypasses 5 sequential
// string replacement scans for clean sitemap URLs (~80% speedup during sitemap serialization).
function xmlEscape(s: string): string {
  if (!/[&<>"']/.test(s)) return s;
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Serialize sitemap entries to a <urlset> document. Matches the shape Next's
 * built-in metadata sitemap emits: xhtml:link alternates (when present) before
 * <lastmod>, and the xhtml namespace declared on the root element.
 */
export function serializeUrlset(entries: MetadataRoute.Sitemap): string {
  const hasAlternates = entries.some((e) => e.alternates?.languages);
  const openTag = hasAlternates
    ? '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
    : '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

  const body = entries
    .map((e) => {
      const parts: string[] = [`<loc>${xmlEscape(e.url)}</loc>`];
      const langs = e.alternates?.languages;
      if (langs) {
        for (const [hreflang, href] of Object.entries(langs)) {
          parts.push(
            `<xhtml:link rel="alternate" hreflang="${xmlEscape(hreflang)}" href="${xmlEscape(String(href))}" />`,
          );
        }
      }
      if (e.lastModified) {
        const iso =
          e.lastModified instanceof Date
            ? e.lastModified.toISOString()
            : new Date(e.lastModified).toISOString();
        parts.push(`<lastmod>${iso}</lastmod>`);
      }
      return `<url>${parts.join("")}</url>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>\n${openTag}${body}</urlset>\n`;
}
