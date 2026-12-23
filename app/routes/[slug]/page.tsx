import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { RouteTrainTable } from "@/components/routes/RouteTrainTable";
import { FaqSection } from "@/components/seo/FaqSection";
import {
  getIndexedRoute,
  listCorridorTrains,
  listIndexedRoutes,
} from "@/lib/seo/route-timetable";
import { getBaseUrl } from "@/lib/site-url";
import {
  buildFaqPageJsonLd,
  buildPageMetadata,
  pickFittingTitle,
} from "@/lib/seo/metadata";
import { buildTrainSlug } from "@/lib/trainSlug";

export const dynamicParams = false;
export const dynamic = "force-static";

export async function generateStaticParams() {
  return listIndexedRoutes().map((route) => ({ slug: route.slug }));
}

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const match = slug.match(/^([a-z0-9-]+)-to-([a-z0-9-]+)$/);
  if (!match) return {};

  const [, origin, dest] = match;
  const data = getIndexedRoute(origin, dest);
  if (!data) return {};

  return buildPageMetadata({
    title: pickFittingTitle([
      `Trains from ${data.originCity} to ${data.destinationCity} — Timetables`,
      `Trains from ${data.originCity} to ${data.destinationCity}`,
      `${data.originCity} to ${data.destinationCity} Trains`,
    ]),
    description: `Compare train schedules and boarding stations from ${data.originCity} to ${data.destinationCity}, then search live seat availability for your travel date.`,
    canonical: `/routes/${slug}`,
  });
}

