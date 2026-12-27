import { getBlogPost, type BlogPostMeta } from "@/lib/blog";
import { isLowQualityTranslation } from "@/lib/blog-quality";
import { isHomeLang } from "@/lib/home/home-langs";

export type FeaturedGuide = BlogPostMeta & { href: string };

function guideHref(slug: string, lang: string): string {
  return lang === "en" ? `/blog/${slug}` : `/blog/${lang}/${slug}`;
}

/**
 * Evergreen IRCTC/travel guides surfaced on the homepage so AdSense reviewers
 * and first-time visitors see substantial original content without clicking into
 * the blog index. Ordered for coverage across booking rules, waitlists, charts,
 * and refunds — not merely "latest posts."
 */
export const FEATURED_GUIDE_SLUGS = [
  "irctc-booking-timings-rules",
  "irctc-current-availability-explained",
  "rac-vs-wl-explained",
  "irctc-chart-preparation-guide",
  "gnwl-vs-rlwl-vs-pqwl-waitlist-confirmation-chances",
  "irctc-cancellation-refund-rules-tdr-guide",
  "how-to-check-vacant-berths-after-chart-preparation",
  "irctc-vikalp-scheme-explained",
] as const;

/**
 * Featured guide cards for the homepage. Uses the page language when a
 * translation exists and passes the quality gate; otherwise the English post.
 */
export function listFeaturedGuides(
  langOrSlugs: string | readonly string[] = "en",
  slugs: readonly string[] = FEATURED_GUIDE_SLUGS,
): FeaturedGuide[] {
  const lang = typeof langOrSlugs === "string" ? langOrSlugs : "en";
  const list = typeof langOrSlugs === "string" ? slugs : langOrSlugs;
  const locale = isHomeLang(lang) ? lang : "en";
  const guides: FeaturedGuide[] = [];
  for (const slug of list) {
    const localized =
      locale === "en" || isLowQualityTranslation(slug, locale)
        ? null
        : getBlogPost(slug, locale);
    const post = localized ?? getBlogPost(slug, "en");
    if (!post) continue;
    const hrefLang = localized ? locale : "en";
    guides.push({
      slug: post.slug,
      title: post.title,
      description: post.description,
      date: post.date,
      updated: post.updated,
      tags: post.tags,
      readingTimeMinutes: post.readingTimeMinutes,
      sources: post.sources,
      href: guideHref(post.slug, hrefLang),
    });
  }
  return guides;
}
