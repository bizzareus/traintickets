import type { Metadata } from "next";
import {
  getChartTimesFamilyBySlug,
  type ChartTimesFamilyId,
} from "@/lib/chartTimesFamilies";
import { buildPageMetadata } from "@/lib/seo/metadata";

/** Shared metadata for `/chart-times/{family}` hub pages. */
export function buildChartTimesFamilyMetadata(
  familyId: ChartTimesFamilyId,
): Metadata {
  const family = getChartTimesFamilyBySlug(familyId);
  if (!family) {
    throw new Error(`Unknown chart-times family: ${familyId}`);
  }
  return buildPageMetadata({
    title: family.title,
    description: family.description,
    canonical: `/chart-times/${family.slug}`,
    keywords: family.keywords,
    maxTitleChars: 52,
  });
}

export function requireChartTimesFamily(familyId: ChartTimesFamilyId) {
  const family = getChartTimesFamilyBySlug(familyId);
  if (!family) {
    throw new Error(`Unknown chart-times family: ${familyId}`);
  }
  return family;
}
