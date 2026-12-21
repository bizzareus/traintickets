import Link from "next/link";
import { Header } from "@/components/Header";
import { FaqSection } from "@/components/seo/FaqSection";
import {
  getTrainFamilyHub,
  listTrainFamilyRows,
  type TrainFamilySlug,
} from "@/lib/seo/train-family-hubs";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildTrainTripItemListJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { chunkArray } from "@/lib/utils";

export function trainFamilyMetadata(slug: TrainFamilySlug) {
  const hub = getTrainFamilyHub(slug);
  if (!hub) return {};
  return buildPageMetadata({
    title: hub.title,
    description: hub.description,
    canonical: `/trains/${hub.slug}`,
    keywords: [
      hub.name.toLowerCase(),
      `${hub.name.toLowerCase()} route`,
      `${hub.name.toLowerCase()} chart`,
    ],
  });
}

export function TrainFamilyHubPage({ slug }: { slug: TrainFamilySlug }) {
  const hub = getTrainFamilyHub(slug);
  if (!hub) return null;

  const rows = listTrainFamilyRows(slug);
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/trains/${hub.slug}`;

  const collectionJsonLd = buildWebPageJsonLd({
    url: canonicalUrl,
    name: hub.title,
    description: hub.description,
    baseUrl,
    type: "CollectionPage",
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Trains", item: `${baseUrl}/trains` },
    { name: hub.name, item: canonicalUrl },
  ]);

  const itemListJsonLd = buildTrainTripItemListJsonLd({
    name: hub.title,
    trains: rows.map((row) => ({
      trainName: row.trainName,
      trainNumber: row.trainNumber,
      trainDetailUrl: row.trainUrl,
      originStation: { name: row.origin },
      destinationStation: { name: row.destination },
    })),
    baseUrl,
    familyLabel: hub.name,
    limit: 30,
  });

  const faqJsonLd = buildFaqPageJsonLd(hub.faqs);

  return (
    <div className="min-h-screen bg-slate-50/50 text-slate-900 antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <Header />
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <nav
          className="flex items-center text-xs font-medium text-slate-500 sm:text-sm"
          aria-label="Breadcrumb"
        >
          <Link href="/" className="hover:text-blue-600">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href="/trains" className="hover:text-blue-600">
            Trains
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <span className="font-semibold text-slate-900">{hub.name}</span>
        </nav>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            {hub.name}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {hub.intro}
          </p>
          <p className="mt-4 text-sm text-slate-600">
            {rows.length} scheduled trains. Search confirmed seats on{" "}
            <Link
              href="/"
              className="font-semibold text-blue-700 hover:underline"
            >
              Smart Seats
            </Link>
            , open{" "}
            <Link
              href="/chart-vacancy"
              className="font-semibold text-blue-700 hover:underline"
            >
              chart vacancy
            </Link>{" "}
            after charting, or browse{" "}
            <Link
              href="/routes"
              className="font-semibold text-blue-700 hover:underline"
            >
              city to city routes
            </Link>
            .
          </p>
        </section>

        <div className="space-y-4">
          {chunkArray(rows, 40).map((chunk, chunkIdx) => (
            <ul
              key={chunk[0]?.trainNumber ?? chunkIdx}
              className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              {chunk.map((row) => (
                <li key={row.trainNumber} className="px-4 py-4 sm:px-6">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <Link
                        href={row.trainUrl}
                        className="font-semibold text-slate-900 hover:text-blue-700"
                      >
                        {row.trainName} ({row.trainNumber})
                      </Link>
                      <p className="text-sm text-slate-500">
                        {row.origin} to {row.destination}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm font-semibold">
                      <Link
                        href={row.chartUrl}
                        className="text-blue-700 hover:underline"
                      >
                        Chart times
                      </Link>
                      <Link
                        href={row.confirmedUrl}
                        className="text-blue-700 hover:underline"
                      >
                        Confirmed tickets
                      </Link>
                      <Link
                        href={`/?from=${row.origin}&to=${row.destination}&src=train_family_${hub.slug}`}
                        rel="nofollow"
                        className="text-blue-700 hover:underline"
                      >
                        Search seats
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ))}
        </div>

        <FaqSection
          title={`Frequently Asked Questions — ${hub.name}`}
          faqs={hub.faqs}
        />
      </div>
    </div>
  );
}
