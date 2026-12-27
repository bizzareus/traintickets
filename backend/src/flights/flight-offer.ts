export type CheapestFlightOffer = {
  fromIata: string;
  toIata: string;
  date: string;
  fare: number;
  carrier: string;
  operatedBy: string | null;
  flightNumbers: string[];
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
};

export type CheapestFlightResponse = {
  offer: CheapestFlightOffer | null;
};

const MONTHS: Record<string, string> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** `Wed-30Dec2026` or `YYYY-MM-DD` → `YYYY-MM-DD`. */
export function isoDateFromDeparture(value: unknown): string | null {
  const raw = asString(value);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const match = raw.match(/(\d{1,2})([A-Za-z]{3})(\d{4})$/);
  if (!match) return null;
  const month =
    MONTHS[match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${month}-${match[1].padStart(2, '0')}`;
}

function fareAmount(fare: JsonRecord | null): number | null {
  if (!fare) return null;
  const marked = asFiniteNumber(fare.TotalFareWithOutMarkUp);
  if (marked !== null) return Math.round(marked);
  const paxFares = Array.isArray(fare.PaxFares) ? fare.PaxFares : [];
  const first = asRecord(paxFares[0]);
  const fallback = first ? asFiniteNumber(first.TotalFare) : null;
  return fallback === null ? null : Math.round(fallback);
}

function flightNumbers(segment: JsonRecord, legs: JsonRecord[]): string[] {
  const fromLegs = legs
    .map(
      (leg) =>
        `${asString(leg.CarrierCode) ?? ''}${asString(leg.FlightNumber) ?? ''}`,
    )
    .filter(Boolean);
  if (fromLegs.length) return fromLegs;
  const raw = asString(segment.FlightNumbers);
  return raw ? [raw] : [];
}

function offerFromSegment(
  segment: JsonRecord,
  origin: string,
  destination: string,
  date: string,
): CheapestFlightOffer | null {
  const bonds = Array.isArray(segment.Bonds) ? segment.Bonds : [];
  const bond = asRecord(bonds[0]);
  const legs = (Array.isArray(bond?.Legs) ? bond.Legs : [])
    .map(asRecord)
    .filter((leg): leg is JsonRecord => leg !== null);
  if (!bond || legs.length === 0) return null;

  const first = legs[0];
  const last = legs[legs.length - 1];
  if (asString(first.Origin) !== origin) return null;
  if (asString(last.Destination) !== destination) return null;
  if (isoDateFromDeparture(first.DepartureDate) !== date) return null;

  const fare = fareAmount(asRecord(segment.Fare));
  const carrier = asString(first.FlightName);
  const departureTime = asString(first.DepartureTime);
  const arrivalTime = asString(last.ArrivalTime);
  const duration = asString(bond.JourneyTime);
  const numbers = flightNumbers(segment, legs);
  if (
    fare === null ||
    !carrier ||
    !departureTime ||
    !arrivalTime ||
    !duration ||
    numbers.length === 0
  ) {
    return null;
  }

  const operatedBy = asString(first.OperatedBy);
  return {
    fromIata: origin,
    toIata: destination,
    date,
    fare,
    carrier,
    operatedBy: operatedBy && operatedBy !== carrier ? operatedBy : null,
    flightNumbers: numbers,
    departureTime,
    arrivalTime,
    duration,
    stops: legs.length - 1,
  };
}

export type CheapestOfferParseReason =
  | 'ok'
  | 'invalid_envelope'
  | 'invalid_content'
  | 'no_journeys'
  | 'no_matching_itinerary';

export type CheapestOfferParseResult = {
  offer: CheapestFlightOffer | null;
  matchingCount: number;
  reason: CheapestOfferParseReason;
};

/** Parse a trip-management search envelope and keep the cheapest matching itinerary. */
export function parseCheapestOffer(
  payload: unknown,
  origin: string,
  destination: string,
  date: string,
): CheapestFlightOffer | null {
  return parseCheapestOfferResult(payload, origin, destination, date).offer;
}

export function parseCheapestOfferResult(
  payload: unknown,
  origin: string,
  destination: string,
  date: string,
): CheapestOfferParseResult {
  const envelope = asRecord(payload);
  if (
    !envelope ||
    envelope.status !== 'OK' ||
    typeof envelope.content !== 'string'
  ) {
    return { offer: null, matchingCount: 0, reason: 'invalid_envelope' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(envelope.content);
  } catch {
    return { offer: null, matchingCount: 0, reason: 'invalid_content' };
  }

  const journeys = asRecord(parsed)?.Journeys;
  if (!Array.isArray(journeys)) {
    return { offer: null, matchingCount: 0, reason: 'no_journeys' };
  }

  let cheapest: CheapestFlightOffer | null = null;
  let matchingCount = 0;
  for (const journey of journeys) {
    const segments = asRecord(journey)?.Segments;
    if (!Array.isArray(segments)) continue;
    for (const raw of segments) {
      const segment = asRecord(raw);
      if (!segment) continue;
      const offer = offerFromSegment(segment, origin, destination, date);
      if (!offer) continue;
      matchingCount += 1;
      if (!cheapest || offer.fare < cheapest.fare) cheapest = offer;
    }
  }
  return cheapest
    ? { offer: cheapest, matchingCount, reason: 'ok' }
    : { offer: null, matchingCount: 0, reason: 'no_matching_itinerary' };
}
