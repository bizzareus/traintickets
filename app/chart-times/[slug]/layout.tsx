import { notFound, permanentRedirect } from "next/navigation";
import {
  getChartTimesCanonicalSlug,
  getChartTimesTrainAvailability,
  parseTrainNumberFromSlug,
} from "@/lib/chartTimes";

type Props = {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
};

/**
 * Redirect alias chart-times slugs (e.g. old train names or bare train numbers)
 * before `loading.tsx`'s Suspense boundary starts streaming HTTP 200, so crawlers
 * receive a true HTTP 308 permanent redirect instead of a meta-refresh fallback.
 */
export default async function ChartTimesSlugLayout({
  children,
  params,
}: Props) {
  const { slug } = await params;
  const trainNumber = parseTrainNumberFromSlug(slug);
  // 404 outside loading.tsx. notFound() inside the page streams HTTP 200 plus
  // the skeleton (no <h1>); crawlers then flag the URL as a page missing a heading.
  if (!trainNumber) notFound();

  const canonicalSlug = getChartTimesCanonicalSlug(trainNumber);
  if (canonicalSlug && slug !== canonicalSlug) {
    permanentRedirect(`/chart-times/${canonicalSlug}`);
  }
  // "unknown" means the train API could not be reached. The page would then
  // notFound() inside loading.tsx and stream HTTP 200 with no heading.
  if ((await getChartTimesTrainAvailability(trainNumber)) !== "ready") {
    notFound();
  }
  return children;
}
