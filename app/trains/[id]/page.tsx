import { Suspense } from "react";
import { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import TrainDetailClient, { Train, StationChartMap } from "./TrainDetailClient";
import {
  buildTrainSlug,
  getTopTrainSlugs,
  getTrainIndex,
  parseTrainNumberFromParam,
} from "@/lib/trainSlug";
import { getChartTimesPageData } from "@/lib/chartTimes";
import { getTrainByNumber } from "@/lib/trainCatalog";
import {
  buildPageMetadata,
  composeMetaDescription,
  pickFittingTitle,
  shortenTrainName,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const dynamicParams = true;

async function fetchTrainData(id: string): Promise<Train | null> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3009";
  try {
    const res = await fetch(`${apiUrl}/api/trains/${id}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return await res.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    if (err?.cause?.code === "ECONNREFUSED" || err?.code === "ECONNREFUSED") {
      console.warn(
        `[web] Backend server is not reachable at ${apiUrl} (ECONNREFUSED). Falling back to static dataset for train id=${id}.`,
      );
    } else {
      console.error(`Error fetching train data for id=${id}:`, err);
    }
    return null;
  }
}

export async function generateStaticParams() {
  // Pre-render the top ~500 trains (stable core set + premium named trains +
  // superfast expresses from the local dataset) at their slugged canonical URLs.
  return getTopTrainSlugs(500).map((id) => ({ id }));
}

type Props = {
  params: Promise<{ id: string }>;
};

/** Resolve the incoming `[id]` param to train number + best-known name + canonical slug. */
function resolveTrainParam(id: string) {
  const trainNumber = parseTrainNumberFromParam(id) ?? id;
  const local = getTrainIndex().get(trainNumber);
  return { trainNumber, local };
}

function calculateHaltMinutes(
  arr?: string | null,
  dep?: string | null,
): string | undefined {
  if (!arr || !dep) return undefined;
  const [ah, am] = arr.split(":").map(Number);
  const [dh, dm] = dep.split(":").map(Number);
  if (isNaN(ah) || isNaN(am) || isNaN(dh) || isNaN(dm)) return undefined;
  let diff = dh * 60 + dm - (ah * 60 + am);
  if (diff < 0) diff += 24 * 60;
  return diff > 0 ? `${diff}m` : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { trainNumber, local } = resolveTrainParam(id);
  const train = await fetchTrainData(trainNumber);
  const chartTimesData = !train
    ? await getChartTimesPageData(trainNumber)
    : null;

  // Prefer local curated index name so canonicalSlug stays aligned with sitemaps & hub catalogs.
  const trainName =
    local?.trainName || train?.trainName || chartTimesData?.trainName;
  const origin =
    train?.originStation ||
    chartTimesData?.originStation ||
    local?.originStation;
  const dest =
    train?.destinationStation ||
    chartTimesData?.destinationStation ||
    local?.destinationStation;
  const canonicalSlug = buildTrainSlug(trainNumber, trainName);

  if (!trainName) {
    return buildPageMetadata({
      title: `Train ${trainNumber} Schedule, Route & Status`,
      description: `Check ${trainNumber} running status via NTES or SMS 139, full timetable, station halts, platforms, and IRCTC chart preparation times.`,
      canonical: `/trains/${canonicalSlug}`,
    });
  }

  const shortTrain = shortenTrainName(trainName);
  const title = pickFittingTitle([
    `${trainName} (${trainNumber}) Schedule & Route`,
    `${trainName} (${trainNumber}) Timetable`,
    `${trainName} (${trainNumber}) Schedule`,
    `${trainName} (${trainNumber})`,
    `${shortTrain} (${trainNumber}) Schedule`,
    `${shortTrain} (${trainNumber})`,
  ]);
  const routeBase =
    origin && dest
      ? `Check ${trainName} (${trainNumber}) running status, ${origin} to ${dest} timetable & station halts.`
      : `Check ${trainName} (${trainNumber}) running status, full timetable & station halts.`;
  const safeBase =
    routeBase.length <= 158
      ? routeBase
      : `Check ${shortTrain} (${trainNumber}) running status, timetable & station halts.`;

  return buildPageMetadata({
    title,
    description: composeMetaDescription(safeBase, [
      "Includes Tatkal timings and IRCTC chart preparation times.",
      "Includes IRCTC chart preparation times.",
    ]),
    canonical: `/trains/${canonicalSlug}`,
  });
}

export default async function TrainDetailPage({ params }: Props) {
  const { id } = await params;
  const { trainNumber, local } = resolveTrainParam(id);

  // Fetch API train and local/cached chart times data in parallel
  const [train, chartTimesData] = await Promise.all([
    fetchTrainData(trainNumber),
    getChartTimesPageData(trainNumber),
  ]);

  // Prefer local curated index name so canonicalSlug stays aligned with sitemaps & hub catalogs.
  const trainName =
    local?.trainName || train?.trainName || chartTimesData?.trainName;
  const canonicalSlug = buildTrainSlug(trainNumber, trainName);

  // Canonicalize to slugged URL (/trains/12015-ajmer-shatabdi)
  if (trainName && id !== canonicalSlug) {
    permanentRedirect(`/trains/${canonicalSlug}`);
  }

  const siteUrl = getBaseUrl();
  const canonicalUrl = `${siteUrl}/trains/${canonicalSlug}`;
  const displayName = trainName || `Train ${trainNumber}`;

  // Build stationChartTimes map
  const stationChartTimes: StationChartMap = {};
  if (chartTimesData?.stations) {
    for (const s of chartTimesData.stations) {
      stationChartTimes[s.stationCode] = {
        chartOne: s.chartTimeLocal || null,
        chartTwo: s.chartTwoTimeLocal || null,
      };
    }
  }

  // Construct or backfill effectiveTrain so timetable data is never blank
  let effectiveTrain: Train | null = train;
  if (!effectiveTrain && chartTimesData) {
    effectiveTrain = {
      id: chartTimesData.trainNumber,
      trainNumber: chartTimesData.trainNumber,
      trainName: chartTimesData.trainName,
      originStation: chartTimesData.originStation,
      destinationStation: chartTimesData.destinationStation,
      chartRules: chartTimesData.stations.map((s, idx) => ({
        stationCode: s.stationCode,
        chartTimeLocal: s.chartTimeLocal || "",
        sequenceNumber: idx + 1,
        predictionProbability: 0.9,
        avgBerthsReleased: 12,
        optimalWindowStart: s.chartTimeLocal || "",
        optimalWindowEnd: s.chartTwoTimeLocal || "",
      })),
      schedule: {
        trainNumber: chartTimesData.trainNumber,
        trainName: chartTimesData.trainName,
        stationFrom: chartTimesData.originStation,
        stationTo: chartTimesData.destinationStation,
        stationList: chartTimesData.stations.map((s) => ({
          stationCode: s.stationCode,
          stationName: s.stationName,
          arrivalTime: s.arrivalTime || undefined,
          departureTime: s.departureTime || undefined,
          haltMinutes: calculateHaltMinutes(s.arrivalTime, s.departureTime),
          distance: s.distance != null ? s.distance : 0,
          day: s.day ?? 1,
        })),
        trainRunsOn: {
          trainRunsOnMon: "Y",
          trainRunsOnTue: "Y",
          trainRunsOnWed: "Y",
          trainRunsOnThu: "Y",
          trainRunsOnFri: "Y",
          trainRunsOnSat: "Y",
          trainRunsOnSun: "Y",
        },
      },
    };
  } else if (
    effectiveTrain &&
    !effectiveTrain.schedule?.stationList?.length &&
    chartTimesData?.stations?.length
  ) {
    effectiveTrain.schedule = {
      trainNumber: chartTimesData.trainNumber,
      trainName: effectiveTrain.trainName || chartTimesData.trainName,
      stationFrom: effectiveTrain.originStation || chartTimesData.originStation,
      stationTo:
        effectiveTrain.destinationStation || chartTimesData.destinationStation,
      stationList: chartTimesData.stations.map((s) => ({
        stationCode: s.stationCode,
        stationName: s.stationName,
        arrivalTime: s.arrivalTime || undefined,
        departureTime: s.departureTime || undefined,
        haltMinutes: calculateHaltMinutes(s.arrivalTime, s.departureTime),
        distance: s.distance != null ? s.distance : 0,
        day: s.day ?? 1,
      })),
      trainRunsOn: effectiveTrain.schedule?.trainRunsOn ?? {
        trainRunsOnMon: "Y",
        trainRunsOnTue: "Y",
        trainRunsOnWed: "Y",
        trainRunsOnThu: "Y",
        trainRunsOnFri: "Y",
        trainRunsOnSat: "Y",
        trainRunsOnSun: "Y",
      },
    };
  }

  const stationList = effectiveTrain?.schedule?.stationList;
  const runsOn = effectiveTrain?.schedule?.trainRunsOn;
  const runDays = runsOn
    ? [
        ["Monday", runsOn.trainRunsOnMon],
        ["Tuesday", runsOn.trainRunsOnTue],
        ["Wednesday", runsOn.trainRunsOnWed],
        ["Thursday", runsOn.trainRunsOnThu],
        ["Friday", runsOn.trainRunsOnFri],
        ["Saturday", runsOn.trainRunsOnSat],
        ["Sunday", runsOn.trainRunsOnSun],
      ]
        .filter(([, v]) => v === "Y")
        .map(([d]) => d)
    : [];

  const origin =
    effectiveTrain?.originStation ||
    chartTimesData?.originStation ||
    local?.originStation;
  const dest =
    effectiveTrain?.destinationStation ||
    chartTimesData?.destinationStation ||
    local?.destinationStation;

  const categoryHub = getTrainByNumber("vande-bharat", trainNumber)
    ? { name: "Vande Bharat Express", path: "/trains/vande-bharat" }
    : getTrainByNumber("shatabdi", trainNumber)
      ? { name: "Shatabdi Express", path: "/trains/shatabdi" }
      : getTrainByNumber("rajdhani", trainNumber)
        ? { name: "Rajdhani Express", path: "/trains/rajdhani" }
        : getTrainByNumber("garib-rath", trainNumber)
          ? { name: "Garib Rath Express", path: "/trains/garib-rath" }
          : { name: "Trains", path: "/trains" };

  const firstStop = stationList?.[0];
  const lastStop = stationList?.[stationList.length - 1];
  const depTime =
    firstStop?.departureTime && /^\d{1,2}:\d{2}/.test(firstStop.departureTime)
      ? firstStop.departureTime
      : undefined;
  const arrTime =
    lastStop?.arrivalTime && /^\d{1,2}:\d{2}/.test(lastStop.arrivalTime)
      ? lastStop.arrivalTime
      : undefined;
  const trainTripJsonLd =
    origin && dest
      ? {
          "@context": "https://schema.org",
          "@type": "TrainTrip",
          "@id": `${canonicalUrl}#traintrip`,
          name: `${displayName} (${trainNumber})`,
          url: canonicalUrl,
          trainNumber,
          departureStation: {
            "@type": "TrainStation",
            name: firstStop?.stationName || origin,
            identifier: firstStop?.stationCode || origin,
          },
          arrivalStation: {
            "@type": "TrainStation",
            name: lastStop?.stationName || dest,
            identifier: lastStop?.stationCode || dest,
          },
          ...(depTime ? { departureTime: depTime } : {}),
          ...(arrTime ? { arrivalTime: arrTime } : {}),
          provider: {
            "@type": "Organization",
            name: "Indian Railways",
          },
        }
      : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": canonicalUrl,
    name: `${displayName} (${trainNumber}) Schedule, Route & Stops`,
    description: `Timetable, station halts, platforms, Tatkal booking windows and chart preparation times for ${displayName} (${trainNumber}).`,
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${siteUrl}/#website` },
    ...(trainTripJsonLd
      ? { mainEntity: { "@id": `${canonicalUrl}#traintrip` } }
      : {}),
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        {
          "@type": "ListItem",
          position: 2,
          name: categoryHub.name,
          item: `${siteUrl}${categoryHub.path}`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: displayName,
          item: canonicalUrl,
        },
      ],
    },
  };

  const faqEntries: { q: string; a: string }[] = [];
  if (trainName) {
    const originChartTime =
      origin && stationChartTimes[origin]?.chartOne
        ? stationChartTimes[origin].chartOne
        : null;

    faqEntries.push({
      q: `When does Tatkal booking open for ${trainName} (${trainNumber})?`,
      a: `Tatkal booking for ${trainName} (${trainNumber}) opens one day before departure at 10:00 AM IST for AC classes (EC, CC, EA, 1A, 2A, 3A) and 11:00 AM IST for Non-AC classes on IRCTC.`,
    });
    if (originChartTime) {
      faqEntries.push({
        q: `When is the reservation chart prepared for ${trainName} (${trainNumber})?`,
        a: `The first reservation chart for ${trainName} (${trainNumber}) is prepared at ${origin} around ${originChartTime} (about 8 hours before departure, or 21:00 IST the previous evening for trains departing before 14:00). The second and final chart is finalized 30 minutes before departure.`,
      });
    }
    if (origin && dest) {
      faqEntries.push({
        q: `What is the route of ${trainName} (${trainNumber})?`,
        a: `${trainName} (${trainNumber}) runs from ${origin} to ${dest}${
          stationList?.length
            ? `, stopping at ${stationList.length} stations en route`
            : ""
        }. The full station-by-station timetable with arrival and departure times is listed on this page.`,
      });
    }
    if (runDays.length) {
      faqEntries.push({
        q: `On which days does ${trainName} (${trainNumber}) run?`,
        a:
          runDays.length === 7
            ? `${trainName} (${trainNumber}) runs daily, all seven days of the week.`
            : `${trainName} (${trainNumber}) runs on ${runDays.join(", ")}.`,
      });
    }
  }

  const faqJsonLd = faqEntries.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqEntries.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      }
    : null;

  const canonicalChartTimesSlug =
    local?.chartTimesSlug ?? chartTimesData?.slug ?? null;

  const catalogTrain =
    getTrainByNumber("vande-bharat", trainNumber) ||
    getTrainByNumber("shatabdi", trainNumber) ||
    getTrainByNumber("rajdhani", trainNumber) ||
    getTrainByNumber("garib-rath", trainNumber);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {trainTripJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(trainTripJsonLd) }}
        />
      )}
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}
      <Suspense
        fallback={
          <div className="animate-pulse space-y-6 sm:space-y-8">
            {/* Hero Skeleton */}
            <div className="shadow-xs space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <div className="mb-2 h-4 w-48 rounded bg-slate-100" />
              <div className="h-8 w-2/3 max-w-md rounded bg-slate-200" />
              <div className="h-4 w-1/2 rounded bg-slate-100" />
              <div className="mt-4 h-20 rounded-xl border border-slate-100 bg-slate-50" />
            </div>

            {/* Grid Skeleton */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="flex h-28 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5"
                >
                  <div className="h-3 w-20 rounded bg-slate-100" />
                  <div className="h-6 w-24 rounded bg-slate-200" />
                  <div className="h-3 w-full rounded bg-slate-50" />
                </div>
              ))}
            </div>

            {/* Timetable Skeleton */}
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
              <div className="h-6 w-1/3 rounded bg-slate-200" />
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl border border-slate-100 bg-slate-50"
                  />
                ))}
              </div>
            </div>
          </div>
        }
      >
        <TrainDetailClient
          initialTrainData={effectiveTrain}
          chartTimesSlug={canonicalChartTimesSlug}
          stationChartTimes={stationChartTimes}
          foodMenuUrl={catalogTrain?.foodMenuUrl ?? null}
          catalogClasses={catalogTrain?.classes ?? null}
          catalogTrainType={catalogTrain?.trainType ?? null}
          localTrain={
            local
              ? {
                  trainNumber: local.trainNumber,
                  trainName: local.trainName,
                  originStation: local.originStation,
                  destinationStation: local.destinationStation,
                }
              : null
          }
        />
      </Suspense>
    </>
  );
}
