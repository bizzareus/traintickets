import { getBlogPost, type BlogPostMeta } from "@/lib/blog";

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

/** Resolve featured guide metadata for homepage rendering (English source posts). */
export function listFeaturedGuides(
  slugs: readonly string[] = FEATURED_GUIDE_SLUGS,
): BlogPostMeta[] {
  const guides: BlogPostMeta[] = [];
  for (const slug of slugs) {
    const post = getBlogPost(slug, "en");
    if (!post) continue;
    guides.push({
      slug: post.slug,
      title: post.title,
      description: post.description,
      date: post.date,
      updated: post.updated,
      tags: post.tags,
      readingTimeMinutes: post.readingTimeMinutes,
      sources: post.sources,
    });
  }
  return guides;
}
