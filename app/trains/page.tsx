import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { getTrains, type TrainCatalogType } from "@/lib/trainCatalog";
import {
  TRAIN_FAMILY_HUBS,
  listTrainFamilyRows,
} from "@/lib/seo/train-family-hubs";
import {
  getTopTrainSlugs,
  getTrainIndex,
  parseTrainNumberFromParam,
} from "@/lib/trainSlug";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { chunkArray } from "@/lib/utils";

export const dynamic = "force-static";

const NAMED_EXPRESS_GUIDES = [
  {
    href: "/blog/sachkhand-express-route-timings-booking-rules",
    title: "Sachkhand Express",
    detail: "12715/12716 · Nanded to Amritsar",
  },
  {
    href: "/blog/mandovi-express-route-timings-booking-rules",
    title: "Mandovi Express",
    detail: "10103/10104 · Mumbai to Madgaon",
  },
  {
    href: "/blog/netaji-express-route-timings-booking-rules",
    title: "Netaji Express",
    detail: "12311/12312 · Howrah to Kalka",
  },
  {
    href: "/blog/amritha-express-route-timings-booking-rules",
    title: "Amritha Express",
    detail: "16343/16344 · Trivandrum to Rameswaram",
  },
  {
    href: "/blog/chetak-express-chart-route-timings",
    title: "Chetak Express chart",
    detail: "20473/20474 · Delhi to Udaipur",
  },
] as const;

const CATEGORIES: ReadonlyArray<{
  type: TrainCatalogType;
  title: string;
  href: string;
  description: string;
}> = [
  {
    type: "vande-bharat",
    title: "Vande Bharat Express",
    href: "/trains/vande-bharat",
    description:
      "Semi-high-speed Chair Car, Executive, and Sleeper routes across India.",
  },
  {
    type: "rajdhani",
    title: "Rajdhani Express",
    href: "/trains/rajdhani",
    description:
      "Flagship overnight 1A, 2A, and 3A trains linking New Delhi to state capitals.",
  },
  {
    type: "shatabdi",
    title: "Shatabdi & Jan Shatabdi",
    href: "/trains/shatabdi",
    description:
      "Fast intercity day trains with Chair Car, Executive, and Second Sitting.",
  },
  {
    type: "garib-rath",
    title: "Garib Rath Express",
    href: "/trains/garib-rath",
    description:
      "Budget-friendly AC 3-Tier overnight services across high-demand corridors.",
  },
];

export const metadata: Metadata = buildPageMetadata({
  title: "Indian Railways Trains Directory & Schedules",
  description:
    "Browse Vande Bharat, Rajdhani, Shatabdi, Humsafar, Duronto, Tejas, and Amrit Bharat trains with timetables and chart times.",
  canonical: "/trains",
});

export default function TrainsDirectoryPage() {
  const baseUrl = getBaseUrl();
  const familyCards = TRAIN_FAMILY_HUBS.map((hub) => ({
    hub,
    count: listTrainFamilyRows(hub.slug).length,
  }));
  const canonicalUrl = `${baseUrl}/trains`;
  const trainIndex = getTrainIndex();
  const topTrains = getTopTrainSlugs(36)
    .map((slug) => {
      const num = parseTrainNumberFromParam(slug);
      const entry = num ? trainIndex.get(num) : undefined;
      return entry ? { slug, ...entry } : null;
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Trains", item: canonicalUrl },
  ]);

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${canonicalUrl}#collection`,
    name: "Indian Railways Trains Directory & Schedules",
    description:
      "Directory of Indian Railways train categories, timetables, station halts, and chart preparation times.",
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: CATEGORIES.length,
      itemListElement: CATEGORIES.map((c, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: c.title,
        url: `${baseUrl}${c.href}`,
      })),
    },
  };

  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-slate-900 antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <Header />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <nav
          className="flex items-center text-xs font-medium text-slate-500 sm:text-sm"
          aria-label="Breadcrumb"
        >
          <Link href="/" className="transition-colors hover:text-blue-600">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <span className="font-semibold text-slate-900">Trains</span>
        </nav>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Indian Railways Trains Directory
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Explore official timetables, intermediate station halts, Tatkal
            windows, and reservation chart preparation times across major Indian
            Railways train categories and popular express routes.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {CATEGORIES.map((cat) => {
              const count = getTrains(cat.type).length;
              return (
                <Link
                  key={cat.type}
                  href={cat.href}
                  className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900 group-hover:text-blue-700">
                      {cat.title}
                    </h2>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                      {count} trains
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {cat.description}
                  </p>
                </Link>
              );
            })}
          </div>

          <h2 className="mt-8 text-lg font-bold text-slate-900">
            More train families
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {familyCards.map(({ hub, count }) => (
              <Link
                key={hub.slug}
                href={`/trains/${hub.slug}`}
                className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-blue-300 hover:bg-white hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700">
                    {hub.name}
                  </h3>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                    {count} trains
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600">{hub.description}</p>
              </Link>
            ))}
          </div>

          <h2 className="mt-8 text-lg font-bold text-slate-900">
            Named express guides
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {NAMED_EXPRESS_GUIDES.map((guide) => (
              <li key={guide.href}>
                <Link
                  href={guide.href}
                  className="block rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-blue-300"
                >
                  <span className="font-semibold text-slate-900">
                    {guide.title}
                  </span>
                  <span className="mt-1 block text-sm text-slate-500">
                    {guide.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5 text-sm font-semibold">
            <Link
              href="/special-trains"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:border-blue-300 hover:text-blue-700"
            >
              Festival Special Trains 2026 →
            </Link>
            <Link
              href="/routes"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:border-blue-300 hover:text-blue-700"
            >
              Popular Train Corridors →
            </Link>
            <Link
              href="/chart-times"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:border-blue-300 hover:text-blue-700"
            >
              Station Chart Preparation Times →
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">
            Popular Train Schedules &amp; Timetables
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Select a train to view its full route, station stops, and chart
            preparation schedule.
          </p>
          <div className="mt-5 space-y-3">
            {chunkArray(topTrains, 30).map((chunk, chunkIdx) => (
              <ul
                key={chunk[0]?.trainNumber ?? chunkIdx}
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {chunk.map((train) => (
                  <li key={train.slug}>
                    <Link
                      href={`/trains/${train.slug}`}
                      className="block rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition hover:border-blue-300 hover:bg-white"
                    >
                      <div className="text-sm font-bold text-slate-900">
                        {train.trainName} ({train.trainNumber})
                      </div>
                      {train.originStation && train.destinationStation ? (
                        <div className="mt-1 text-xs text-slate-600">
                          {train.originStation} → {train.destinationStation}
                        </div>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
