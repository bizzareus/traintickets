import Link from "next/link";
import { listBlogPosts, getLanguageName } from "@/lib/blog";
import { listSorankArticles } from "@/lib/sorank";
import { getBlogTranslation } from "@/lib/blog-translations";
import { BlogIndexLanguageSelector } from "@/components/blog/BlogIndexLanguageSelector";
import { chunkArray } from "@/lib/utils";

function formatYmd(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export async function BlogIndexContent({ lang = "en" }: { lang?: string }) {
  const posts = listBlogPosts(lang);
  const isFallback = lang !== "en" && posts.length === 0;
  const markdownPosts = isFallback ? listBlogPosts("en") : posts;
  const displayLang = isFallback ? "en" : lang;
  const sorankPosts =
    displayLang === "en"
      ? (await listSorankArticles()).map((article) => ({
          slug: article.slug,
          title: article.title,
          description: article.metaDescription,
          date: article.publishedAt.slice(0, 10),
          updated: article.updatedAt.slice(0, 10),
          tags: [] as string[],
          readingTimeMinutes: Math.max(
            1,
            Math.round(
              article.contentHtml
                .replace(/<[^>]+>/g, " ")
                .split(/\s+/)
                .filter(Boolean).length / 200,
            ),
          ),
          sources: [] as string[],
          publishedAt: article.publishedAt,
        }))
      : [];
  const displayPosts = [...sorankPosts, ...markdownPosts].sort((a, b) => {
    const dateA = "publishedAt" in a ? String(a.publishedAt) : a.date;
    const dateB = "publishedAt" in b ? String(b.publishedAt) : b.date;
    return dateB < dateA ? -1 : dateB > dateA ? 1 : 0;
  });

  return (
    <div>
      <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {getBlogTranslation("title", lang)}
          </h1>
          <p className="mt-2 max-w-2xl text-base text-slate-600">
            {getBlogTranslation("desc", lang)}
          </p>
        </div>
        <div className="shrink-0">
          <BlogIndexLanguageSelector currentLang={lang} />
        </div>
      </header>

      {lang !== "en" && !isFallback && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-sm text-blue-900">
          <span>
            {getBlogTranslation("showingTranslated", lang)}{" "}
            <strong>{getLanguageName(lang)}</strong>.
          </span>
          <Link
            href="/blog"
            className="shrink-0 font-semibold text-blue-700 hover:text-blue-800 hover:underline"
          >
            {getBlogTranslation("showAllEnglish", lang)}
          </Link>
        </div>
      )}

      {lang !== "en" && isFallback && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-amber-100 bg-amber-50/50 p-4 text-sm text-amber-900">
          <span>
            {getBlogTranslation("noTranslationsYet", lang)}{" "}
            <strong>{getLanguageName(lang)}</strong>
            {getBlogTranslation("noTranslationsYetSuffix", lang)}
          </span>
          <Link
            href="/blog"
            className="shrink-0 font-semibold text-amber-700 hover:text-amber-800 hover:underline"
          >
            {getBlogTranslation("clearFilter", lang)}
          </Link>
        </div>
      )}

      {displayPosts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          {getBlogTranslation("noPosts", lang)}
        </div>
      ) : (
        <div className="space-y-4">
          {chunkArray(displayPosts, 40).map((chunk, chunkIdx) => (
            <ol
              key={chunk[0]?.slug ?? chunkIdx}
              start={chunkIdx * 40 + 1}
              className="space-y-4"
              aria-label={
                chunkIdx === 0
                  ? "Blog posts"
                  : `Blog posts (page ${chunkIdx + 1})`
              }
            >
              {chunk.map((p) => {
                const href =
                  displayLang === "en"
                    ? `/blog/${p.slug}`
                    : `/blog/${displayLang}/${p.slug}`;
                return (
                  <li
                    key={p.slug}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          href={href}
                          className="text-lg font-bold text-slate-950 hover:underline"
                        >
                          {p.title}
                        </Link>
                        {p.description ? (
                          <p className="mt-1 text-sm text-slate-600">
                            {p.description}
                          </p>
                        ) : null}
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                          <span className="rounded-md bg-slate-100 px-2 py-1">
                            {formatYmd(p.date)}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-1">
                            {p.readingTimeMinutes}{" "}
                            {getBlogTranslation("minRead", lang)}
                          </span>
                          {p.tags.slice(0, 4).map((t) => (
                            <span
                              key={t}
                              className="rounded-md bg-blue-50 px-2 py-1 text-blue-800"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                      <Link
                        href={href}
                        className="inline-flex shrink-0 items-center justify-center rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-bold text-blue-600 hover:bg-blue-600 hover:text-white"
                      >
                        {getBlogTranslation("read", lang).replace(" →", "")}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          ))}
        </div>
      )}
    </div>
  );
}
