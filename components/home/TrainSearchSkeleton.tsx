"use client";

import { fillTemplate } from "@/lib/home/fill-template";
import { enLanding } from "@/lib/home/landing/en";
import type { HomeChromeCopy } from "@/lib/home/home-landing-types";

interface TrainSearchSkeletonProps {
  fromCode?: string;
  fromName?: string;
  toCode?: string;
  toName?: string;
  count?: number;
  chrome?: HomeChromeCopy;
}

export function TrainSearchSkeleton({
  fromCode,
  fromName,
  toCode,
  toName,
  count = 3,
  chrome = enLanding.chrome,
}: TrainSearchSkeletonProps) {
  const fromDisplay = fromCode
    ? fromName
      ? `${fromCode} (${fromName})`
      : fromCode
    : null;
  const toDisplay = toCode ? (toName ? `${toCode} (${toName})` : toCode) : null;

  return (
    <div
      className="space-y-2.5"
      role="status"
      aria-label={chrome.searchingAria}
      aria-busy="true"
    >
      <span className="sr-only">{chrome.searchingSr}</span>

      {/* Top Status Shimmer Bar */}
      <div className="shadow-xs overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <p className="text-sm font-semibold text-slate-800">
              {fromDisplay && toDisplay
                ? fillTemplate(chrome.searchingRoute, {
                    from: fromDisplay,
                    to: toDisplay,
                  })
                : chrome.searchingLive}
            </p>
          </div>
        </div>
        <div className="h-1 w-full overflow-hidden bg-slate-100">
          <div className="h-full w-1/3 animate-[pulse_1.5s_ease-in-out_infinite] bg-blue-600" />
        </div>
      </div>

      {/* Skeleton Card List */}
      <ul className="space-y-2.5" role="list">
        {Array.from({ length: count }).map((_, i) => (
          <li
            key={`train-skeleton-${i}`}
            className="shadow-xs rounded-lg border border-slate-200 bg-white px-3 py-2.5 sm:px-3.5 sm:py-3"
          >
            <div className="flex animate-pulse flex-col justify-between gap-2.5 md:flex-row md:items-center">
              {/* Left Section: Train Info, Timing & Route Placeholders */}
              <div className="min-w-0 flex-1">
                {/* Train Name & Schedule Pill */}
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <div className="h-4 w-44 rounded-md bg-slate-200 sm:w-56" />
                  <div className="h-4 w-24 rounded-md bg-slate-100" />
                </div>

                {/* Timing & Route Row */}
                <div className="mt-1 flex flex-wrap items-center gap-3 sm:gap-4">
                  {/* Departure */}
                  <div className="flex flex-col gap-1">
                    <div className="h-4 w-16 rounded bg-slate-200" />
                    <div className="h-3 w-24 rounded bg-slate-100" />
                  </div>

                  {/* Duration visual divider */}
                  <div className="flex flex-col items-center gap-1 px-1">
                    <div className="h-3 w-12 rounded bg-slate-100" />
                    <div className="h-0.5 w-16 bg-slate-200 sm:w-24" />
                  </div>

                  {/* Arrival */}
                  <div className="flex flex-col gap-1">
                    <div className="h-4 w-16 rounded bg-slate-200" />
                    <div className="h-3 w-24 rounded bg-slate-100" />
                  </div>
                </div>
              </div>

              {/* Right Section: Price & Booking Action Placeholders */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 pt-2 md:flex-col md:items-end md:justify-center md:border-l md:border-t-0 md:pl-4 md:pt-0">
                <div className="flex flex-col gap-1 md:items-end">
                  <div className="h-4 w-16 rounded bg-slate-200" />
                </div>
                <div className="h-8 w-24 rounded-md bg-slate-200" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
