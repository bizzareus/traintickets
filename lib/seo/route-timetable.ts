import fs from "node:fs";
import path from "node:path";
import { CHART_TIMES_DIR } from "@/lib/chartTimes";
import {
  STATIONS,
  listCuratedRouteSlugs,
  type Station,
} from "@/lib/seo/routes-db";

export type RouteTrain = {
  number: string;
  name: string;
  from: {
    stationCode: string;
    stationName: string;
    departureTime?: string | null;
    day?: number | null;
  };
  to: {
    stationCode: string;
    stationName: string;
    arrivalTime?: string | null;
    day?: number | null;
  };
  distanceKm: number | null;
  via: string[];
  durationMinutes: number;
};

/** Publish a corridor once this many timetable trains serve it, plus every curated route. */
export const MIN_CORRIDOR_TRAINS = 5;

const CITY_STATIONS: Record<string, string[]> = {
  delhi: ["NDLS", "NZM", "ANVT", "DLI", "DEE"],
  mumbai: ["MMCT", "CSMT", "LTT", "BDTS", "DR"],
  patna: ["PNBE", "RJPB"],
  kolkata: ["HWH", "SDAH", "KOAA"],
  bengaluru: ["SBC", "BNC", "YPR", "SMVB"],
  varanasi: ["BSB", "BNRS", "DDU"],
  lucknow: ["LJN", "LKO"],
  hyderabad: ["SC", "HYB", "KCG"],
  surat: ["ST", "UDN"],
  amritsar: ["ASR"],
  chandigarh: ["CDG"],
  kanpur: ["CNB"],
  jaipur: ["JP"],
  ahmedabad: ["ADI"],
  pune: ["PUNE"],
  agra: ["AGC", "AF"],
  gwalior: ["GWL"],
  bhopal: ["BPL"],
  prayagraj: ["PRYJ", "ALY", "ALD"],
  kota: ["KOTA"],
  ajmer: ["AII"],
  vadodara: ["BRC"],
  nashik: ["NK"],
  mysuru: ["MYS"],
  ernakulam: ["ERS"],
  vijayawada: ["BZA"],
  visakhapatnam: ["VSKP"],
  bhubaneswar: ["BBS"],
  coimbatore: ["CBE"],
  madurai: ["MDU"],
  dehradun: ["DDN"],
  haridwar: ["HW"],
  jodhpur: ["JU"],
  nagpur: ["NGP"],
  jabalpur: ["JBP"],
  mangaluru: ["MAQ", "MAJN"],
  goa: ["MAO"],
  siliguri: ["NJP"],
  ranchi: ["RNC"],
  indore: ["INDB"],
  trivandrum: ["TVC"],
  guwahati: ["GHY"],
  udaipur: ["UDZ"],
  darbhanga: ["DBG"],
  chennai: ["MAS"],
};

type CityHit = {
  slug: string;
  stationCode: string;
  stationName: string;
  departureTime: string | null;
  arrivalTime: string | null;
  day: number | null;
  distance: number | null;
};

type TimetableTrain = {
  number: string;
  name: string;
  hits: CityHit[];
};

export type IndexedRoute = {
  slug: string;
  origin: Station;
  destination: Station;
  originCity: string;
  destinationCity: string;
  trainCount: number;
};

const CODE_TO_CITY = new Map<string, string>();
for (const station of STATIONS) {
  const codes = CITY_STATIONS[station.slug] ?? [station.code];
  for (const code of codes) {
    if (!CODE_TO_CITY.has(code)) CODE_TO_CITY.set(code, station.slug);
  }
}

const STATION_BY_SLUG = new Map(
  STATIONS.map((station) => [station.slug, station]),
);
const CURATED_SLUGS = new Set(listCuratedRouteSlugs());

let corridorTrains: Map<string, RouteTrain[]> | null = null;
let indexedRoutes: IndexedRoute[] | null = null;

