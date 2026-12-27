import type { Metadata } from "next";
import Link from "next/link";
import { listIndexedRoutes } from "@/lib/seo/route-timetable";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export const metadata: Metadata = buildPageMetadata({
  title: "Indian Railways Train Routes & Timetables",
  description:
    "Browse Indian Railways train corridors with timetables, boarding stations, and live seat search across major city pairs.",
  canonical: "/routes",
});

export default async function RoutesDirectoryPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/routes`;
  const routes = listIndexedRoutes();
  const groups = new Map<string, typeof routes>();
  for (const route of routes) {
    const group = groups.get(route.originCity) ?? [];
    group.push(route);
    groups.set(route.originCity, group);
  }
  const groupedRoutes = [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(
      ([city, cityRoutes]) =>
        [
          city,
          [...cityRoutes].sort((a, b) =>
            a.destinationCity < b.destinationCity
              ? -1
              : a.destinationCity > b.destinationCity
                ? 1
                : 0,
          ),
        ] as const,
    );

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Train Routes", item: canonicalUrl },
  ]);

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${canonicalUrl}#collection`,
    name: "Popular Indian Railways Train Routes",
    description:
      "Directory of Indian Railways intercity corridors with timetables, boarding stations, and live seat search.",
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: routes.length,
      itemListElement: routes.slice(0, 50).map((route, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `${route.originCity} to ${route.destinationCity}`,
        url: `${baseUrl}/routes/${route.slug}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <nav
        className="mb-6 flex text-xs font-medium text-slate-500 sm:text-sm"
        aria-label="Breadcrumb"
      >
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span className="mx-2 text-slate-400">/</span>
        <span className="font-semibold text-slate-900">Routes</span>
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="mb-3 inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-blue-800">
          ROUTE DIRECTORY
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
          Popular Indian Railways Train Routes
        </h1>
        <p className="mb-8 mt-2 text-sm text-slate-600 sm:text-base">
          {routes.length} city-to-city corridors, each with every train from the
          timetable that stops in the origin city before the destination. Open a
          route to compare departure times, then search live seats.
        </p>

        <div className="space-y-8">
          {groupedRoutes.map(([city, cityRoutes]) => (
            <section key={city}>
              <h2 className="mb-3 text-lg font-bold text-slate-900">
                From {city}
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {cityRoutes.map((route) => (
                  <li key={route.slug}>
                    <Link
                      href={`/routes/${route.slug}`}
                      className="block rounded-lg border border-slate-200 px-3 py-2 text-sm hover:border-blue-300"
                    >
                      <span className="font-semibold text-slate-900">
                        {route.originCity} to {route.destinationCity}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {route.origin.code} → {route.destination.code} ·{" "}
                        {route.trainCount} trains
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
