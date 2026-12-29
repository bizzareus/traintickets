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

/** Height of sticky chrome stacked at the top of the viewport. */
function topOverlayInsetPx(): number {
  const bars = [...document.querySelectorAll<HTMLElement>(".sticky")]
    .map((el) => el.getBoundingClientRect())
    .filter(
      (rect) =>
        rect.height >= 20 &&
        rect.width >= window.innerWidth * 0.5 &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight * 0.5,
    )
    .sort((a, b) => a.top - b.top);

  let inset = 0;
  for (const rect of bars) {
    if (rect.top <= inset + 8) inset = Math.max(inset, rect.bottom);
  }
  return Math.max(0, Math.round(inset));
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
  const bannerRef = useRef<HTMLDivElement>(null);
  const trackedImpressionKey = useRef<string | null>(null);

  useEffect(() => {
    const el = bannerRef.current;
    if (!el || trackedImpressionKey.current === impressionKey) return;

    const recordImpression = () => {
      if (trackedImpressionKey.current === impressionKey) return;
      trackedImpressionKey.current = impressionKey;
      trackAnalyticsEvent({
        name: "flight_cheapest_banner_shown",
        properties: flightOfferAnalyticsProperties(offer),
      });
    };

    if (typeof IntersectionObserver === "undefined") {
      recordImpression();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if ((entries[0]?.intersectionRatio ?? 0) < 0.5) return;
        observer.disconnect();
        recordImpression();
      },
      {
        rootMargin: `-${topOverlayInsetPx()}px 0px 0px 0px`,
        threshold: 0.5,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [impressionKey, offer]);

  const handleBook = () => {
    trackAnalyticsEvent({
      name: "flight_cheapest_banner_book_clicked",
      properties: flightOfferAnalyticsProperties(offer),
    });
    onClick();
  };

  return (
    <div
      ref={bannerRef}
      className="shadow-xs mb-4 flex w-full flex-col gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-3"
    >
      <div className="flex min-w-0 items-start gap-2 sm:items-center sm:gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 sm:mt-0 sm:h-9 sm:w-9">
          <Plane className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">
              {copy.bannerTitle}
            </p>
            <p className="shrink-0 text-base font-extrabold leading-none text-slate-900 sm:hidden">
              {fare}
            </p>
          </div>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-slate-900">
              {offer.carrier} {flights}
            </span>
            <span className="text-sm font-semibold text-slate-800">
              {times}
            </span>
          </p>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">{meta}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
        <p className="hidden text-lg font-extrabold leading-none text-slate-900 sm:block">
          {fare}
        </p>
        <button
          type="button"
          onClick={handleBook}
          className="inline-flex min-h-[38px] w-full shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 sm:w-auto sm:px-4 sm:text-sm"
        >
          {copy.requestBooking}
        </button>
      </div>
    </div>
  );
}
