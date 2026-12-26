import { adminPasswordHeaders } from "@/lib/admin";
import { apiClient } from "@/lib/api";

export type FlightLeadQuote = {
  originAirportIata: string;
  destinationAirportIata: string;
  travelDate: string;
  quotedFare: number;
  airline: string;
  flightNumbers: string[];
};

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
