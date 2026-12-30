import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import TrainConfirmedTicketsClient, {
  TrainInfo,
} from "./TrainConfirmedTicketsClient";
import { buildTrainSlug, resolveTrainParam } from "@/lib/trainSlug";

import { getChartTimesPageData } from "@/lib/chartTimes";
import { getTrainCachedSeats } from "@/lib/dynamodb";
import {
  buildPageMetadata,
  composeMetaDescription,
  pickFittingTitle,
  shortenTrainName,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const dynamicParams = true;
// Availability must not be frozen into build-time or hourly ISR HTML.
export const dynamic = "force-dynamic";

async function fetchTrainData(trainNumber: string): Promise<TrainInfo | null> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3009";
  try {
    const res = await fetch(`${apiUrl}/api/trains/${trainNumber}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { trainNumber, local } = resolveTrainParam(slug);
  if (!trainNumber) {
    return {
      title: "Train Not Found",
      robots: { index: false, follow: false },
    };
  }
  const train = await fetchTrainData(trainNumber);
  const chartTimesData =
    !local && !train ? await getChartTimesPageData(trainNumber) : null;
  if (!local && !train && !chartTimesData) {
    return buildPageMetadata({
      title: `Confirmed Tickets for Train ${trainNumber}`,
      description: `Check live cached seat availability, post-charting empty berths, and Smart Seats split-booking options for Train ${trainNumber}.`,
      canonical: `/train/confirmed_tickets/${trainNumber}`,
      robots: { index: false, follow: false },
    });
  }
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

  const canonical = `/train/confirmed_tickets/${canonicalSlug}`;

  if (!trainName) {
    return buildPageMetadata({
      title: `Confirmed Tickets for Train ${trainNumber}`,
      description: `Check live cached seat availability, post-charting empty berths, and Smart Seats split-booking options for Train ${trainNumber}.`,
      canonical,
    });
  }

  const shortTrain = shortenTrainName(trainName);
  const title = pickFittingTitle([
    `Confirmed Tickets for ${trainName} (${trainNumber})`,
    `${trainName} (${trainNumber}) Confirmed Tickets`,
    `${trainName} (${trainNumber}) Tickets`,
    `${shortTrain} (${trainNumber}) Tickets`,
    `${shortTrain} (${trainNumber})`,
  ]);
  const routeBase =
    origin && dest
      ? `How to get confirmed tickets on ${trainName} (${trainNumber}) from ${origin} to ${dest}.`
      : `How to get confirmed tickets on ${trainName} (${trainNumber}).`;
  const safeBase =
    routeBase.length <= 158
      ? routeBase
      : `How to get confirmed tickets on ${shortTrain} (${trainNumber}).`;

  return buildPageMetadata({
    title,
    description: composeMetaDescription(safeBase, [
      "Live cached seat status, vacant berths, and Smart Seats.",
      "Live seat status, vacant berths, and Smart Seats.",
      "Check vacant berths and Smart Seats.",
    ]),
    canonical,
  });
}

export default async function TrainConfirmedTicketsPage({ params }: Props) {
  const { slug } = await params;
  const { trainNumber, local } = resolveTrainParam(slug);
  if (!trainNumber) notFound();
  const [train, chartTimesData] = await Promise.all([
    fetchTrainData(trainNumber),
    getChartTimesPageData(trainNumber),
  ]);
  if (!local && !train && !chartTimesData) notFound();

  const trainName =
    local?.trainName || train?.trainName || chartTimesData?.trainName;
  const canonicalSlug = buildTrainSlug(trainNumber, trainName);

  if (trainName && slug !== canonicalSlug) {
    permanentRedirect(`/train/confirmed_tickets/${canonicalSlug}`);
  }

  const origin =
    train?.originStation ||
    chartTimesData?.originStation ||
    local?.originStation ||
    "Origin";
  const dest =
    train?.destinationStation ||
    chartTimesData?.destinationStation ||
    local?.destinationStation ||
    "Destination";
  const cachedSeats = await getTrainCachedSeats(trainNumber, origin, dest);
  const siteUrl = getBaseUrl();
  const canonicalUrl = `${siteUrl}/train/confirmed_tickets/${canonicalSlug}`;

  const displayName = trainName || `Train ${trainNumber}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": canonicalUrl,
    name: `Confirmed Tickets for ${displayName} (${trainNumber})`,
    description: `Cached seat availability, Smart Seats split-booking options, and post-charting vacant berths for ${displayName} (${trainNumber}).`,
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${siteUrl}/#website` },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        {
          "@type": "ListItem",
          position: 2,
          name: `${displayName} (${trainNumber})`,
          item: `${siteUrl}/trains/${canonicalSlug}`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Confirmed Tickets",
          item: canonicalUrl,
        },
      ],
    },
  };

  let schedule = train?.schedule;
  if (!schedule?.stationList || schedule.stationList.length === 0) {
    if (chartTimesData?.stations && chartTimesData.stations.length > 0) {
      schedule = {
        stationList: chartTimesData.stations.map((st) => ({
          stationCode: st.stationCode,
          stationName: st.stationName,
          arrivalTime: st.arrivalTime || "",
          departureTime: st.departureTime || "",
          distanceKm: st.distance != null ? Number(st.distance) : undefined,
        })),
      };
    }
  }

  const stops = schedule?.stationList ?? [];
  const midStop =
    stops.length >= 3 ? stops[Math.floor(stops.length / 2)] : undefined;
  const splitHub =
    midStop?.stationName || midStop?.stationCode || "an intermediate junction";

  const faqEntries = [
    {
      q: `How do I get a confirmed ticket on ${displayName} (${trainNumber}) when status shows REGRET?`,
      a: `When direct tickets on ${displayName} show REGRET, use LastBerth Smart Seats to search for contiguous split-segments on the same train (e.g., ${origin} to ${splitHub} + ${splitHub} to ${dest}).`,
    },
    {
      q: `When are vacant seats released for ${displayName} (${trainNumber})?`,
      a: `Vacant seats and unutilized quotas for ${displayName} are released into Current Reservation (CURR_AVBL) immediately after 1st chart preparation, roughly 8 hours before departure from origin (or at 21:00 IST the previous evening for trains departing before 14:00).`,
    },
  ];

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqEntries.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  const trainInfo: TrainInfo = {
    trainNumber,
    trainName: displayName,
    originStation: origin,
    destinationStation: dest,
    availableClasses: train?.availableClasses || [],
    departureTime: train?.departureTime,
    arrivalTime: train?.arrivalTime,
    schedule,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <Suspense
        fallback={
          <div className="shadow-xs animate-pulse rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="mb-4 h-6 w-1/3 rounded bg-slate-200"></div>
            <div className="mb-8 h-10 w-2/3 rounded bg-slate-100"></div>
            <div className="grid gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl border border-slate-200/60 bg-slate-50 p-4"
                ></div>
              ))}
            </div>
          </div>
        }
      >
        <TrainConfirmedTicketsClient
          trainInfo={trainInfo}
          slug={canonicalSlug}
          cachedSeats={cachedSeats}
          chartTimesSlug={local?.chartTimesSlug ?? null}
          faqEntries={faqEntries}
        />
      </Suspense>
    </>
  );
}
