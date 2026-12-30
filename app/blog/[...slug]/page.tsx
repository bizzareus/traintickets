import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  FAQ_HEADING_PATTERN,
  countMarkdownWords,
  getBlogPost,
  listBlogPostSlugs,
  listBlogPosts,
  parseFaqFromMarkdown,
  getLanguageName,
  getAvailableTranslations,
} from "@/lib/blog";
import {
  isLowQualityTranslation,
  indexableTranslations,
} from "@/lib/blog-quality";
import { getBlogTranslation } from "@/lib/blog-translations";
import { autoLinkGlossaryTerms } from "@/lib/seo/auto-linker";
import { autoLinkRoutes } from "@/lib/seo/route-linker";
import { detectRouteContext } from "@/lib/seo/route-detector";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildLocalizedHreflang,
  buildOpenGraph,
  buildTwitterCard,
  DEFAULT_GOOGLEBOT_ROBOTS,
  DEFAULT_OG_IMAGE,
  DEFAULT_TWITTER_IMAGE,
  getOgLocale,
  truncateMetaDescription,
  truncateTitle,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { BlogSearchCta } from "@/components/blog/BlogSearchCta";
import { BlogStickyMobileCta } from "@/components/blog/BlogStickyMobileCta";
import { LanguagePromptSheet } from "@/components/blog/LanguagePromptSheet";
import { BlogLanguageSelector } from "@/components/blog/BlogLanguageSelector";
import { AuthorBio } from "@/components/blog/AuthorBio";
import { OfficialSources } from "@/components/blog/OfficialSources";
import { BlogIndexContent } from "@/components/blog/BlogIndexContent";
import { SorankArticleView } from "@/components/blog/SorankArticleView";
import { getSorankArticle } from "@/lib/sorank";

export const dynamicParams = true;
export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  const params: { slug: string[] }[] = [];

  // English posts: /blog/my-post
  for (const slug of listBlogPostSlugs("en")) {
    params.push({ slug: [slug] });
  }

  // Regional posts: /blog/hi/my-post
  const langs = ["mr", "hi", "bn", "ta", "te", "ml"];
  for (const lang of langs) {
    for (const slug of listBlogPostSlugs(lang)) {
      params.push({ slug: [lang, slug] });
    }
  }

  // Regional index pages: /blog/hi
  for (const lang of langs) {
    params.push({ slug: [lang] });
  }

  return params;
}

type BlogPostPageProps = {
  params: Promise<{ slug: string[] }>;
};

