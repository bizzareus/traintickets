import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { FaqSection } from "@/components/seo/FaqSection";
import {
  getChartTimesPageData,
  listChartTimesSlugs,
  parseTrainNumberFromSlug,
} from "@/lib/chartTimes";
import {
  getChartTimesFamilyForTrain,
  listRelatedChartTimesTrains,
} from "@/lib/chartTimesFamilies";
import { formatClock12h } from "@/lib/chartTimeDisplay";
import { formatJourneyDateUtcLabel } from "@/lib/stationChartMetaSummary";
import { buildPageMetadata, composeMetaDescription } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { buildTrainSlug } from "@/lib/trainSlug";
import ChartTimesTable from "./ChartTimesTable";
import ChartTimeAlertCTA from "./ChartTimeAlertCTA";
import { ChartTimesFlightOffer } from "./ChartTimesFlightOffer";
import FindTicketsBar from "./FindTicketsBar";

function normalizeJourneyDate(
  raw: string | string[] | undefined,
): string | null {
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 10);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** Tomorrow in IST (YYYY-MM-DD), matching the chart-times ticket CTA. */
function tomorrowIstYmd(): string {
  const istNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  );
  istNow.setDate(istNow.getDate() + 1);
  const y = istNow.getFullYear();
  const m = String(istNow.getMonth() + 1).padStart(2, "0");
  const d = String(istNow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  return listChartTimesSlugs().map((slug) => ({ slug }));
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const trainNumber = parseTrainNumberFromSlug(slug);
  const data = trainNumber ? await getChartTimesPageData(trainNumber) : null;

  if (!data) {
    return buildPageMetadata({
      title: "IRCTC Vacancy Chart Preparation Times",
      description:
        "Station-by-station IRCTC reservation chart preparation times for Indian Railways trains. Check 1st and 2nd chart timings and vacant berths.",
      canonical: `/chart-times/${slug}`,
      robots: { index: false, follow: false },
    });
  }

  const originWithChart = data.stations.find((s) => s.chartTimeLocal);
  const originTime = originWithChart?.chartTimeLocal
    ? formatClock12h(originWithChart.chartTimeLocal)
    : null;
  const rawDescription = originTime
    ? `${data.trainNumber} chart preparation time: 1st chart around ${originTime} at ${originWithChart?.stationName || data.originStation}. Full station-by-station 1st & 2nd IRCTC timings for ${data.trainName}.`
    : `1st & 2nd IRCTC reservation chart preparation times for ${data.trainName} (${data.trainNumber}) from ${data.originStation} to ${data.destinationStation}.`;
  return buildPageMetadata({
    title: `${data.trainNumber} Chart Preparation Time`,
    description: composeMetaDescription(rawDescription, [
      "Check station chart timings & vacant berths.",
      "Check station chart timings.",
    ]),
    canonical: `/chart-times/${data.slug}`,
    type: "article",
    keywords: buildChartTimesKeywords(data),
    maxTitleChars: 52,
    robots: {
      index: data.knownChartCount > 0,
      follow: true,
    },
  });
}

/**
 * Query variants travellers actually search for, per train. Covers the train
 * number, train name and origin/destination pair across the common phrasings
 * (chart preparation time, chart time, chart vacancy, first/second chart, chart
 * status) so a single page can rank for the long tail.
 */
function buildChartTimesKeywords(data: {
  trainNumber: string;
  trainName: string;
  originStation: string;
  destinationStation: string;
}): string[] {
  const { trainNumber, trainName, originStation, destinationStation } = data;
  const route = `${originStation} to ${destinationStation}`;
  const family = getChartTimesFamilyForTrain(trainNumber);
  const keywords = [
    `${trainNumber} chart preparation time`,
    `${trainNumber} chart time`,
    `${trainNumber} chart vacancy`,
    `${trainNumber} chart status`,
    `${trainNumber} first chart prepared`,
    `${trainNumber} second chart`,
    `when is chart prepared for ${trainNumber}`,
    `irctc chart preparation ${trainNumber}`,
    `${trainName} chart preparation time`,
    `${trainName} (${trainNumber}) chart time`,
    `${route} chart preparation time`,
    `${trainNumber} ${trainName} chart vacancy`,
  ];
  if (family) {
    keywords.push(
      `${family.shortName.toLowerCase()} chart preparation time`,
      `${family.name.toLowerCase()} chart preparation time`,
      `${trainNumber} ${family.shortName.toLowerCase()} chart preparation time`,
    );
  }
  return keywords;
}

