export type StationPoint = {
  code: string;
  name: string;
};

export type TrainEntry = {
  trainNumber: string;
  trainName: string;
  trainType?: string;
  originStation: StationPoint;
  departureTime: string;
  destinationStation: StationPoint;
  arrivalTime: string;
  duration: string;
  distance: string;
  halts: number;
  classes: string[];
  slug: string;
  chartTimesUrl: string;
  foodMenuSlug?: string | null;
  foodMenuUrl?: string | null;
  trainDetailUrl: string;
};

export type TrainCatalogType =
  "vande-bharat" | "shatabdi" | "rajdhani" | "garib-rath";

/** Client-safe search URL builder. Keep this module free of Node filesystem imports. */
export function buildSearchUrl(train: {
  originStation: { code: string; name?: string };
  destinationStation: { code: string; name?: string };
}): string {
  const params = new URLSearchParams({
    from: train.originStation.code.trim().toUpperCase(),
    to: train.destinationStation.code.trim().toUpperCase(),
  });
  if (train.originStation.name)
    params.set("fromName", train.originStation.name.trim());
  if (train.destinationStation.name)
    params.set("toName", train.destinationStation.name.trim());
  return `/?${params.toString()}`;
}
