import type { Metadata } from "next";
import Link from "next/link";
import { getRouteData, getTopRoutes } from "@/lib/seo/routes-db";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export const metadata: Metadata = buildPageMetadata({
  title: "Popular Indian Railways Train Routes & Timetables",
  description:
    "Browse major Indian Railways train corridors between Delhi, Mumbai, Bengaluru, Chennai, Kolkata, Patna, Pune, and Hyderabad with train numbers and schedules.",
  canonical: "/routes",
});

export default async function RoutesDirectoryPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/routes`;
  const routePairs = await getTopRoutes();
  const routes = (
    await Promise.all(routePairs.map((r) => getRouteData(r.origin, r.dest)))
  ).filter((r): r is NonNullable<typeof r> => r !== null);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Train Routes", item: canonicalUrl },
  ]);

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Popular Indian Railways Train Corridors",
    numberOfItems: routes.length,
    itemListElement: routes.map((route, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: `${route.originCity} to ${route.destinationCity} Trains`,
      url: `${baseUrl}/routes/${route.origin.slug}-to-${route.destination.slug}`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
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
          Compare train timetables, boarding stations, and primary express
          services across India&apos;s busiest intercity rail corridors, then
          search live seat availability and split-berth options.
        </p>

        <ul className="grid gap-4 sm:grid-cols-2">
          {routes.map((route) => {
            const slug = `${route.origin.slug}-to-${route.destination.slug}`;
            return (
              <li key={slug}>
                <Link
                  href={`/routes/${slug}`}
                  className="block rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  <div className="text-base font-bold text-slate-900">
                    {route.originCity} to {route.destinationCity}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-600">
                    {route.origin.name} ({route.origin.code}) →{" "}
                    {route.destination.name} ({route.destination.code})
                  </div>
                  <div className="mt-2 text-xs text-blue-700">
                    Trains: {route.trainNumbers.join(", ")} →
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
