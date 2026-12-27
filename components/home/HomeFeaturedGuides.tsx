import Link from "next/link";
import type { FeaturedGuide } from "@/lib/adsense-featured-guides";
import { fillTemplate } from "@/lib/home/fill-template";
import type { HomeGuidesCopy } from "@/lib/home/home-landing-types";

/**
 * Content-first homepage section for AdSense readiness: substantial original
 * guides with titles, excerpts, and clear navigation into the blog.
 */
export function HomeFeaturedGuides({
  guides,
  copy,
  blogHref,
}: {
  guides: FeaturedGuide[];
  copy: HomeGuidesCopy;
  blogHref: string;
}) {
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
          {copy.heading}
        </h2>
        <p className="mt-2 max-w-2xl text-slate-600">{copy.subtitle}</p>

        <ol className="mt-8 space-y-6">
          {guides.map((guide) => (
            <li key={guide.slug}>
              <article>
                <h3 className="text-lg font-semibold text-slate-900">
                  <Link
                    href={guide.href}
                    className="hover:text-blue-600 hover:underline"
                  >
                    {guide.title}
                  </Link>
                </h3>
                {guide.description ? (
                  <p className="mt-2 text-slate-600">{guide.description}</p>
                ) : null}
                <p className="mt-2 text-sm text-slate-500">
                  {fillTemplate(copy.minRead, { n: guide.readingTimeMinutes })}
                  {guide.updated || guide.date
                    ? ` · ${fillTemplate(copy.updated, { date: guide.updated || guide.date })}`
                    : ""}
                  {" · "}
                  <Link
                    href={guide.href}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {copy.read}
                  </Link>
                </p>
              </article>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-sm text-slate-600">
          {copy.browse}{" "}
          <Link
            href={blogHref}
            className="font-medium text-blue-600 hover:underline"
          >
            {copy.blog}
          </Link>
          {copy.orLearn}{" "}
          <Link
            href="/about"
            className="font-medium text-blue-600 hover:underline"
          >
            {copy.about}
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
