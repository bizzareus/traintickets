export type ChartVacancyQuery = {
  trainNo: string | null;
  date: string | null;
  from: string | null;
  to: string | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRAIN_RE = /^\d{4,5}$/;
const STATION_RE = /^[A-Z]{2,5}$/;

function firstParam(
  params: URLSearchParams | { get(name: string): string | null },
  names: string[],
): string {
  for (const name of names) {
    const value = params.get(name)?.trim();
    if (value) return value;
  }
  return "";
}

function normalizeTrainNo(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  return TRAIN_RE.test(digits) ? digits : null;
}

function normalizeStation(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return STATION_RE.test(code) ? code : null;
}

function normalizeDate(raw: string): string | null {
  const date = raw.trim().slice(0, 10);
  return DATE_RE.test(date) ? date : null;
}

export function parseChartVacancyQuery(
  params: URLSearchParams | { get(name: string): string | null },
): ChartVacancyQuery {
  return {
    trainNo: normalizeTrainNo(
      firstParam(params, ["trainNo", "train", "trainNumber"]),
    ),
    date: normalizeDate(firstParam(params, ["date", "journeyDate"])),
    from: normalizeStation(
      firstParam(params, ["from", "boarding", "station", "fromStationCode"]),
    ),
    to: normalizeStation(
      firstParam(params, ["to", "destination", "toStationCode"]),
    ),
  };
}

export function canAutoLoadChartVacancy(query: ChartVacancyQuery): boolean {
  return Boolean(query.trainNo && query.date && query.from);
}

/** Keep a deep-linked station while the schedule is unavailable; drop it if the loaded schedule has no halt. */
export function resolveChartVacancyStation<
  T extends { stationCode: string; stationName: string },
>(
  code: string | null,
  stations: T[] | null,
): T | { stationCode: string; stationName: string } | null {
  if (!code) return null;
  const match = stations?.find((station) => station.stationCode === code);
  if (match) return match;
  return stations ? null : { stationCode: code, stationName: code };
}

/** Negative day offset so a deep-linked past date stays visible in the picker. */
export function chartVacancyMinOffsetDays(
  ymd: string | null,
  todayYmd: string,
): number {
  if (!ymd || ymd >= todayYmd) return 0;
  const dayMs = 86_400_000;
  return -Math.round(
    (Date.parse(`${todayYmd}T00:00:00Z`) - Date.parse(`${ymd}T00:00:00Z`)) /
      dayMs,
  );
}
