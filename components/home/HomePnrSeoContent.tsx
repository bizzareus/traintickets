import Link from "next/link";
import type { HomePnrSeoCopy } from "@/lib/home/home-landing-types";
import type { HomeStrings } from "@/lib/home/home-langs";

/**
 * SEO content and FAQs displayed under the homepage search when the "Search PNR"
 * tab is active. Explains PNR waitlist confirmation, intermediate quota scanning,
 * and chart preparation timing with FAQPage JSON-LD schema.
 */
export function HomePnrSeoContent({
  copy,
  seo,
}: {
  copy: HomePnrSeoCopy;
  seo: HomeStrings["seo"];
}) {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: copy.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6 lg:max-w-4xl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="mt-4 border-t border-slate-200 pt-10">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          {copy.heading}
        </h2>
        <p className="mt-2 max-w-2xl text-slate-600">{copy.subtitle}</p>

        <div className="mt-8 space-y-8">
          {copy.faqs.map((f) => (
            <article key={f.q}>
              <h3 className="text-lg font-semibold text-slate-900">{f.q}</h3>
              <p className="mt-2 text-slate-600">{f.a}</p>
            </article>
          ))}
        </div>

        <p className="mt-8 text-sm text-slate-600">
          {copy.seeAlso}{" "}
          <Link href="/chart-times" className="text-blue-600 hover:underline">
            {seo.linkChartTimes}
          </Link>
          {", "}
          <Link
            href={seo.chartVacancyHref ?? "/chart-vacancy"}
            className="text-blue-600 hover:underline"
          >
            {seo.linkChartVacancy}
          </Link>
          {", "}
          <Link href="/glossary" className="text-blue-600 hover:underline">
            {seo.linkGlossary}
          </Link>
          {", "}
          <Link href="/pnr-status" className="text-blue-600 hover:underline">
            {seo.linkPnr}
          </Link>
          {"."}
        </p>
      </div>
    </section>
  );
}