export default async function RoutePage({ params }: Props) {
  const { slug } = await params;
  const match = slug.match(/^([a-z0-9-]+)-to-([a-z0-9-]+)$/);
  if (!match) notFound();

  const [, originSlug, destSlug] = match;
  const data = getIndexedRoute(originSlug, destSlug);
  if (!data) notFound();
  const trains = listCorridorTrains(originSlug, destSlug);
  if (trains.length === 0) notFound();
  const firstTrain = trains[0];

  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/routes/${slug}`;

  const routeFaqs = [
    {
      question: `How many trains run from ${data.originCity} to ${data.destinationCity}?`,
      answer: `${trains.length} scheduled Indian Railways trains in our timetable stop in ${data.originCity} before ${data.destinationCity}. The earliest listing starts with ${firstTrain.name} (${firstTrain.number}) departing ${firstTrain.from.stationName} (${firstTrain.from.stationCode}) at ${firstTrain.from.departureTime}.`,
    },
    {
      question: `How can I get confirmed ${data.originCity} to ${data.destinationCity} train tickets if direct seats are waitlisted?`,
      answer: `Use LastBerth Smart Seats to check contiguous split-berth combinations on the same train across intermediate halts, and check Current Availability (CURR_AVBL) after the first reservation chart is prepared roughly 8 hours before origin departure (or 21:00 IST the previous evening for pre-14:00 departures).`,
    },
    {
      question: `When does Tatkal booking open for ${data.originCity} to ${data.destinationCity} trains?`,
      answer: `Tatkal booking opens one day before the train departs from its originating station: 10:00 AM IST for AC classes (1A excluded) and 11:00 AM IST for Sleeper and Second Sitting (2S) on IRCTC.`,
    },
  ];
  const faqJsonLd = buildFaqPageJsonLd(routeFaqs);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonicalUrl}#webpage`,
        name: `Trains from ${data.originCity} to ${data.destinationCity}`,
        description: `Train schedules and boarding stations between ${data.originCity} and ${data.destinationCity}.`,
        url: canonicalUrl,
        inLanguage: "en-IN",
        isPartOf: { "@id": `${baseUrl}/#website` },
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: `${baseUrl}/`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "Routes",
              item: `${baseUrl}/routes`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: `${data.originCity} to ${data.destinationCity}`,
              item: canonicalUrl,
            },
          ],
        },
      },
      {
        "@type": "ItemList",
        name: `Trains between ${data.originCity} and ${data.destinationCity}`,
        numberOfItems: trains.length,
        itemListElement: trains.map((t, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          item: {
            "@type": "TrainTrip",
            name: t.name,
            trainNumber: t.number,
            url: `${baseUrl}/trains/${buildTrainSlug(t.number, t.name)}`,
            departureStation: {
              "@type": "TrainStation",
              name: t.from.stationName,
              identifier: t.from.stationCode,
            },
            arrivalStation: {
              "@type": "TrainStation",
              name: t.to.stationName,
              identifier: t.to.stationCode,
            },
            departureTime: t.from.departureTime,
            arrivalTime: t.to.arrivalTime,
            provider: {
              "@type": "Organization",
              name: "Indian Railways",
            },
          },
        })),
      },
    ],
  };

  return (
    <>
      <nav className="mb-6 flex text-xs font-medium text-slate-500 sm:text-sm">
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span className="mx-2 text-slate-400">/</span>
        <Link href="/routes" className="hover:text-blue-600 hover:underline">
          Routes
        </Link>
        <span className="mx-2 text-slate-400">/</span>
        <span className="max-w-[250px] truncate font-semibold text-slate-900">
          {data.originCity} to {data.destinationCity}
        </span>
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="mb-3 inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-blue-800">
          ROUTE GUIDE
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
          Trains from {data.originCity} to {data.destinationCity}
        </h1>
        <p className="mb-8 mt-2 text-sm text-slate-600 sm:text-base">
          {trains.length} trains in the timetable stop in {data.originCity}{" "}
          before {data.destinationCity}. Times are from the committed schedule.
          Check live availability for your travel date before booking.
        </p>

        <h2 className="mb-4 text-xl font-bold text-slate-900">
          All trains ({trains.length})
        </h2>
        <div className="mb-10">
          <RouteTrainTable trains={trains} campaign={slug} />
        </div>

        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/50 p-6 shadow-sm sm:p-7 md:flex-row md:items-center">
          <div>
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-800">
              ⚡ LIVE SEAT SCANNER
            </span>
            <h3 className="text-xl font-extrabold text-slate-950">
              Need a Confirmed Ticket from {data.originCity} to{" "}
              {data.destinationCity}?
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Start with {firstTrain.from.stationName} (
              {firstTrain.from.stationCode}) to {firstTrain.to.stationName} (
              {firstTrain.to.stationCode}), or change stations in the search
              form. Availability depends on your journey date and class.
            </p>
          </div>
          <div className="flex w-full shrink-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center md:w-auto">
            <Link
              href={`/?from=${firstTrain.from.stationCode}&to=${firstTrain.to.stationCode}&fromName=${encodeURIComponent(firstTrain.from.stationName)}&toName=${encodeURIComponent(firstTrain.to.stationName)}&utm_source=route_page&utm_medium=primary_cta&utm_campaign=${slug}`}
              rel="nofollow"
              className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-center text-sm font-bold text-white shadow-md transition duration-200 hover:bg-blue-700 hover:shadow-lg active:scale-[0.98]"
            >
              Search Confirmed Seats Now →
            </Link>
            <Link
              href={`/chart-vacancy`}
              className="shadow-2xs inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-700 transition duration-200 hover:bg-slate-50"
            >
              📊 Check Vacancies
            </Link>
          </div>
        </div>
        <section className="mt-8 space-y-3 border-t border-slate-100 pt-6 text-sm leading-relaxed text-slate-600">
          <h2 className="text-lg font-bold text-slate-900">
            Finding Confirmed Seats from {data.originCity} to{" "}
            {data.destinationCity}
          </h2>
          <p>
            When direct {data.originCity} to {data.destinationCity} tickets show
            Waitlist (WL) or Regret, LastBerth checks intermediate commercial
            stops on the same train to uncover contiguous confirmed berth
            segments. You stay on the same train and complete booking directly
            on IRCTC.
          </p>
          <p>
            For last-minute travel, check{" "}
            <Link
              href="/chart-times"
              className="font-medium text-blue-700 hover:underline"
            >
              train chart preparation times
            </Link>{" "}
            (typically 8 hours before origin departure, or 21:00 IST the
            previous evening for pre-14:00 trains) to book Current Availability
            (CURR_AVBL) berths, or monitor your{" "}
            <Link
              href="/pnr-status"
              className="font-medium text-blue-700 hover:underline"
            >
              live PNR confirmation chances
            </Link>
            .
          </p>
        </section>

        <p className="mt-6 text-sm text-slate-600">
          Train schedules can change. Confirm departure times and complete
          ticket details with{" "}
          <a
            href="https://www.irctc.co.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-700 hover:underline"
          >
            IRCTC
          </a>{" "}
          before travel.
        </p>
      </div>

      <FaqSection
        title={`Frequently Asked Questions — ${data.originCity} to ${data.destinationCity} Trains`}
        faqs={routeFaqs}
        className="mt-8"
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
    </>
  );
}
