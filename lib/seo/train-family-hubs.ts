import type { FaqItem } from "@/components/seo/FaqSection";
import { listChartTimesIndex } from "@/lib/chartTimes";
import { buildTrainSlug } from "@/lib/trainSlug";

export type TrainFamilyHub = {
  slug: string;
  name: string;
  title: string;
  description: string;
  intro: string;
  pattern: RegExp;
  faqs: ReadonlyArray<FaqItem>;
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
    faqs: [
      {
        question: "What coach classes are on Humsafar Express trains?",
        answer:
          "Humsafar Express trains primarily operate with AC 3-Tier (3A) LHB coaches equipped with GPS passenger displays, tea/coffee vending machines, and CCTV, with some rakes also including Sleeper (SL) coaches.",
      },
      {
        question:
          "When is the reservation chart prepared for Humsafar Express?",
        answer:
          "The first IRCTC reservation chart is prepared roughly 8 hours before origin departure (or at 21:00 IST the prior evening for trains departing before 14:00), and the second chart closes 30–60 minutes before departure.",
      },
      {
        question: "Are meals included in Humsafar Express ticket fares?",
        answer:
          "No, catering charges are not bundled into Humsafar Express fares. Passengers can buy meals from onboard catering or authorized IRCTC e-catering vendors at standard Mail/Express tariffs.",
      },
    ],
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
    faqs: [
      {
        question: "How is Duronto Express different from Rajdhani Express?",
        answer:
          "Duronto Express trains connect major metro pairs with minimal commercial halts (mostly technical stops), whereas Rajdhani Express trains link New Delhi to state capitals. Duronto also offers Sleeper (SL) alongside 1A, 2A, and 3A classes on many rakes.",
      },
      {
        question: "Is food included in Duronto Express fares?",
        answer:
          "Catering is included on AC classes (1A, 2A, 3A) of most Duronto Express trains unless opted out, while Sleeper (SL) passengers follow standard zone-based IRCTC catering charges.",
      },
      {
        question: "When does Duronto Express current booking open?",
        answer:
          "Current Availability (CURR_AVBL) opens after first chart preparation — roughly 8 hours before origin departure (or 21:00 IST the prior night for trains leaving before 14:00) — and remains open until ~30 minutes before departure.",
      },
    ],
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
    faqs: [
      {
        question: "What classes are available on Tejas Express trains?",
        answer:
          "Day Tejas Express trains offer AC Chair Car (CC) and Executive Chair Car (EC) with automatic doors, bio-vacuum toilets, and personalised infotainment screens; Tejas Rajdhani rakes run with 1A, 2A, and 3A sleeper coaches.",
      },
      {
        question: "When does Tatkal booking open for Tejas Express?",
        answer:
          "Tatkal booking for AC classes on Tejas Express opens at 10:00 AM IST one day prior to the train's departure date from its originating station. Standard Advance Reservation Period (ARP) is 60 days.",
      },
      {
        question: "When is the reservation chart finalized for Tejas Express?",
        answer:
          "For morning Tejas departures before 14:00, the first reservation chart is normally prepared at 21:00 IST the previous evening; for later departures it is prepared ~8 hours before origin departure.",
      },
    ],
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
    faqs: [
      {
        question: "What coaches and classes does Amrit Bharat Express have?",
        answer:
          "Amrit Bharat Express trains are non-AC push-pull superfast trains (up to 130 km/h) with Second Sitting (2S) and Sleeper (SL) LHB coaches, cushioned luggage racks, and semi-permanent jerk-free couplers.",
      },
      {
        question: "Does Amrit Bharat Express have RAC or Tatkal quota?",
        answer:
          "Amrit Bharat Express trains operate without an RAC list (tickets are either Confirmed or Waiting List from the start of the 60-day ARP) and generally do not offer Tatkal or Premium Tatkal quotas.",
      },
      {
        question:
          "When is the Amrit Bharat Express reservation chart prepared?",
        answer:
          "The first chart is prepared about 8 hours before origin departure (or 21:00 IST the prior evening for departures before 14:00), and the second chart closes 30–60 minutes before departure.",
      },
    ],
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
