import type { Metadata } from "next";
import Link from "next/link";
import { listPopularChartTimes } from "@/lib/chartTimes";
import { CHART_TIMES_FAMILIES } from "@/lib/chartTimesFamilies";
import { TRAIN_FAMILY_HUBS } from "@/lib/seo/train-family-hubs";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import ChartTimesFinder from "./ChartTimesFinder";

export const dynamicParams = true;
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "IRCTC Train Chart Preparation Times by Station",
  description:
    "Check station-by-station 1st and 2nd IRCTC reservation chart preparation times for Indian Railways trains, including Rajdhani, Shatabdi, and Vande Bharat.",
  canonical: "/chart-times",
  keywords: [
    "chart preparation time",
    "irctc chart preparation time",
    "train chart preparation time",
    "rajdhani express chart preparation time",
    "reservation chart time",
  ],
});

export default function ChartTimesIndexPage() {
  const trains = listPopularChartTimes();

  const siteUrl = getBaseUrl();
  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Indian Railways reservation chart preparation times",
    description:
      "Station-by-station first and second reservation chart preparation times for Indian Railways trains, compiled from LastBerth chart-time pages.",
    url: `${siteUrl}/chart-times`,
    creator: {
      "@id": `${siteUrl}/#organization`,
      "@type": "Organization",
      name: "LastBerth",
      url: siteUrl,
    },
    license: `${siteUrl}/terms`,
    isAccessibleForFree: true,
  };
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${siteUrl}/chart-times#webpage`,
    name: "IRCTC Chart Vacancy & Train Chart Preparation Times",
    description:
      "Browse station-by-station reservation chart preparation times for Indian Railways trains. Check 1st and 2nd chart preparation timing to spot vacant berths.",
    url: `${siteUrl}/chart-times`,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${siteUrl}/#website` },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        {
          "@type": "ListItem",
          position: 2,
          name: "Chart Times",
          item: `${siteUrl}/chart-times`,
        },
      ],
    },
  };

  return (
    <div className="mx-auto w-full max-w-3xl lg:max-w-4xl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetJsonLd) }}
      />
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          IRCTC Chart Vacancy &amp; Train Chart Preparation Times
        </h1>
        <p className="mt-2 text-slate-600">
          Browse station-by-station reservation chart preparation times for
          Indian Railways trains — when each chart is prepared, so you can check
          chart vacancy and vacant berths. Looking for live vacant berths? See{" "}
          <Link href="/chart-vacancy" className="text-blue-600 hover:underline">
            IRCTC chart vacancy
          </Link>
          .
        </p>
      </header>

      <div className="mb-8">
        <ChartTimesFinder
          initialPopularTrains={trains.map((t) => ({
            trainNumber: t.trainNumber,
            trainName: t.trainName || t.trainNumber,
          }))}
        />
      </div>

      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">
          Chart preparation time by train family
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {CHART_TIMES_FAMILIES.map((family) => (
            <li key={family.slug}>
              <Link
                href={`/chart-times/${family.slug}`}
                className="block rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-blue-200 hover:bg-blue-50/40"
              >
                <span className="font-medium text-slate-900">
                  {family.title}
                </span>
                <span className="mt-1 block text-sm text-slate-500">
                  All {family.shortName} trains · 1st &amp; 2nd chart timings
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {trains.length > 0 && (
        <h2 className="mb-3 text-lg font-semibold text-slate-900">
          Popular trains
        </h2>
      )}

      {trains.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
          {trains.map((t) => (
            <li key={t.slug}>
              <Link
                href={`/chart-times/${t.slug}`}
                className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
              >
                <span>
                  <span className="font-medium text-slate-900">
                    {t.trainName || t.trainNumber}
                  </span>
                  <span className="ml-2 text-sm text-slate-500">
                    ({t.trainNumber})
                  </span>
                  {t.originStation && t.destinationStation && (
                    <span className="block text-sm text-slate-500">
                      {t.originStation} → {t.destinationStation}
                    </span>
                  )}
                </span>
                <span className="text-blue-700">→</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-slate-600 shadow-sm">
          Chart-time pages are generated on demand. Open{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">
            /chart-times/&lt;train-number&gt;-&lt;train-name&gt;-chart-times
          </code>{" "}
          to generate one.
        </p>
      )}

      <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          When Does IRCTC Prepare Train Reservation Charts?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Indian Railways finalizes the <strong>first reservation chart</strong>{" "}
          approximately 8 hours before a train&apos;s scheduled departure from
          its originating or remote charting station. For trains departing
          before 14:00 (2:00 PM), the first chart is usually prepared the
          previous evening at 21:00 IST.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          A <strong>second reservation chart</strong> is generated 30 to 60
          minutes before departure to finalize last-minute cancellations and
          allocate Current Availability (<code>CURR_AVBL</code>) berths. Check
          individual train schedules above or view live{" "}
          <Link href="/chart-vacancy" className="text-blue-600 hover:underline">
            post-chart vacant berths
          </Link>{" "}
          and{" "}
          <Link href="/pnr-status" className="text-blue-600 hover:underline">
            live PNR status
          </Link>
          .
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Cite this public chart-time collection as LastBerth, Indian Railways
          reservation chart preparation times, {siteUrl}/chart-times. Related
          lists:{" "}
          {TRAIN_FAMILY_HUBS.map((hub, index) => (
            <span key={hub.slug}>
              {index > 0 ? ", " : null}
              <Link
                href={`/trains/${hub.slug}`}
                className="text-blue-600 hover:underline"
              >
                {hub.name}
              </Link>
            </span>
          ))}
          , and{" "}
          <Link href="/routes" className="text-blue-600 hover:underline">
            city to city routes
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