function regionalBlogDescription(langName: string): string {
  return `Read ${langName} guides on finding confirmed IRCTC train tickets, Tatkal booking windows, PNR status tracking, and reservation chart preparation from LastBerth.`;
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug: slugArray } = await params;

  // Case 1: Regional index page, e.g. /blog/hi
  if (
    slugArray.length === 1 &&
    ["mr", "hi", "bn", "ta", "te", "ml"].includes(slugArray[0])
  ) {
    const lang = slugArray[0];
    const canonicalUrl = `/blog/${lang}`;
    const allLangs = ["en", "mr", "hi", "bn", "ta", "te", "ml"];
    const languages = buildLocalizedHreflang(allLangs, (l) =>
      l === "en" ? "/blog" : `/blog/${l}`,
    );

    const langName = getLanguageName(lang);
    const title = `Train Travel Guides & IRCTC Tips (${langName})`;
    const description = truncateMetaDescription(
      regionalBlogDescription(langName),
    );

    return {
      title,
      description,
      alternates: {
        canonical: canonicalUrl,
        languages,
      },
      openGraph: buildOpenGraph({
        title: `${title} | LastBerth`,
        description,
        url: canonicalUrl,
        lang,
      }),
      twitter: buildTwitterCard({
        title: `${title} | LastBerth`,
        description,
      }),
    };
  }

  // Case 2: Blog post page
  let lang = "en";
  let slug = slugArray[0];
  if (slugArray.length === 2) {
    lang = slugArray[0];
    slug = slugArray[1];
  } else if (slugArray.length > 2) {
    return {};
  }

  const post = getBlogPost(slug, lang);
  if (!post) {
    if (lang === "en" && slugArray.length === 1) {
      const sorank = await getSorankArticle(slug);
      if (sorank) {
        const canonical = `/blog/${sorank.slug}`;
        const pageTitle =
          sorank.title.length <= 60
            ? sorank.title
            : truncateTitle(sorank.title, 60);
        const pageDescription = truncateMetaDescription(sorank.metaDescription);
        const ogImage = sorank.featuredImageUrl
          ? [
              {
                url: sorank.featuredImageUrl,
                alt: sorank.featuredImageAlt || sorank.title,
              },
            ]
          : [{ ...DEFAULT_OG_IMAGE }];
        return {
          title: { absolute: pageTitle },
          description: pageDescription,
          alternates: { canonical },
          openGraph: {
            title: pageTitle,
            description: pageDescription,
            url: canonical,
            siteName: "LastBerth",
            locale: getOgLocale(sorank.language),
            type: "article",
            images: ogImage,
            publishedTime: sorank.publishedAt,
            modifiedTime: sorank.updatedAt,
          },
          twitter: {
            card: "summary_large_image",
            title: pageTitle,
            description: pageDescription,
            images: [sorank.featuredImageUrl || DEFAULT_TWITTER_IMAGE],
          },
          robots: {
            index: true,
            follow: true,
            googleBot: DEFAULT_GOOGLEBOT_ROBOTS,
          },
        };
      }
    }
    return {};
  }

  const canonicalUrl =
    lang === "en" ? `/blog/${post.slug}` : `/blog/${lang}/${post.slug}`;
  // Only advertise indexable languages as hreflang alternates — a broken
  // machine translation is neither listed nor pointed at as an alternate.
  const availableLangs = indexableTranslations(post.slug);
  const languages = buildLocalizedHreflang(availableLangs, (l) =>
    l === "en" ? `/blog/${post.slug}` : `/blog/${l}/${post.slug}`,
  );

  // A low-quality translation gets noindex (follow kept, so link equity still
  // flows). Google was already declining to index these; this makes it explicit
  // and stops them diluting crawl/index budget.
  const lowQuality = isLowQualityTranslation(slug, lang);
  const description = post.description
    ? truncateMetaDescription(post.description)
    : undefined;
  const truncatedTitle = truncateTitle(post.title, 60);
  const resolvedTitle =
    post.title.length <= 48
      ? post.title
      : {
          absolute:
            truncatedTitle.length >= 45
              ? truncatedTitle
              : post.title.slice(0, 60).trimEnd(),
        };
  const socialTitle =
    post.title.length <= 48
      ? `${post.title} | LastBerth`
      : truncateTitle(post.title, 60);

  return {
    title: resolvedTitle,
    description,
    ...(lowQuality ? { robots: { index: false, follow: true } } : {}),
    alternates: {
      canonical: canonicalUrl,
      languages,
    },
    openGraph: buildOpenGraph({
      title: socialTitle,
      description: description ?? socialTitle,
      url: canonicalUrl,
      type: "article",
      lang,
      publishedTime: post.date,
      modifiedTime: post.updated ?? post.date,
    }),
    twitter: buildTwitterCard({
      title: socialTitle,
      description: description ?? socialTitle,
    }),
  };
}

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

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug: slugArray } = await params;

  // Case 1: Regional index page, e.g. /blog/hi
  if (
    slugArray.length === 1 &&
    ["mr", "hi", "bn", "ta", "te", "ml"].includes(slugArray[0])
  ) {
    const lang = slugArray[0];
    const baseUrl = getBaseUrl();
    const langName = getLanguageName(lang);
    const canonicalUrl = `${baseUrl}/blog/${lang}`;
    const blogIndexJsonLd = {
      "@context": "https://schema.org",
      "@type": "Blog",
      "@id": `${canonicalUrl}#blog`,
      name: `LastBerth Train Travel & Ticket Booking Guides (${langName})`,
      description: regionalBlogDescription(langName),
      url: canonicalUrl,
      inLanguage: `${lang}-IN`,
      publisher: { "@id": `${baseUrl}/#organization` },
      breadcrumb: buildBreadcrumbJsonLd([
        { name: "Home", item: `${baseUrl}/` },
        { name: "Blog", item: `${baseUrl}/blog` },
        { name: langName, item: canonicalUrl },
      ]),
    };
    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(blogIndexJsonLd) }}
        />
        <BlogIndexContent lang={lang} />
      </>
    );
  }

  // Case 2: Blog post page
  let lang = "en";
  let slug = slugArray[0];
  if (slugArray.length === 2) {
    lang = slugArray[0];
    slug = slugArray[1];
  } else if (slugArray.length > 2) {
    notFound();
  }

  const post = getBlogPost(slug, lang);
  if (!post) {
    if (lang === "en" && slugArray.length === 1) {
      const sorank = await getSorankArticle(slug);
      if (sorank) {
        // Canonical and JSON-LD are already emitted in <head> via generateMetadata and RootLayout.
        return <SorankArticleView article={sorank} />;
      }
    }
    notFound();
  }

  const baseUrl = getBaseUrl();

  const canonicalUrl =
    lang === "en"
      ? `${baseUrl}/blog/${post.slug}`
      : `${baseUrl}/blog/${lang}/${post.slug}`;

  const wordCount = countMarkdownWords(post.content);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    wordCount,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
    isPartOf: {
      "@id": `${baseUrl}${lang === "en" ? "/blog" : `/blog/${lang}`}#blog`,
    },
    author: {
      "@type": "Person",
      "@id": `${baseUrl}/#person-kartik-arora`,
      name: "Kartik Arora",
      url: `${baseUrl}/about`,
      jobTitle: "Railway Travel Expert",
      sameAs: ["https://linkedin.com/in/kartikarora"],
    },
    publisher: {
      "@id": `${baseUrl}/#organization`,
      "@type": "Organization",
      name: "LastBerth",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/apple-icon`,
        width: 180,
        height: 180,
      },
    },
    ...(post.tags.length > 0 ? { keywords: post.tags.join(", ") } : {}),
    inLanguage: lang === "en" ? "en-IN" : `${lang}-IN`,
    image: [`${baseUrl}/opengraph-image`],
  };

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Blog", item: `${baseUrl}/blog` },
    ...(lang !== "en"
      ? [{ name: getLanguageName(lang), item: `${baseUrl}/blog/${lang}` }]
      : []),
    { name: post.title, item: canonicalUrl },
  ]);

  const faqEntries = parseFaqFromMarkdown(post.content);
  const faqJsonLd =
    faqEntries.length > 0 ? buildFaqPageJsonLd(faqEntries) : null;

  const allPosts = listBlogPosts(lang);

  const otherPosts = allPosts.filter((p) => p.slug !== post.slug);
  // Performance Optimization: Use a Set for post.tags to replace O(N*M) includes array scans
  // and intermediate array allocations with O(1) Set lookups (~2.5x speedup for related posts calculation).
  const postTagSet = new Set(post.tags);
  const relatedPosts = otherPosts
    .map((p) => {
      let sharedTags = 0;
      for (const tag of p.tags) {
        if (postTagSet.has(tag)) sharedTags++;
      }
      return { post: p, sharedTags };
    })
    .sort((a, b) => {
      if (b.sharedTags !== a.sharedTags) {
        return b.sharedTags - a.sharedTags;
      }
      // Performance Optimization: Direct string comparison operator (< / >) is ~2x-5x faster than localeCompare in V8 for ISO dates
      return b.post.date < a.post.date ? -1 : b.post.date > a.post.date ? 1 : 0;
    })
    .slice(0, 3)
    .map((x) => x.post);

  const availableLangs = getAvailableTranslations(post.slug);

  const routeContext = detectRouteContext(post.slug, post.title, post.tags);
  const linkedMarkdown = autoLinkRoutes(autoLinkGlossaryTerms(post.content));

  // Split markdown around FAQ to insert a high-converting mid-article CTA
  const faqRegex = new RegExp(
    `^##\\s+.*(?:${FAQ_HEADING_PATTERN.source})`,
    "im",
  );
  const faqMatch = linkedMarkdown.match(faqRegex);
  const midIndex = faqMatch ? faqMatch.index : -1;

  const prosePart1 =
    midIndex !== -1 ? linkedMarkdown.slice(0, midIndex) : linkedMarkdown;
  const prosePart2 = midIndex !== -1 ? linkedMarkdown.slice(midIndex) : "";

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
          {post.title}
        </h1>
        {post.description ? (
          <p className="mt-3 text-base text-slate-600">{post.description}</p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
          <time
            dateTime={post.date}
            className="rounded-md bg-slate-100 px-2 py-1"
          >
            {formatYmd(post.date)}
          </time>
          {post.updated ? (
            <span className="rounded-md bg-slate-100 px-2 py-1">
              {getBlogTranslation("updated", lang)}{" "}
              <time dateTime={post.updated}>{formatYmd(post.updated)}</time>
            </span>
          ) : null}
          <span className="rounded-md bg-slate-100 px-2 py-1">
            {post.readingTimeMinutes} {getBlogTranslation("minRead", lang)}
          </span>
          {post.tags.slice(0, 6).map((t) => (
            <span
              key={t}
              className="rounded-md bg-blue-50 px-2 py-1 text-blue-800"
            >
              {t}
            </span>
          ))}
        </div>
        {availableLangs.length > 1 && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <BlogLanguageSelector
              availableLangs={availableLangs}
              currentLang={lang}
              currentSlug={post.slug}
            />
          </div>
        )}
      </header>

      <div className="prose prose-slate max-w-none prose-headings:scroll-mt-24">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{prosePart1}</ReactMarkdown>
      </div>

      {/* Mid-Article Conversion CTA */}
      <BlogSearchCta
        slug={post.slug}
        lang={lang}
        context={routeContext}
        variant="mid"
      />

      {prosePart2 ? (
        <div className="prose prose-slate max-w-none prose-headings:scroll-mt-24">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {prosePart2}
          </ReactMarkdown>
        </div>
      ) : null}

      {/* Bottom Conversion CTA */}
      <BlogSearchCta
        slug={post.slug}
        lang={lang}
        context={routeContext}
        variant="bottom"
      />

      <OfficialSources sources={post.sources} />
      <AuthorBio />

      {relatedPosts.length > 0 ? (
        <div className="mt-12 border-t border-slate-100 pt-8">
          <h2 className="mb-6 text-xl font-bold text-slate-900">
            {getBlogTranslation("recommended", lang)}
          </h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {relatedPosts.map((p) => (
              <Link
                key={p.slug}
                href={
                  lang === "en" ? `/blog/${p.slug}` : `/blog/${lang}/${p.slug}`
                }
                className="hover:shadow-xs group flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition-all duration-200 hover:bg-slate-50"
              >
                <div>
                  <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 transition-colors group-hover:text-blue-600">
                    {p.title}
                  </h3>
                  {p.description ? (
                    <p className="mt-2 line-clamp-3 text-xs text-slate-500">
                      {p.description}
                    </p>
                  ) : null}
                </div>
                <div className="mt-4 flex items-center justify-between text-[10px] font-semibold text-slate-600">
                  <time dateTime={p.date}>{formatYmd(p.date)}</time>
                  <span className="font-bold text-blue-600 group-hover:underline">
                    {getBlogTranslation("read", lang)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}

      <LanguagePromptSheet
        currentSlug={post.slug}
        currentLang={lang}
        availableLangs={availableLangs}
      />

      <BlogStickyMobileCta slug={post.slug} context={routeContext} />
    </article>
  );
}
