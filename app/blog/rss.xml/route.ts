import { listPublicBlogEntries } from "@/lib/blog-discovery";
import { getBaseUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";
const baseUrl = getBaseUrl();

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rssDate(value: string): string {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? new Date().toUTCString()
    : date.toUTCString();
}

export async function GET() {
  const posts = await listPublicBlogEntries();
  const updated = posts[0]?.updatedAt ?? new Date().toISOString();

  const items = posts
    .map(
      (p) => `
<item>
  <title>${escapeXml(p.title)}</title>
  <link>${escapeXml(p.url)}</link>
  <guid>${escapeXml(p.url)}</guid>
  <pubDate>${escapeXml(rssDate(p.publishedAt))}</pubDate>
  <description>${escapeXml(p.description || "")}</description>
</item>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>${escapeXml("LastBerth Blog")}</title>
    <link>${escapeXml(`${baseUrl}/blog`)}</link>
    <description>${escapeXml(
      "Practical guides for finding confirmed train tickets, understanding charting, and booking smarter journeys.",
    )}</description>
    <language>en-IN</language>
    <lastBuildDate>${escapeXml(rssDate(updated))}</lastBuildDate>
    ${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}
