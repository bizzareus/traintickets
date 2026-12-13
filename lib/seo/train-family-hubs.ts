import { listChartTimesIndex } from "@/lib/chartTimes";
import { buildTrainSlug } from "@/lib/trainSlug";

export type TrainFamilyHub = {
  slug: string;
  name: string;
  title: string;
  description: string;
  intro: string;
  pattern: RegExp;
};

export const TRAIN_FAMILY_HUBS: readonly TrainFamilyHub[] = [
  {
    slug: "humsafar",
    name: "Humsafar Express",
    title: "Humsafar Express: Routes & Chart Times",
    description:
      "Humsafar Express train list with routes, timings, chart preparation pages, and confirmed-berth search for every rake in the timetable.",
    intro:
      "Humsafar Express trains are fully air-conditioned 3-tier services with modern LHB coaches. This list is built from committed Indian Railways timetables, with a chart-time page and a confirmed-ticket search for each rake.",
    pattern: /\bhumsafar\b/i,
  },
  {
    slug: "duronto",
    name: "Duronto Express",
    title: "Duronto Express: Routes & Chart Times",
    description:
      "Duronto Express train list with non-stop or limited-halt routes, timetables, IRCTC chart preparation times, and confirmed seat search for every rake.",
    intro:
      "Duronto Express trains are end-to-end services with few commercial halts. Open a train for its timetable and reservation chart times, or search confirmed berths when the direct quota is waitlisted.",
    pattern: /\bduronto\b/i,
  },
  {
    slug: "tejas",
    name: "Tejas Express",
    title: "Tejas Express: Routes & Chart Times",
    description:
      "Tejas Express train list with routes, timetables, IRCTC chart preparation times, and confirmed seat search on every active day-express corridor.",
    intro:
      "Tejas Express trains are premium day services. Each row links to the train timetable, station chart times, and a confirmed-berth search for that origin and destination.",
    pattern: /\btejas\b/i,
  },
  {
    slug: "amrit-bharat",
    name: "Amrit Bharat Express",
    title: "Amrit Bharat: Routes & Chart Times",
    description:
      "Amrit Bharat Express train list with routes, timetables, IRCTC chart preparation times, and confirmed berth search across push-pull sleeper services.",
    intro:
      "Amrit Bharat Express trains are push-pull non-AC and sleeper services on long-distance corridors. Use the chart-time link to see when the reservation chart is prepared for each rake.",
    pattern: /amrit\s*bharat/i,
  },
] as const;

export type TrainFamilySlug = (typeof TRAIN_FAMILY_HUBS)[number]["slug"];

export type TrainFamilyRow = {
  trainNumber: string;
  trainName: string;
  origin: string;
  destination: string;
  trainUrl: string;
  chartUrl: string;
  confirmedUrl: string;
};

const HUB_BY_SLUG = new Map(TRAIN_FAMILY_HUBS.map((hub) => [hub.slug, hub]));

export function getTrainFamilyHub(slug: string): TrainFamilyHub | undefined {
  return HUB_BY_SLUG.get(slug);
}

/** Scheduled (non-special) rakes whose committed timetable name matches the family. */
export function listTrainFamilyRows(slug: string): TrainFamilyRow[] {
  const hub = getTrainFamilyHub(slug);
  if (!hub) return [];

  return listChartTimesIndex()
    .filter(
      (train) =>
        hub.pattern.test(train.trainName) &&
        !String(train.trainNumber).startsWith("0"),
    )
    .map((train) => {
      const trainSlug = buildTrainSlug(train.trainNumber, train.trainName);
      return {
        trainNumber: train.trainNumber,
        trainName: train.trainName,
        origin: train.originStation,
        destination: train.destinationStation,
        trainUrl: `/trains/${trainSlug}`,
        chartUrl: `/chart-times/${train.slug}`,
        confirmedUrl: `/train/confirmed_tickets/${trainSlug}`,
      };
    });
}
