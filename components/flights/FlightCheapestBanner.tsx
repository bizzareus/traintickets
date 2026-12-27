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
    <div className="shadow-xs mb-4 flex w-full items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
        <Plane className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <span className="text-[10px] font-bold uppercase leading-none tracking-wide text-sky-700">
            {copy.bannerTitle}
          </span>
          <span className="shrink-0 text-lg font-extrabold leading-none text-slate-900">
            ₹{offer.fare.toLocaleString("en-IN")}
          </span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 truncate pt-0.5 text-sm font-semibold leading-tight text-slate-900">
            {offer.carrier} {flights}
          </span>
          <button
            type="button"
            onClick={() => {
              trackAnalyticsEvent({
                name: "flight_cheapest_banner_book_clicked",
                properties: flightOfferAnalyticsProperties(offer),
              });
              onClick();
            }}
            className="inline-flex min-h-[32px] shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            {copy.requestBooking}
          </button>
        </div>
        <span className="mt-0.5 block text-xs text-slate-600">
          {offer.fromIata} {offer.departureTime} → {offer.toIata}{" "}
          {offer.arrivalTime} · {offer.duration} ·{" "}
          {stopLabel(offer.stops, copy)} · {formatOfferDate(offer.date)}
        </span>
      </div>
    </div>
  );
}
