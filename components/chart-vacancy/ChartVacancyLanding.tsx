import { Suspense } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { SeatStatus } from "@/components/booking-v2/SeatStatus";
import type { ChartVacancyCopy } from "@/lib/chart-vacancy-copy";
import { buildLocalizedHreflang } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

const HREFLANG_LANGS = ["en", "hi"] as const;

export function chartVacancyLanguages() {
  const baseUrl = getBaseUrl();
  return buildLocalizedHreflang(HREFLANG_LANGS, (lang) =>
    lang === "hi" ? `${baseUrl}/hi/chart-vacancy` : `${baseUrl}/chart-vacancy`,
  );
}

export function ChartVacancyLanding({ copy }: { copy: ChartVacancyCopy }) {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}${copy.canonical}`;

  const webAppJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${canonicalUrl}#webapp`,
    name: copy.h1,
    url: canonicalUrl,
    inLanguage: copy.lang === "en" ? "en-IN" : `${copy.lang}-IN`,
    isPartOf: { "@id": `${baseUrl}/#website` },
    provider: { "@id": `${baseUrl}/#organization` },
    applicationCategory: "TravelApplication",
    operatingSystem: "All",
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    description: copy.description,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
      { "@type": "ListItem", position: 2, name: copy.h1, item: canonicalUrl },
    ],
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: copy.lang,
    mainEntity: copy.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };

  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-gray-900 antialiased">
      <Header />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-8 text-center">
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            {copy.h1}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">
            {copy.subtitle}
          </p>
        </header>

        <section aria-label="Chart Vacancy Finder">
          <Suspense fallback={null}>
            <SeatStatus />
          </Suspense>
        </section>

        <article className="prose prose-slate mx-auto mt-16 text-gray-600">
          {copy.sections.map((section) => (
            <div key={section.heading}>
              {section.level === "h2" ? (
                <h2>{section.heading}</h2>
              ) : (
                <h3>{section.heading}</h3>
              )}
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          ))}

          <h2>
            {copy.lang === "hi"
              ? "अक्सर पूछे जाने वाले सवाल"
              : "Frequently asked questions"}
          </h2>
          {copy.faqs.map((faq) => (
            <div key={faq.q}>
              <h3>{faq.q}</h3>
              <p>{faq.a}</p>
            </div>
          ))}

          <p>
            {copy.relatedLabel}:{" "}
            {copy.related.map((link, index) => (
              <span key={link.href}>
                {index > 0 ? " · " : null}
                <Link href={link.href}>{link.label}</Link>
              </span>
            ))}
          </p>
        </article>
      </div>
    </div>
  );
}
