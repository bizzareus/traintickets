import Link from "next/link";
import type { BlogPostMeta } from "@/lib/blog";

/**
 * Content-first homepage section for AdSense readiness: substantial original
 * guides with titles, excerpts, and clear navigation into the blog.
 */
export function HomeFeaturedGuides({ guides }: { guides: BlogPostMeta[] }) {
  if (guides.length === 0) return null;

  return (
    <section
      aria-labelledby="featured-guides-heading"
      className="mx-auto max-w-3xl px-4 pb-12 sm:px-6 lg:max-w-4xl"
    >
      <div className="border-t border-slate-200 pt-10">
        <h2
          id="featured-guides-heading"
          className="text-2xl font-bold tracking-tight text-slate-900"
        >
          Train travel guides &amp; IRCTC booking help
        </h2>
        <p className="mt-2 max-w-2xl text-slate-600">
          Practical, original guides written for Indian Railways passengers —
          booking windows, waitlist types, chart preparation, refunds, and how
          to find a confirmed seat when the direct ticket is waitlisted.
        </p>

        <ol className="mt-8 space-y-6">
          {guides.map((guide) => (
            <li key={guide.slug}>
              <article>
                <h3 className="text-lg font-semibold text-slate-900">
                  <Link
                    href={`/blog/${guide.slug}`}
                    className="hover:text-blue-600 hover:underline"
                  >
                    {guide.title}
                  </Link>
                </h3>
                {guide.description ? (
                  <p className="mt-2 text-slate-600">{guide.description}</p>
                ) : null}
                <p className="mt-2 text-sm text-slate-500">
                  {guide.readingTimeMinutes} min read
                  {guide.updated || guide.date
                    ? ` · Updated ${guide.updated || guide.date}`
                    : ""}
                  {" · "}
                  <Link
                    href={`/blog/${guide.slug}`}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    Read guide
                  </Link>
                </p>
              </article>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-sm text-slate-600">
          Browse every guide on the{" "}
          <Link
            href="/blog"
            className="font-medium text-blue-600 hover:underline"
          >
            LastBerth blog
          </Link>
          , or learn more{" "}
          <Link
            href="/about"
            className="font-medium text-blue-600 hover:underline"
          >
            about our editorial approach
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
