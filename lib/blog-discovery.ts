import { getBlogPost, listBlogPosts } from "@/lib/blog";
import { listSorankArticles } from "@/lib/sorank";
import { getBaseUrl } from "@/lib/site-url";

export type PublicBlogEntry = {
  slug: string;
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  updatedAt: string;
  bodyText: string;
};

function toPlainText(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>~\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Markdown guides plus Sorank articles, newest publication first. */
export async function listPublicBlogEntries(): Promise<PublicBlogEntry[]> {
  const baseUrl = getBaseUrl();
  const markdown = listBlogPosts().map((post) => {
    const full = getBlogPost(post.slug);
    return {
      slug: post.slug,
      title: post.title,
      description: post.description,
      url: `${baseUrl}/blog/${post.slug}`,
      publishedAt: post.date,
      updatedAt: post.updated ?? post.date,
      bodyText: toPlainText(full?.content ?? post.description),
    };
  });
  const sorank = (await listSorankArticles()).map((article) => ({
    slug: article.slug,
    title: article.title,
    description: article.metaDescription,
    url: article.canonicalUrl,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    bodyText: toPlainText(article.contentHtml),
  }));

  return [...sorank, ...markdown].sort((a, b) =>
    a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0,
  );
}

export function formatLlmsGuideLinks(entries: PublicBlogEntry[]): string {
  if (entries.length === 0) return "- No published guides yet.";
  return entries
    .map(
      (entry) =>
        `- [${entry.title}](${entry.url}): ${entry.description || entry.title}`,
    )
    .join("\n");
}

export function formatLlmsGuideBodies(entries: PublicBlogEntry[]): string {
  if (entries.length === 0) return "No published guides yet.";
  return entries
    .map((entry) => {
      const updated =
        entry.updatedAt > entry.publishedAt
          ? `\nUpdated: ${entry.updatedAt}`
          : "";
      return `### [${entry.title}](${entry.url})
Published: ${entry.publishedAt}${updated}
${entry.description}

${entry.bodyText}`;
    })
    .join("\n\n");
}
