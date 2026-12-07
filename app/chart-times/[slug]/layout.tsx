import { permanentRedirect } from "next/navigation";
import {
  getChartTimesCanonicalSlug,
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
  if (trainNumber) {
    const canonicalSlug = getChartTimesCanonicalSlug(trainNumber);
    if (canonicalSlug && slug !== canonicalSlug) {
      permanentRedirect(`/chart-times/${canonicalSlug}`);
    }
  }
  return children;
}
