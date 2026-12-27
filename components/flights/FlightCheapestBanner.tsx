"use client";

import { useEffect, useRef } from "react";
import { Plane } from "lucide-react";
import moment from "moment";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { fillTemplate } from "@/lib/home/fill-template";
import {
  flightOfferAnalyticsProperties,
  type CheapestFlightOffer,
} from "@/lib/flights";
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

function formatOfferDate(ymd: string): string {
  const date = moment(ymd, "YYYY-MM-DD", true);
  return date.isValid() ? date.format("Do MMM YYYY") : ymd;
}

export function FlightCheapestBanner({
  offer,
  copy,
  onClick,
}: FlightCheapestBannerProps) {
  const flights = offer.flightNumbers.join(", ");
  const fare = `₹${offer.fare.toLocaleString("en-IN")}`;
  const times = `${offer.departureTime} → ${offer.arrivalTime}`;
  const meta = `${offer.fromIata} → ${offer.toIata} · ${offer.duration} · ${stopLabel(offer.stops, copy)} · ${formatOfferDate(offer.date)}`;
  const impressionKey = `${offer.fromIata}-${offer.toIata}-${offer.date}-${flights}-${offer.fare}`;
  const trackedImpressionKey = useRef<string | null>(null);

  useEffect(() => {
    if (trackedImpressionKey.current === impressionKey) return;
    trackedImpressionKey.current = impressionKey;
    trackAnalyticsEvent({
      name: "flight_cheapest_banner_shown",
      properties: flightOfferAnalyticsProperties(offer),
    });
  }, [impressionKey, offer]);

  return (
    <div className="shadow-xs mb-4 flex w-full flex-col gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="flex items-start gap-2 sm:gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 sm:h-9 sm:w-9">
          <Plane className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span className="text-[10px] font-bold uppercase tracking-wide text-sky-700">
              {copy.bannerTitle}
            </span>
            <span className="shrink-0 text-base font-extrabold text-slate-900 sm:text-lg">
              {fare}
            </span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-slate-900">
              {offer.carrier} {flights}
            </span>
            <span className="text-sm font-semibold text-slate-800">
              {times}
            </span>
          </span>
          <span className="mt-0.5 block text-xs leading-snug text-slate-600">
            {meta}
          </span>
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          trackAnalyticsEvent({
            name: "flight_cheapest_banner_book_clicked",
            properties: flightOfferAnalyticsProperties(offer),
          });
          onClick();
        }}
        className="inline-flex min-h-[38px] w-full shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 sm:ml-auto sm:w-auto sm:px-4 sm:text-sm"
      >
        {copy.requestBooking}
      </button>
    </div>
  );
}
