"use client";

import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "@/lib/api";
import { fetchAdminFlightLeads, type FlightBookingLead } from "@/lib/flights";

export default function AdminFlightLeadsPage() {
  const [leads, setLeads] = useState<FlightBookingLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const applyLeads = useCallback(async () => {
    setError("");
    try {
      setLeads(await fetchAdminFlightLeads());
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load flight leads."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAdminFlightLeads()
      .then((next) => {
        if (active) setLeads(next);
      })
      .catch((err) => {
        if (active) {
          setError(getApiErrorMessage(err, "Failed to load flight leads."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Flight leads</h1>
          <p className="mt-1 text-sm text-slate-500">
            Callback requests from passengers who asked us to book a quoted
            flight. Call the mobile number to complete the booking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void applyLeads();
          }}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
          <p className="text-sm">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white">
          <p className="text-sm text-slate-500">Loading flight leads…</p>
        </div>
      ) : !error && leads.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
          No flight leads yet. They appear here when a passenger submits a
          mobile number for a quoted fare.
        </div>
      ) : !error ? (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/50">
                <tr>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Mobile
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Route
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Date
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Fare
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Flight
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Submitted
                  </th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="px-6 py-4 font-medium text-slate-900">
                      <a
                        href={`tel:${lead.mobile}`}
                        className="text-indigo-600 hover:underline"
                      >
                        {lead.mobile}
                      </a>
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      {lead.originAirportIata} → {lead.destinationAirportIata}
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      {lead.travelDate}
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      ₹{lead.quotedFare}
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      {lead.airline} {lead.flightNumbers.join(", ")}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(lead.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
