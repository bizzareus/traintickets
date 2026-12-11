"use client";

import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import {
  buildMonthCalendarCells,
  buildTrainSearchUrl,
  canNavigateMonth,
  formatMonthYearLabel,
  shiftMonthYmd,
  type DaySeatCount,
} from "@/lib/trainSeatCalendar";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

type Props = {
  monthYmd: string;
  onMonthChange: (nextMonthYmd: string) => void;
  seatCountsByDate: Map<string, DaySeatCount>;
  from: string;
  to: string;
  fromName?: string;
  toName?: string;
  routeLabel: string;
};

function cellClasses(
  count: number | null,
  hasCache: boolean,
  bookable: boolean,
) {
  if (!bookable) {
    return "cursor-default border-transparent bg-transparent text-slate-300";
  }
  if (count != null && count > 0) {
    return "border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-100";
  }
  if (hasCache) {
    return "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:bg-white";
  }
  return "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60";
}

export function TrainAvailabilityCalendar({
  monthYmd,
  onMonthChange,
  seatCountsByDate,
  from,
  to,
  fromName,
  toName,
  routeLabel,
}: Props) {
  const cells = buildMonthCalendarCells(monthYmd);
  const canPrev = canNavigateMonth(monthYmd, -1);
  const canNext = canNavigateMonth(monthYmd, 1);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Calendar className="h-4 w-4 text-blue-600" />
          Available tickets by date
        </h2>
        <span className="text-xs font-medium text-slate-500">
          Counts: {routeLabel}
        </span>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onMonthChange(shiftMonthYmd(monthYmd, -1))}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-sm font-bold text-slate-900">
          {formatMonthYearLabel(monthYmd)}
        </p>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => onMonthChange(shiftMonthYmd(monthYmd, 1))}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:text-xs"
          >
            {d}
          </div>
        ))}

        {cells.map((cell, idx) => {
          if (!cell.date || cell.day == null) {
            return <div key={`pad-${idx}`} className="min-h-[4.25rem]" />;
          }

          const dayInfo = seatCountsByDate.get(cell.date);
          const count = dayInfo?.availableCount ?? null;
          const hasCache = Boolean(dayInfo?.hasCachedStatus);
          const classes = cellClasses(count, hasCache, cell.inBookingWindow);

          const inner = (
            <div className="flex h-full min-h-[4.25rem] flex-col items-center justify-between p-1.5 sm:p-2">
              <span className="text-xs font-semibold sm:text-sm">
                {cell.day}
              </span>
              {cell.inBookingWindow ? (
                count != null && count > 0 ? (
                  <span className="text-center text-[10px] font-extrabold leading-tight text-emerald-700 sm:text-xs">
                    {count}
                    <span className="mt-0.5 block font-semibold opacity-80">
                      seats
                    </span>
                  </span>
                ) : hasCache ? (
                  <span className="text-center text-[10px] font-semibold leading-tight text-slate-400 sm:text-[11px]">
                    0
                  </span>
                ) : (
                  <span className="text-center text-[10px] font-medium leading-tight text-slate-400 sm:text-[11px]">
                    Search
                  </span>
                )
              ) : (
                <span className="sr-only">Outside booking window</span>
              )}
            </div>
          );

          if (!cell.inBookingWindow) {
            return (
              <div
                key={cell.date}
                className={`rounded-lg border ${classes}`}
                aria-disabled="true"
              >
                {inner}
              </div>
            );
          }

          const href = buildTrainSearchUrl({
            from,
            to,
            date: cell.date,
            fromName,
            toName,
          });

          return (
            <Link
              key={cell.date}
              href={href}
              className={`rounded-lg border transition ${classes}`}
              aria-label={
                count != null && count > 0
                  ? `${cell.date}: ${count} seats available — search tickets`
                  : `${cell.date}: search tickets`
              }
            >
              {inner}
            </Link>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] text-slate-500 sm:text-xs">
        Green cells show total available seats across all classes
        {routeLabel ? ` (${routeLabel})` : ""}. Tap any date to search {from} →{" "}
        {to}.
      </p>
    </div>
  );
}
