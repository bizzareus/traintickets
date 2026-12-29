import { adminPasswordHeaders } from "@/lib/admin";
import { apiClient } from "@/lib/api";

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

export type FlightLeadQuote = {
  originAirportIata: string;
  destinationAirportIata: string;
  travelDate: string;
  quotedFare: number;
  airline: string;
  flightNumbers: string[];
};

export function flightOfferAnalyticsProperties(
  offer: CheapestFlightOffer | FlightLeadQuote,
) {
  if ("fromIata" in offer) {
    return {
      from_iata: offer.fromIata,
      to_iata: offer.toIata,
      travel_date: offer.date,
      fare: offer.fare,
      carrier: offer.carrier,
      flight_numbers: offer.flightNumbers,
      stops: offer.stops,
    };
  }
  return {
    from_iata: offer.originAirportIata,
    to_iata: offer.destinationAirportIata,
    travel_date: offer.travelDate,
    fare: offer.quotedFare,
    carrier: offer.airline,
    flight_numbers: offer.flightNumbers,
  };
}

/**
 * Insert the flight banner after this many train cards. The slot stays in the
 * middle third of the list, with `random` choosing the exact offset.
 */
export function flightBannerInsertIndex(
  trainCount: number,
  random: () => number = Math.random,
): number {
  if (trainCount <= 1) return trainCount;
  const min = Math.max(1, Math.floor(trainCount / 3));
  const max = Math.min(trainCount - 1, Math.ceil((trainCount * 2) / 3));
  const t = Math.min(1, Math.max(0, random()));
  return min + Math.round(t * (max - min));
}

function isCheapestFlightOffer(value: unknown): value is CheapestFlightOffer {
  if (!value || typeof value !== "object") return false;
  const offer = value as CheapestFlightOffer;
  return (
    typeof offer.fromIata === "string" &&
    typeof offer.toIata === "string" &&
    typeof offer.date === "string" &&
    typeof offer.fare === "number" &&
    typeof offer.carrier === "string" &&
    Array.isArray(offer.flightNumbers) &&
    typeof offer.departureTime === "string" &&
    typeof offer.arrivalTime === "string" &&
    typeof offer.duration === "string" &&
    typeof offer.stops === "number"
  );
}

/** Cheapest matching flight for the searched stations and date, or null. */
export async function fetchCheapestFlight(
  from: string,
  to: string,
  date: string,
): Promise<CheapestFlightOffer | null> {
  try {
    const { data } = await apiClient.get<{ offer: unknown }>(
      "/api/flights/cheapest",
      { params: { from, to, date }, timeout: 45_000 },
    );
    return isCheapestFlightOffer(data.offer) ? data.offer : null;
  } catch {
    return null;
  }
}

export type FlightBookingLead = FlightLeadQuote & {
  id: string;
  mobile: string;
  createdAt: string;
};

export async function submitFlightLead(
  mobile: string,
  quote: FlightLeadQuote,
): Promise<{ ok: true; id: string }> {
  const { data } = await apiClient.post<{ ok: true; id: string }>(
    "/api/flights/leads",
    { mobile, ...quote },
  );
  return data;
}

export async function fetchAdminFlightLeads(): Promise<FlightBookingLead[]> {
  const { data } = await apiClient.get<{ leads: FlightBookingLead[] }>(
    "/api/admin/flight-leads",
    { headers: adminPasswordHeaders() },
  );
  return data.leads ?? [];
}
