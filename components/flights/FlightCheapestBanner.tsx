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
import { cn } from "@/lib/utils";

type FlightCheapestBannerProps = {
  offer: CheapestFlightOffer;
  copy: HomeFlightCopy;
  onClick: () => void;
  variant?: "inline" | "sidebar";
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
  variant = "inline",
}: FlightCheapestBannerProps) {
  const sidebar = variant === "sidebar";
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
      className="w-full overflow-hidden rounded-xl border border-blue-200/80 bg-gradient-to-br from-sky-50/80 via-white to-blue-50/50 text-slate-900 shadow-sm transition-colors hover:border-blue-300/90"
    >
      <div
        className={cn(
          "flex flex-col",
          !sidebar && "sm:flex-row sm:items-stretch",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 flex-1 items-start gap-3 px-4 py-3.5",
            !sidebar && "sm:items-center",
          )}
        >
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100/80 text-blue-700 ring-1 ring-inset ring-blue-200/70 sm:mt-0">
            <Plane className="h-4 w-4 -rotate-12" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              {copy.bannerTitle}
            </p>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-semibold text-slate-900 sm:text-[15px]">
                {offer.carrier} {flights}
              </span>
              <span className="text-sm font-semibold tabular-nums text-slate-700">
                {times}
              </span>
            </p>
            <p className="mt-0.5 text-xs leading-snug text-slate-500">{meta}</p>
          </div>
        </div>
        <div
          className={cn(
            "flex items-center justify-between gap-3 border-t border-dashed border-blue-200/80 bg-blue-50/35 px-4 py-3",
            sidebar
              ? "flex-col items-stretch py-3.5"
              : "sm:w-44 sm:flex-col sm:items-end sm:justify-center sm:border-l sm:border-t-0 sm:px-4",
          )}
        >
          <p
            className={cn(
              "text-lg font-extrabold tabular-nums tracking-tight text-slate-900",
              sidebar ? "text-xl" : "sm:text-right sm:text-xl",
            )}
          >
            {fare}
          </p>
          <button
            type="button"
            onClick={handleBook}
            className={cn(
              "inline-flex min-h-[36px] shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg border border-blue-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-sm transition-colors hover:border-blue-600 hover:bg-blue-600 hover:text-white",
              sidebar ? "w-full text-sm" : "sm:w-full",
            )}
          >
            {copy.requestBooking}
          </button>
        </div>
      </div>
    </div>
  );
}
