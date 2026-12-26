"use client";

import { fillTemplate } from "@/lib/home/fill-template";
import type { CheapestFlightOffer } from "@/lib/flights";
import type { HomeFlightCopy } from "@/lib/home/home-landing-types";

type FlightCheapestBannerProps = {
  offer: CheapestFlightOffer;
  copy: HomeFlightCopy;
  onClick: () => void;
};

function stopLabel(stops: number, copy: HomeFlightCopy): string {
  if (stops <= 0) return copy.nonstop;
  if (stops === 1) return copy.oneStop;
  return fillTemplate(copy.stopsMany, { count: stops });
}

export function FlightCheapestBanner({
  offer,
  copy,
  onClick,
}: FlightCheapestBannerProps) {
  const flights = offer.flightNumbers.join(", ");
  return (
    <div className="shadow-xs mb-4 flex w-full flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-sky-700">
          {copy.bannerTitle}
        </span>
        <span className="mt-0.5 block text-sm font-semibold text-slate-900">
          {offer.carrier} {flights}
        </span>
        <span className="mt-0.5 block text-xs text-slate-600">
          {offer.fromIata} {offer.departureTime} → {offer.toIata}{" "}
          {offer.arrivalTime} · {offer.duration} ·{" "}
          {stopLabel(offer.stops, copy)} · {offer.date}
        </span>
      </span>
      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
        <span className="text-lg font-extrabold text-slate-900">
          ₹{offer.fare.toLocaleString("en-IN")}
        </span>
        <button
          type="button"
          onClick={onClick}
          className="inline-flex min-h-[38px] shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 sm:px-4 sm:text-sm"
        >
          {copy.requestBooking}
        </button>
      </div>
    </div>
  );
}