export default async function ChartTimesPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { date } = await searchParams;
  const journeyDate = normalizeJourneyDate(date);
  const journeyDateLabel = journeyDate
    ? formatJourneyDateUtcLabel(journeyDate)
    : null;
  const trainNumber = parseTrainNumberFromSlug(slug);
  if (!trainNumber) notFound();

  const data = await getChartTimesPageData(trainNumber);
  if (!data || data.stations.length === 0) notFound();

  if (data.slug && slug !== data.slug) {
    permanentRedirect(`/chart-times/${data.slug}`);
  }

  const siteUrl = getBaseUrl();
  const canonicalUrl = `${siteUrl}/chart-times/${data.slug}`;
  const firstStation = data.stations[0];
  const originWithChart =
    data.stations.find((s) => s.chartTimeLocal) ?? firstStation;
  const originChart = originWithChart?.chartTimeLocal ?? null;
  const originChartDisplay = originChart ? formatClock12h(originChart) : null;
  const secondChartDisplay = originWithChart?.chartTwoTimeLocal
    ? formatClock12h(originWithChart.chartTwoTimeLocal)
    : null;
  const family = getChartTimesFamilyForTrain(data.trainNumber);
  const relatedTrains = listRelatedChartTimesTrains(data.trainNumber, 8);

  const answerLead = originChartDisplay
    ? `The ${data.trainNumber} chart preparation time for the first reservation chart is around ${originChartDisplay} at ${originWithChart?.stationName} (${originWithChart?.stationCode})${
        secondChartDisplay
          ? `, with the second chart around ${secondChartDisplay}`
          : ""
      }.`
    : `Exact ${data.trainNumber} chart preparation times publish closer to departure — IRCTC typically prepares the first chart about 8 hours before origin departure (or 21:00 IST the previous evening for departures before 14:00).`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": canonicalUrl,
    name: `${data.trainNumber} Chart Preparation Time — ${data.trainName}`,
    description: `${answerLead} Station-by-station reservation chart preparation times for train ${data.trainName} (${data.trainNumber}).`,
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${siteUrl}/#website` },
    mainEntity: { "@id": `${canonicalUrl}#table` },
    keywords: buildChartTimesKeywords(data).join(", "),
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
        ...(family
          ? [
              {
                "@type": "ListItem" as const,
                position: 3,
                name: family.name,
                item: `${siteUrl}/chart-times/${family.slug}`,
              },
            ]
          : []),
        {
          "@type": "ListItem",
          position: family ? 4 : 3,
          name: `${data.trainName} (${data.trainNumber})`,
          item: canonicalUrl,
        },
      ],
    },
  };

  const faqItems = [
    {
      question: `What is ${data.trainNumber} chart preparation time?`,
      answer: originChartDisplay
        ? `${data.trainNumber} chart preparation time: the first IRCTC reservation chart for ${data.trainName} is typically prepared around ${originChartDisplay} at ${originWithChart?.stationName} (${originWithChart?.stationCode})${
            secondChartDisplay
              ? `, and the second chart around ${secondChartDisplay}`
              : ""
          }. Full station-by-station times are listed in the table on this page.`
        : `The first reservation chart for ${data.trainName} (${data.trainNumber}) is generally prepared about 8 hours before origin departure (or at 21:00 IST the previous evening for trains departing before 14:00). Exact per-station times appear in the table as IRCTC publishes them.`,
    },
    {
      question: `When is the first chart prepared for train ${data.trainName} (${data.trainNumber})?`,
      answer: originChartDisplay
        ? `The first reservation chart for train ${data.trainName} (${data.trainNumber}) is typically prepared around ${originChartDisplay} at its originating station ${originWithChart?.stationName} (${originWithChart?.stationCode}). Charts are generally prepared about 8 hours before scheduled departure (or at 21:00 IST the previous evening for trains departing before 14:00).`
        : `The first reservation chart for a train is generally prepared about 8 hours before its scheduled departure from the originating station (or at 21:00 IST the previous evening for trains departing before 14:00). Exact chart preparation times per station for ${data.trainName} (${data.trainNumber}) are listed in the table as they become available.`,
    },
    {
      question: `What is chart preparation time for a station mid-route on ${data.trainNumber}?`,
      answer: `For boarding stations along the route, the chart is prepared a few hours before the train reaches that station (or at a remote charting location). The table on this page lists the chart preparation time recorded for each station of ${data.trainName} (${data.trainNumber}).`,
    },
    {
      question: `What happens after ${data.trainNumber} chart preparation?`,
      answer: `After the first chart for ${data.trainName} (${data.trainNumber}) is prepared, unconfirmed waitlisted e-tickets are auto-cancelled with a refund. Remaining berths open as Current Availability (CURR_AVBL) at a 10% base-fare discount until the second chart closes. Check live vacant berths on Chart Vacancy once charting completes.`,
    },
  ];

  const tableJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${canonicalUrl}#table`,
    name: `${data.trainName} (${data.trainNumber}) IRCTC Reservation Chart Preparation Times & Schedule Table`,
    description: `Station-by-station reservation chart preparation times for train ${data.trainName} (${data.trainNumber}) running from ${data.originStation} to ${data.destinationStation}.`,
    numberOfItems: data.stations.length,
    itemListElement: data.stations.map((s, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: `${s.stationName} (${s.stationCode})`,
      description: `Halt ${idx + 1}: ${s.stationName} (${s.stationCode}) — Arrival: ${s.arrivalTime || "Origin"}, Departure: ${s.departureTime || "Destination"}, Day: ${s.day || 1}. 1st Chart Time: ${s.chartTimeLocal || "Awaiting chart data"}${s.chartTwoTimeLocal ? `, 2nd Chart Time: ${s.chartTwoTimeLocal}` : ""}.`,
    })),
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  const originStation = data.stations[0];
  const destinationStation = data.stations[data.stations.length - 1];
  const flightFrom = originStation?.stationCode ?? data.originStation;
  const flightTo = destinationStation?.stationCode ?? data.destinationStation;
  const flightDate = journeyDate ?? tomorrowIstYmd();

  return (
    <ChartTimesFlightOffer
      key={`${flightFrom}-${flightTo}-${flightDate}`}
      fromCode={flightFrom}
      toCode={flightTo}
      date={flightDate}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(tableJsonLd) }}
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
        {family ? (
          <>
            <span className="mx-2">/</span>
            <Link
              href={`/chart-times/${family.slug}`}
              className="hover:text-blue-700"
            >
              {family.name}
            </Link>
          </>
        ) : null}
        <span className="mx-2">/</span>
        <span className="text-slate-700">{data.trainNumber}</span>
      </nav>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          {data.trainNumber} | {data.trainName} Chart Preparation Time
        </h1>
        {journeyDateLabel && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-800">
            Train starts from{" "}
            {data.stations[0]?.stationCode ?? data.originStation} on{" "}
            {journeyDateLabel}
            {data.stations.some((s) => (s.day ?? 1) > 1)
              ? " — Day 2+ stations board on later calendar dates, same run"
              : ""}
          </p>
        )}
      </header>

      <section className="mb-6 hidden rounded-xl border border-blue-100 bg-blue-50/60 p-5 text-sm leading-relaxed text-slate-800 shadow-sm md:block">
        {/* <h2 className="mb-2 text-base font-semibold text-slate-900">
          {data.trainNumber} chart preparation time at a glance
        </h2> */}
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              1st chart (origin)
            </dt>
            <dd className="mt-0.5 text-lg font-semibold text-slate-900">
              {originChartDisplay ?? "Awaiting chart data"}
            </dd>
            <dd className="text-xs text-slate-600">
              {originWithChart?.stationName} ({originWithChart?.stationCode})
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              2nd chart (origin)
            </dt>
            <dd className="mt-0.5 text-lg font-semibold text-slate-900">
              {secondChartDisplay ?? "—"}
            </dd>
            <dd className="text-xs text-slate-600">
              Final chart before departure
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-slate-700">{data.summary}</p>
      </section>

      <div className="relative mb-8">
        <ChartTimeAlertCTA
          trainNumber={data.trainNumber}
          trainName={data.trainName}
          stations={data.stations.map((s) => ({
            stationCode: s.stationCode,
            stationName: s.stationName,
            day: s.day,
            chartTimeLocal: s.chartTimeLocal,
            chartOneDayOffset: s.chartOneDayOffset,
            chartTwoTimeLocal: s.chartTwoTimeLocal,
            chartTwoDayOffset: s.chartTwoDayOffset,
          }))}
          availableClasses={data.availableClasses}
          initialJourneyDate={journeyDate}
        />
      </div>
      <FindTicketsBar
        trainNumber={data.trainNumber}
        trainName={data.trainName}
        journeyDate={journeyDate}
        fromCode={data.stations[0]?.stationCode ?? data.originStation}
        fromName={data.stations[0]?.stationName ?? data.originStation}
        toCode={
          data.stations[data.stations.length - 1]?.stationCode ??
          data.destinationStation
        }
        toName={
          data.stations[data.stations.length - 1]?.stationName ??
          data.destinationStation
        }
      />

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-slate-900">
          Station-by-Station Chart Preparation Time Table
        </h2>
        <ChartTimesTable
          stations={data.stations}
          journeyDate={journeyDate}
          trainNumber={data.trainNumber}
          trainName={data.trainName}
          destinationCode={
            data.stations[data.stations.length - 1]?.stationCode ||
            data.destinationStation
          }
          availableClasses={data.availableClasses}
        />
      </section>

      <FaqSection
        className="mt-10"
        title={`Frequently Asked Questions — ${data.trainNumber} Chart Preparation Time`}
        faqs={faqItems}
      />

      {relatedTrains.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-bold text-slate-900">
            Related {family?.name ?? "train"} chart preparation times
          </h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {relatedTrains.map((t) => (
              <li key={t.trainNumber}>
                <Link
                  href={t.chartTimesUrl}
                  className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
                >
                  <span>
                    <span className="font-medium text-slate-900">
                      {t.trainNumber} {t.trainName}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-500">
                      {t.originStation.name} → {t.destinationStation.name} ·
                      chart preparation time
                    </span>
                  </span>
                  <span className="text-blue-700">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-6 text-sm text-slate-500">
        Looking for the full timetable, halts and seat confirmation chances?{" "}
        <Link
          href={`/trains/${buildTrainSlug(data.trainNumber, data.trainName)}`}
          className="font-medium text-blue-700 hover:underline"
        >
          View the {data.trainName} ({data.trainNumber}) schedule →
        </Link>
      </p>
    </ChartTimesFlightOffer>
  );
}
