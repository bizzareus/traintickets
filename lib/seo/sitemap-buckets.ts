// Single source of truth for the sitemap-index buckets. Consumed by
// app/sitemap.ts (generateSitemaps → each child <urlset> at /sitemap/<id>.xml)
// and app/sitemap.xml/route.ts (the hand-built <sitemapindex> at /sitemap.xml).
//
// "pages"             — homepages, tool routes, glossary, train-route pages, blog
//                       (index + posts): every content/money page and every URL that
//                       carries hreflang alternates.
// "chart-times"       — every committed content/chart-times/*.json page.
// "food-menu"         — the /irctc-train-food-menu tree.
// "trains"            — top-500 /trains/[slug] timetable pages.
// "confirmed-tickets" — matching /train/confirmed_tickets/[slug] pages.
export const SITEMAP_BUCKETS = [
  "pages",
  "chart-times",
  "food-menu",
  "trains",
  "confirmed-tickets",
] as const;

export type SitemapBucket = (typeof SITEMAP_BUCKETS)[number];
