import { getCachedChartTimeStation } from "@/lib/chartTimes";
import { formatClock12h } from "@/lib/chartTimeDisplay";
import {
  getTrains,
  type TrainCatalogType,
  type TrainEntry,
} from "@/lib/trainCatalog";

/**
 * Brand / family hubs that capture high-volume GSC queries like
 * "rajdhani express chart preparation time" — one landing page that links
 * every train in the family to its station-by-station chart-times page.
 */
export type ChartTimesFamilyId =
  "rajdhani-express" | "shatabdi-express" | "garib-rath" | "vande-bharat";

export type ChartTimesFamilyConfig = {
  id: ChartTimesFamilyId;
  catalogType: TrainCatalogType;
  /** URL segment under /chart-times/ */
  slug: string;
  /** Exact-match H1 / title target for the brand query. */
  name: string;
  shortName: string;
  title: string;
  description: string;
  keywords: string[];
  intro: string;
  howChartingWorks: string;
};

export const CHART_TIMES_FAMILIES: readonly ChartTimesFamilyConfig[] = [
  {
    id: "rajdhani-express",
    catalogType: "rajdhani",
    slug: "rajdhani-express",
    name: "Rajdhani Express",
    shortName: "Rajdhani",
    title: "Rajdhani Express Chart Preparation Time",
    description:
      "Rajdhani Express chart preparation time for every train — 1st & 2nd IRCTC reservation chart timings by station, with alerts before vacant berths open.",
    keywords: [
      "rajdhani express chart preparation time",
      "rajdhani chart preparation time",
      "rajdhani chart preparation",
      "rajdhani chart time",
      "when is rajdhani chart prepared",
      "rajdhani first chart prepared",
    ],
    intro:
      "Look up the exact Rajdhani Express chart preparation time for every capital-to-capital service. Each train below links to its station-by-station 1st and 2nd reservation chart schedule so you know when waitlists finalize and CURR_AVBL berths open.",
    howChartingWorks:
      "Rajdhani Express first reservation charts are prepared about 8 hours before origin departure (or around 21:00 IST the previous evening for departures before 14:00). The second and final chart locks 30–45 minutes before departure. Intermediate boarding stations often chart from a remote location a few hours before the train arrives.",
  },
  {
    id: "shatabdi-express",
    catalogType: "shatabdi",
    slug: "shatabdi-express",
    name: "Shatabdi Express",
    shortName: "Shatabdi",
    title: "Shatabdi Express Chart Preparation Time",
    description:
      "Shatabdi Express chart preparation time for every train — station-wise 1st & 2nd IRCTC chart timings and post-chart vacancy windows.",
    keywords: [
      "shatabdi express chart preparation time",
      "shatabdi chart preparation time",
      "shatabdi chart preparation",
      "shatabdi chart time",
    ],
    intro:
      "Check Shatabdi Express chart preparation time for each daytime premium service. Open any train for the full halt-by-halt chart schedule and set a free alert before the first chart drops.",
    howChartingWorks:
      "Most Shatabdi Express trains depart in the morning, so the first chart is usually prepared the previous evening around 20:00–21:00 IST. The final chart closes 30–45 minutes before departure.",
  },
  {
    id: "garib-rath",
    catalogType: "garib-rath",
    slug: "garib-rath",
    name: "Garib Rath Express",
    shortName: "Garib Rath",
    title: "Garib Rath Chart Preparation Time",
    description:
      "Garib Rath Express chart preparation time by train number — 1st & 2nd IRCTC reservation chart timings station by station.",
    keywords: [
      "garib rath chart preparation time",
      "garibrath chart preparation time",
      "garib rath chart time",
    ],
    intro:
      "Find Garib Rath chart preparation time for every listed service, then open the train page for origin and intermediate station chart timings.",
    howChartingWorks:
      "Garib Rath first charts follow the standard IRCTC window of roughly 8 hours before origin departure (previous evening for morning starts). Final charts close about 30–45 minutes before departure.",
  },
  {
    id: "vande-bharat",
    catalogType: "vande-bharat",
    slug: "vande-bharat",
    name: "Vande Bharat Express",
    shortName: "Vande Bharat",
    title: "Vande Bharat Chart Preparation Time",
    description:
      "Vande Bharat Express chart preparation time for every rake — station-wise 1st & 2nd IRCTC chart timings, boarding halts, and post-chart vacancy windows.",
    keywords: [
      "vande bharat chart preparation time",
      "vande bharat chart time",
      "vande bharat chart preparation",
    ],
    intro:
      "Browse Vande Bharat chart preparation time for each corridor. Every row links to the live station chart table for that train number.",
    howChartingWorks:
      "Vande Bharat trains follow IRCTC dual-charting: first chart ~8 hours before departure (or previous evening for morning starts), second chart 30–45 minutes before departure — with current booking often open until closer to departure on select rakes.",
  },
] as const;

const FAMILY_BY_SLUG = new Map(
  CHART_TIMES_FAMILIES.map((f) => [f.slug, f] as const),
);

const FAMILY_BY_TRAIN = (() => {
  const map = new Map<string, ChartTimesFamilyConfig>();
  for (const family of CHART_TIMES_FAMILIES) {
    for (const train of getTrains(family.catalogType)) {
      map.set(train.trainNumber, family);
    }
  }
  return map;
})();

export function getChartTimesFamilyBySlug(
  slug: string,
): ChartTimesFamilyConfig | null {
  return FAMILY_BY_SLUG.get(slug) ?? null;
}

export function getChartTimesFamilyForTrain(
  trainNumber: string,
): ChartTimesFamilyConfig | null {
  return FAMILY_BY_TRAIN.get(String(trainNumber || "").trim()) ?? null;
}

export function listChartTimesFamilySlugs(): string[] {
  return CHART_TIMES_FAMILIES.map((f) => f.slug);
}

export type ChartTimesFamilyRow = {
  train: TrainEntry;
  originChartOne: string | null;
  originChartTwo: string | null;
  originStationName: string;
};

/** Build the hub table rows for one family, preferring cached origin chart times. */
export function listChartTimesFamilyRows(
  family: ChartTimesFamilyConfig,
): ChartTimesFamilyRow[] {
  return getTrains(family.catalogType).map((train) => {
    const originCode = train.originStation.code;
    const cached = getCachedChartTimeStation(train.trainNumber, originCode);
    return {
      train,
      originChartOne: cached?.chartTimeLocal
        ? formatClock12h(cached.chartTimeLocal)
        : null,
      originChartTwo: cached?.chartTwoTimeLocal
        ? formatClock12h(cached.chartTwoTimeLocal)
        : null,
      originStationName:
        cached?.stationName || train.originStation.name || originCode,
    };
  });
}

/** Sibling trains in the same family (excluding self), for internal linking. */
export function listRelatedChartTimesTrains(
  trainNumber: string,
  limit = 8,
): TrainEntry[] {
  const family = getChartTimesFamilyForTrain(trainNumber);
  if (!family) return [];
  return getTrains(family.catalogType)
    .filter((t) => t.trainNumber !== trainNumber)
    .slice(0, limit);
}
