import Link from "next/link";
import { FaqSection } from "@/components/seo/FaqSection";
import type {
  ChartTimesFamilyConfig,
  ChartTimesFamilyRow,
} from "@/lib/chartTimesFamilies";
import { buildBreadcrumbJsonLd, buildFaqPageJsonLd } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { chunkArray } from "@/lib/utils";

export function ChartTimesFamilyHub({
  family,
  rows,
}: {
  family: ChartTimesFamilyConfig;
  rows: ChartTimesFamilyRow[];
}) {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/chart-times/${family.slug}`;
  const withTimes = rows.filter((r) => r.originChartOne).length;

  const faqs = [
    {
      question: `When is ${family.name} chart preparation time?`,
      answer: family.howChartingWorks,
    },
    {
      question: `How do I check chart preparation time for a specific ${family.shortName} train?`,
      answer: `Open the train from the table below (or search by train number on Chart Times). Each page lists 1st and 2nd IRCTC reservation chart preparation times for every station on that ${family.shortName} route.`,
    },
    {
      question: `What happens after the ${family.shortName} first chart is prepared?`,
      answer: `Waitlisted e-tickets that do not confirm are auto-cancelled with a refund. Unallocated berths open as Current Availability (CURR_AVBL) at a 10% base-fare discount until the second chart closes. Track live vacancies on Chart Vacancy after the first chart drops.`,
    },
  ];

  const webPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": canonicalUrl,
    name: family.title,
    description: family.description,
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    keywords: family.keywords.join(", "),
  };

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${canonicalUrl}#trains`,
    name: `${family.name} chart preparation times`,
    numberOfItems: rows.length,
    itemListElement: rows.map((row, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: `${row.train.trainName} (${row.train.trainNumber}) chart preparation time`,
      url: `${baseUrl}${row.train.chartTimesUrl}`,
      description: row.originChartOne
        ? `Origin 1st chart around ${row.originChartOne} at ${row.originStationName}${
            row.originChartTwo ? `; 2nd chart around ${row.originChartTwo}` : ""
          }.`
        : `Station-by-station IRCTC chart preparation times for ${row.train.trainName} (${row.train.trainNumber}).`,
    })),
  };

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Chart Times", item: `${baseUrl}/chart-times` },
    { name: family.name, item: canonicalUrl },
  ]);

  const faqJsonLd = buildFaqPageJsonLd(faqs);

  return (
    <div className="mx-auto w-full max-w-3xl lg:max-w-4xl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-blue-700">
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link href="/chart-times" className="hover:text-blue-700">
          Chart Times
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{family.name}</span>
      </nav>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          {family.title}
        </h1>
        <p className="mt-2 text-slate-600">{family.intro}</p>
        <p className="mt-3 text-sm text-slate-500">
          {rows.length} {family.shortName} trains listed
          {withTimes > 0
            ? ` · origin chart time published for ${withTimes}`
            : ""}
          . Looking for vacant berths after charting? See{" "}
          <Link href="/chart-vacancy" className="text-blue-600 hover:underline">
            Chart Vacancy
          </Link>
          .
        </p>
      </header>

      {family.id !== "rajdhani-express" ? (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 text-sm leading-relaxed text-slate-700 shadow-sm">
          <h2 className="mb-2 text-base font-semibold text-slate-900">
            How {family.name} chart preparation works
          </h2>
          <p>{family.howChartingWorks}</p>
        </section>
      ) : null}

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-slate-900">
          All {family.name} trains — origin chart preparation time
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Train</th>
                <th className="px-4 py-3 font-semibold">Route</th>
                <th className="px-4 py-3 font-semibold">1st chart</th>
                <th className="px-4 py-3 font-semibold">2nd chart</th>
              </tr>
            </thead>
            {chunkArray(rows, 30).map((chunk, chunkIdx) => (
              <tbody
                key={chunk[0]?.train.trainNumber ?? chunkIdx}
                className="divide-y divide-slate-100 border-t border-slate-100 first:border-t-0"
              >
                {chunk.map((row) => (
                  <tr
                    key={row.train.trainNumber}
                    className="hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={row.train.chartTimesUrl}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        {row.train.trainNumber} {row.train.trainName}
                      </Link>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Chart preparation time →
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.train.originStation.name} →{" "}
                      {row.train.destinationStation.name}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {row.originChartOne ?? "See train page"}
                      {row.originChartOne ? (
                        <span className="mt-0.5 block text-xs font-normal text-slate-500">
                          at {row.originStationName}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.originChartTwo ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <FaqSection
        title={`Frequently Asked Questions — ${family.name} Chart Preparation Time`}
        faqs={faqs}
      />

      <p className="mt-6 text-sm text-slate-500">
        Browse every Indian Railways train on{" "}
        <Link
          href="/chart-times"
          className="font-medium text-blue-700 hover:underline"
        >
          Chart Times
        </Link>
        , or see the full{" "}
        <Link
          href={`/trains/${family.catalogType}`}
          className="font-medium text-blue-700 hover:underline"
        >
          {family.name} trains list
        </Link>
        .
      </p>
    </div>
  );
}