function cityLabel(slug: string): string {
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

function clockMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function asClock(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asDistance(value: unknown): number | null {
  const distance = Number(value);
  return Number.isFinite(distance) ? distance : null;
}

function loadTrains(): TimetableTrain[] {
  let files: string[] = [];
  try {
    files = fs
      .readdirSync(CHART_TIMES_DIR)
      .filter((file) => file.endsWith("-chart-times.json"));
  } catch {
    return [];
  }

  const trains: TimetableTrain[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    let data: {
      trainNumber?: string;
      trainName?: string;
      stations?: Array<Record<string, unknown>>;
    };
    try {
      data = JSON.parse(
        fs.readFileSync(path.join(CHART_TIMES_DIR, file), "utf8"),
      ) as typeof data;
    } catch {
      continue;
    }
    const number = String(data.trainNumber ?? "").trim();
    if (!/^[1-9]\d+$/.test(number) || seen.has(number)) continue;
    const stations = data.stations;
    if (!stations?.length || !data.trainName) continue;

    const hits: CityHit[] = [];
    for (const station of stations) {
      const code = String(station.stationCode ?? "").toUpperCase();
      const slug = CODE_TO_CITY.get(code);
      if (!slug || hits[hits.length - 1]?.slug === slug) continue;
      hits.push({
        slug,
        stationCode: code,
        stationName: String(station.stationName ?? code),
        departureTime: asClock(station.departureTime),
        arrivalTime: asClock(station.arrivalTime),
        day: typeof station.day === "number" ? station.day : null,
        distance: asDistance(station.distance),
      });
    }
    if (hits.length < 2) continue;
    seen.add(number);
    trains.push({ number, name: data.trainName, hits });
  }
  return trains;
}

function toRouteTrain(
  train: TimetableTrain,
  from: CityHit,
  to: CityHit,
  via: string[],
): RouteTrain | null {
  const departMinutes = clockMinutes(from.departureTime);
  const arriveClock = to.arrivalTime ?? to.departureTime;
  const arriveMinutes = clockMinutes(arriveClock);
  if (departMinutes == null || arriveMinutes == null || !from.departureTime) {
    return null;
  }
  const durationMinutes =
    ((to.day ?? 1) - (from.day ?? 1)) * 1440 + arriveMinutes - departMinutes;
  if (durationMinutes <= 0) return null;

  const distanceKm =
    from.distance != null && to.distance != null
      ? Math.round(to.distance - from.distance)
      : null;

  return {
    number: train.number,
    name: train.name,
    from: {
      stationCode: from.stationCode,
      stationName: from.stationName,
      departureTime: from.departureTime,
      day: from.day,
    },
    to: {
      stationCode: to.stationCode,
      stationName: to.stationName,
      arrivalTime: arriveClock,
      day: to.day,
    },
    distanceKm: distanceKm != null && distanceKm > 0 ? distanceKm : null,
    via,
    durationMinutes,
  };
}

function ensureCorridors(): Map<string, RouteTrain[]> {
  if (corridorTrains) return corridorTrains;
  const corridors = new Map<string, RouteTrain[]>();
  for (const train of loadTrains()) {
    const { hits } = train;
    for (let origin = 0; origin < hits.length - 1; origin++) {
      const seenDest = new Set<string>();
      for (let dest = origin + 1; dest < hits.length; dest++) {
        const destSlug = hits[dest].slug;
        if (destSlug === hits[origin].slug || seenDest.has(destSlug)) continue;
        seenDest.add(destSlug);
        const row = toRouteTrain(
          train,
          hits[origin],
          hits[dest],
          hits
            .slice(origin + 1, dest)
            .map((hit) => hit.stationName)
            .slice(0, 4),
        );
        if (!row) continue;
        const slug = `${hits[origin].slug}-to-${destSlug}`;
        const bucket = corridors.get(slug);
        if (bucket) bucket.push(row);
        else corridors.set(slug, [row]);
      }
    }
  }
  for (const rows of corridors.values()) {
    rows.sort((a, b) => {
      const depart =
        (clockMinutes(a.from.departureTime) ?? 0) -
        (clockMinutes(b.from.departureTime) ?? 0);
      if (depart !== 0) return depart;
      return a.number < b.number ? -1 : a.number > b.number ? 1 : 0;
    });
  }
  corridorTrains = corridors;
  return corridors;
}

export function listCorridorTrains(
  originSlug: string,
  destSlug: string,
): RouteTrain[] {
  return ensureCorridors().get(`${originSlug}-to-${destSlug}`) ?? [];
}

function isPublishedSlug(slug: string, count: number): boolean {
  return count > 0 && (CURATED_SLUGS.has(slug) || count >= MIN_CORRIDOR_TRAINS);
}

export function listIndexedRoutes(): IndexedRoute[] {
  if (indexedRoutes) return indexedRoutes;
  const corridors = ensureCorridors();
  const curatedOrder = listCuratedRouteSlugs();
  const extras = [...corridors.keys()]
    .filter((slug) => !CURATED_SLUGS.has(slug))
    .sort();
  const routes: IndexedRoute[] = [];
  for (const slug of [...curatedOrder, ...extras]) {
    const trains = corridors.get(slug);
    const count = trains?.length ?? 0;
    if (!isPublishedSlug(slug, count)) continue;
    const splitAt = slug.indexOf("-to-");
    if (splitAt < 0) continue;
    const origin = STATION_BY_SLUG.get(slug.slice(0, splitAt));
    const destination = STATION_BY_SLUG.get(slug.slice(splitAt + 4));
    if (!origin || !destination) continue;
    routes.push({
      slug,
      origin,
      destination,
      originCity: cityLabel(origin.slug),
      destinationCity: cityLabel(destination.slug),
      trainCount: count,
    });
  }
  indexedRoutes = routes;
  return routes;
}

export function getIndexedRoute(
  originSlug: string,
  destSlug: string,
): IndexedRoute | null {
  return (
    listIndexedRoutes().find(
      (route) =>
        route.origin.slug === originSlug && route.destination.slug === destSlug,
    ) ?? null
  );
}
