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
      className="relative my-1 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-950 via-indigo-800 to-sky-700 text-white shadow-lg ring-1 ring-indigo-950/20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 right-20 h-32 w-32 rounded-full bg-sky-300/20"
      />
      <div
        className={
          sidebar
            ? "relative flex flex-col"
            : "relative flex flex-col sm:flex-row sm:items-stretch"
        }
      >
        <div
          className={
            sidebar
              ? "flex min-w-0 flex-1 items-start gap-3 px-4 py-4"
              : "flex min-w-0 flex-1 items-start gap-3 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4"
          }
        >
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-amber-300 ring-1 ring-white/20 sm:mt-0">
            <Plane className="h-5 w-5 -rotate-12" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              {copy.bannerTitle}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-semibold text-white sm:text-base">
                {offer.carrier} {flights}
              </span>
              <span className="text-sm font-semibold text-sky-100">
                {times}
              </span>
            </p>
            <p className="mt-1 text-xs leading-snug text-indigo-100">{meta}</p>
          </div>
        </div>
        <div
          className={
            sidebar
              ? "relative flex flex-col items-stretch gap-3 border-t border-dashed border-white/30 px-4 py-4"
              : "relative flex items-center justify-between gap-3 border-t border-dashed border-white/30 px-4 py-3 sm:w-48 sm:flex-col sm:items-stretch sm:justify-center sm:border-l sm:border-t-0 sm:px-5"
          }
        >
          <span
            aria-hidden="true"
            className={
              sidebar
                ? "absolute -left-2 -top-2 h-4 w-4 rounded-full bg-slate-50"
                : "absolute -left-2 -top-2 h-4 w-4 rounded-full bg-slate-50 sm:-top-2 sm:left-[-0.5rem]"
            }
          />
          <span
            aria-hidden="true"
            className={
              sidebar
                ? "absolute -right-2 -top-2 h-4 w-4 rounded-full bg-slate-50"
                : "sm:-right-auto absolute -right-2 -top-2 h-4 w-4 rounded-full bg-slate-50 sm:-bottom-2 sm:left-[-0.5rem] sm:top-auto"
            }
          />
          <p
            className={
              sidebar
                ? "text-2xl font-extrabold tracking-tight text-white"
                : "text-xl font-extrabold tracking-tight text-white sm:text-right sm:text-2xl"
            }
          >
            {fare}
          </p>
          <button
            type="button"
            onClick={handleBook}
            className={
              sidebar
                ? "inline-flex min-h-[38px] w-full shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-indigo-950 shadow-sm transition-colors hover:bg-amber-300"
                : "inline-flex min-h-[38px] shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-indigo-950 shadow-sm transition-colors hover:bg-amber-300 sm:w-full sm:px-4 sm:text-sm"
            }
          >
            {copy.requestBooking}
          </button>
        </div>
      </div>
    </div>
  );
}
