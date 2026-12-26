import Link from "next/link";
import { formatSorankDate, type SorankArticle } from "@/lib/sorank";
import { prepareSorankArticleHtml } from "@/lib/blog-seo";
import { buildBreadcrumbJsonLd } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { AuthorBio } from "@/components/blog/AuthorBio";

export function SorankArticleView({ article }: { article: SorankArticle }) {
  const showUpdated = article.updatedAt > article.publishedAt;
  const baseUrl = getBaseUrl();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Guides", item: `${baseUrl}/blog` },
    { name: article.h1 || article.title, item: article.canonicalUrl },
  ]);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {article.lastOperationId ? (
        <meta name="sorank-operation-id" content={article.lastOperationId} />
      ) : null}
      <nav
        className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-500 sm:text-sm"
        aria-label="Breadcrumb"
      >
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/blog" className="hover:text-blue-600 hover:underline">
          Guides
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-slate-700">{article.h1}</span>
      </nav>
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
          width={1536}
          height={864}
          decoding="async"
          fetchPriority="high"
          className="mb-8 h-auto w-full rounded-xl object-cover"
        />
      ) : null}
      <div
        className="prose prose-slate max-w-none prose-headings:scroll-mt-24 prose-img:rounded-lg"
        dangerouslySetInnerHTML={{
          __html: prepareSorankArticleHtml(article.contentHtml),
        }}
      />
      <AuthorBio />
    </article>
  );
}
