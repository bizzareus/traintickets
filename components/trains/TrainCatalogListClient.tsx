"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Train,
  RotateCcw,
  Filter,
  Clock,
  Utensils,
} from "lucide-react";
import { buildSearchUrl, type TrainEntry } from "@/lib/trainCatalogShared";
import { chunkArray } from "@/lib/utils";

type Props = {
  trains: TrainEntry[];
  /** Available class filter chips — first entry is shown as "All". */
  classFilters: readonly string[];
  trainTypeName: string;
  searchPlaceholder: string;
};

export function TrainCatalogListClient({
  trains,
  classFilters,
  trainTypeName,
  searchPlaceholder,
}: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedClass, setSelectedClass] = useState("All");

  const filteredTrains = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trains.filter((t) => {
      if (selectedClass !== "All" && !t.classes.includes(selectedClass))
        return false;
      if (!q) return true;
      return (
        t.trainNumber.toLowerCase().includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.originStation.name.toLowerCase().includes(q) ||
        t.originStation.code.toLowerCase().includes(q) ||
        t.destinationStation.name.toLowerCase().includes(q) ||
        t.destinationStation.code.toLowerCase().includes(q)
      );
    });
  }, [trains, query, selectedClass]);

  const hasActiveFilters = query.trim().length > 0 || selectedClass !== "All";
  const reset = () => {
    setQuery("");
    setSelectedClass("All");
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter */}
      <div className="shadow-xs space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="relative">
          <Search
            className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={`Filter ${trainTypeName} trains`}
            className="focus:outline-hidden w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-11 pr-16 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Filter className="h-3.5 w-3.5" />
              Coach:
            </span>
            {(["All", ...classFilters] as string[]).map((cls) => (
              <button
                key={cls}
                type="button"
                aria-pressed={selectedClass === cls}
                onClick={() => setSelectedClass(cls)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  selectedClass === cls
                    ? "shadow-xs bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                }`}
              >
                {cls === "All" ? "All Coaches" : cls}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {filteredTrains.length}
              </strong>{" "}
              of {trains.length} {trainTypeName} trains
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Train List */}
      {filteredTrains.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Train className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="text-base font-semibold text-slate-800">
            No {trainTypeName} trains matched your search
          </h3>
          <p className="mx-auto max-w-md text-sm text-slate-500">
            Try searching for another station name, city, or clearing your
            filters.
          </p>
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            Show All {trains.length} Trains
          </button>
        </div>
      ) : (
        <div className="space-y-3.5 sm:space-y-4">
          {chunkArray(filteredTrains, 40).map((chunk, chunkIdx) => (
            <ul
              key={chunk[0]?.trainNumber ?? chunkIdx}
              className="space-y-3.5 sm:space-y-4"
              role="list"
            >
              {chunk.map((train) => {
                const bookUrl = buildSearchUrl(train);
                return (
                  <li
                    key={train.trainNumber}
                    onClick={() => router.push(bookUrl)}
                    className="hover:shadow-xs group relative cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition-all duration-200 focus-within:ring-2 focus-within:ring-blue-500/20 hover:border-slate-300 sm:p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:gap-5 md:flex-row md:items-center">
                      {/* Left: Train Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2 pb-2">
                          <Link
                            href={train.trainDetailUrl}
                            onClick={(e) => e.stopPropagation()}
                            className="min-w-0 truncate text-base font-bold text-slate-900 transition-colors hover:underline group-hover:text-blue-600 sm:text-lg"
                          >
                            {train.trainNumber} {train.trainName}
                          </Link>
                        </div>

                        {/* Timings */}
                        <div className="mt-2 flex items-center justify-between gap-2 text-slate-700 sm:gap-6">
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="text-base font-bold leading-tight text-slate-900 sm:text-xl">
                              {train.departureTime || "--:--"}
                            </span>
                            <span
                              className="mt-0.5 truncate text-xs font-semibold text-slate-600"
                              title={`${train.originStation.code} - ${train.originStation.name}`}
                            >
                              <span className="font-bold text-slate-800">
                                {train.originStation.code}
                              </span>
                              <span className="font-normal text-slate-500">
                                {" "}
                                - {train.originStation.name}
                              </span>
                            </span>
                          </div>

                          <div className="flex shrink-0 flex-col items-center px-1">
                            <span className="text-[11px] font-medium text-slate-400 sm:text-xs">
                              {train.duration}
                            </span>
                            <div className="relative my-1 flex w-16 items-center justify-center sm:w-28">
                              <div className="h-0.5 w-full bg-slate-200" />
                              <span className="absolute bg-white px-1 text-[10px] text-slate-400">
                                ——
                              </span>
                            </div>
                            <span className="text-[10px] font-medium text-slate-400">
                              {train.halts > 0
                                ? `${train.halts} stops`
                                : "Non-stop"}
                            </span>
                          </div>

                          <div className="flex min-w-0 flex-1 flex-col items-end text-right">
                            <span className="text-base font-bold leading-tight text-slate-900 sm:text-xl">
                              {train.arrivalTime || "--:--"}
                            </span>
                            <span
                              className="mt-0.5 max-w-full truncate text-xs font-semibold text-slate-600"
                              title={`${train.destinationStation.code} - ${train.destinationStation.name}`}
                            >
                              <span className="font-bold text-slate-800">
                                {train.destinationStation.code}
                              </span>
                              <span className="font-normal text-slate-500">
                                {" "}
                                - {train.destinationStation.name}
                              </span>
                            </span>
                          </div>
                        </div>

                        {/* Classes & Links */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-slate-500">
                              Classes:
                            </span>
                            {train.classes.map((cls) => (
                              <span
                                key={cls}
                                className="rounded-sm border border-blue-100 bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700"
                              >
                                {cls}
                              </span>
                            ))}
                            {train.distance && (
                              <span className="ml-1 text-[11px] text-slate-400">
                                • {train.distance}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            <Link
                              href={train.chartTimesUrl}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 font-semibold text-slate-600 transition-colors hover:text-blue-600"
                            >
                              <Clock className="h-3 w-3 text-slate-400" />
                              <span>Chart Times</span>
                            </Link>
                            {train.foodMenuUrl && (
                              <Link
                                href={train.foodMenuUrl}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-semibold text-amber-700 transition-colors hover:text-amber-800"
                              >
                                <Utensils className="h-3 w-3 text-amber-500" />
                                <span>Food Menu</span>
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: CTA */}
                      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 pt-3 md:flex-col md:items-end md:justify-center md:border-l md:border-t-0 md:pl-5 md:pt-0">
                        <Link
                          href={bookUrl}
                          rel="nofollow"
                          onClick={(e) => e.stopPropagation()}
                          className="shadow-xs inline-flex min-h-[38px] shrink-0 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-700 sm:text-sm"
                        >
                          Find Confirmed Seats →
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
