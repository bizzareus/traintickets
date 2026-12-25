import { formatSorankDate, type SorankArticle } from "@/lib/sorank";
import { prepareBlogMarkdown } from "@/lib/blog-seo";

export function SorankArticleView({ article }: { article: SorankArticle }) {
  const showUpdated = article.updatedAt > article.publishedAt;
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      {article.lastOperationId ? (
        <meta name="sorank-operation-id" content={article.lastOperationId} />
      ) : null}
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
          {article.h1}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <span>
            Published on{" "}
            <time dateTime={article.publishedAt}>
              {formatSorankDate(article.publishedAt, article.language)}
            </time>
          </span>
          {showUpdated ? (
            <span>
              Updated on{" "}
              <time dateTime={article.updatedAt}>
                {formatSorankDate(article.updatedAt, article.language)}
              </time>
            </span>
          ) : null}
        </div>
      </header>
      {article.featuredImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={article.featuredImageUrl}
          alt={article.featuredImageAlt || article.title}
          className="mb-8 h-auto w-full rounded-xl object-cover"
        />
      ) : null}
      <div
        className="prose prose-slate max-w-none prose-headings:scroll-mt-24 prose-img:rounded-lg"
        dangerouslySetInnerHTML={{
          __html: prepareBlogMarkdown(article.contentHtml),
        }}
      />
    </article>
  );
}
