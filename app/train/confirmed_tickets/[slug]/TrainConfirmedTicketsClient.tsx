"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Train,
  ShieldCheck,
  Clock,
  ChevronRight,
  ChevronDown,
  MapPin,
  ArrowRight,
} from "lucide-react";
import { TrainAvailabilityCalendar } from "@/components/train/TrainAvailabilityCalendar";
import { getAdvanceReservationWindow } from "@/lib/advanceReservation";
import {
  aggregateAvailableSeatsByDate,
  buildTrainSearchUrl,
  defaultCalendarMonthYmd,
} from "@/lib/trainSeatCalendar";

export type CachedSeat = {
  date: string;
  travelClass: string;
  status: string;
  fare?: number | null;
  updatedAt?: string;
};

export type TrainInfo = {
  trainNumber: string;
  trainName: string;
  originStation?: string;
  destinationStation?: string;
  availableClasses?: string[];
  departureTime?: string;
  arrivalTime?: string;
  schedule?: {
    stationList?: Array<{
      stationCode: string;
      stationName: string;
      arrivalTime: string;
      departureTime: string;
      haltTimeMinutes?: number;
      distanceKm?: number;
    }>;
  };
};

type Props = {
  trainInfo: TrainInfo;
  slug: string;
  cachedSeats: CachedSeat[];
  chartTimesSlug?: string | null;
  faqEntries?: Array<{ q: string; a: string }>;
};

export default function TrainConfirmedTicketsClient({
  trainInfo,
  cachedSeats,
  chartTimesSlug,
  faqEntries = [],
}: Props) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [monthYmd, setMonthYmd] = useState(defaultCalendarMonthYmd);

  const trainNumber = trainInfo.trainNumber;
  const trainName = trainInfo.trainName || `Train ${trainNumber}`;
  const origin = trainInfo.originStation || "Origin";
  const dest = trainInfo.destinationStation || "Destination";

  const stations = useMemo(
    () => trainInfo.schedule?.stationList || [],
    [trainInfo.schedule?.stationList],
  );

  const [fromStation, setFromStation] = useState<string>(origin);
  const [toStation, setToStation] = useState<string>(dest);

  const handleFromChange = (code: string) => {
    setFromStation(code);
    const fromIdx = stations.findIndex((s) => s.stationCode === code);
    const toIdx = stations.findIndex((s) => s.stationCode === toStation);
    if (fromIdx >= 0 && toIdx <= fromIdx && fromIdx < stations.length - 1) {
      setToStation(dest !== code ? dest : stations[fromIdx + 1].stationCode);
    }
  };

  const handleToChange = (code: string) => {
    setToStation(code);
  };

  const seatCountsByDate = useMemo(
    () => aggregateAvailableSeatsByDate(cachedSeats),
    [cachedSeats],
  );

  const fromName = stations.find(
    (s) => s.stationCode === fromStation,
  )?.stationName;
  const toName = stations.find((s) => s.stationCode === toStation)?.stationName;

  const primarySearchUrl = useMemo(() => {
    const { minDate } = getAdvanceReservationWindow();
    const dated = Array.from(seatCountsByDate.values())
      .filter((d) => d.availableCount > 0 && d.date >= minDate)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return buildTrainSearchUrl({
      from: fromStation,
      to: toStation,
      date: dated?.date ?? minDate,
      fromName,
      toName,
    });
  }, [seatCountsByDate, fromStation, toStation, fromName, toName]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <nav
        className="flex items-center text-xs font-medium text-slate-500 sm:text-sm"
        aria-label="Breadcrumb"
      >
        <Link href="/" className="transition-colors hover:text-blue-600">
          Home
        </Link>
        <ChevronRight className="mx-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="text-slate-500">Confirmed Tickets</span>
        <ChevronRight className="mx-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate font-semibold text-slate-900">
          {trainName} ({trainNumber})
        </span>
      </nav>

      <header className="shadow-xs space-y-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {chartTimesSlug && (
              <Link
                href={`/chart-times/${chartTimesSlug}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
              >
                <Clock className="h-3.5 w-3.5" />
                Chart Preparation Times →
              </Link>
            )}
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
            Confirmed Tickets for {trainName}{" "}
            <span className="font-bold text-blue-600">({trainNumber})</span>
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Calendar of available seats across all classes for travel from{" "}
            <span className="font-semibold text-slate-800">{origin}</span> to{" "}
            <span className="font-semibold text-slate-800">{dest}</span>. Tap a
            date to search Smart Seats.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Search route:
            </span>
            {stations.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={fromStation}
                  onChange={(e) => handleFromChange(e.target.value)}
                  className="shadow-2xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  aria-label="Select origin station"
                >
                  {stations.slice(0, -1).map((st) => (
                    <option key={st.stationCode} value={st.stationCode}>
                      {st.stationName} ({st.stationCode})
                    </option>
                  ))}
                </select>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <select
                  value={toStation}
                  onChange={(e) => handleToChange(e.target.value)}
                  className="shadow-2xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  aria-label="Select destination station"
                >
                  {stations.slice(1).map((st) => (
                    <option key={st.stationCode} value={st.stationCode}>
                      {st.stationName} ({st.stationCode})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <span className="rounded border border-slate-200 bg-white px-2 py-0.5">
                  {origin}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="rounded border border-slate-200 bg-white px-2 py-0.5">
                  {dest}
                </span>
              </div>
            )}
          </div>
        </div>

        <TrainAvailabilityCalendar
          monthYmd={monthYmd}
          onMonthChange={setMonthYmd}
          seatCountsByDate={seatCountsByDate}
          from={fromStation}
          to={toStation}
          fromName={fromName}
          toName={toName}
          routeLabel={`${origin} → ${dest}`}
        />

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
          <Link
            href={primarySearchUrl}
            className="shadow-xs inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[0.99]"
          >
            <Search className="h-4 w-4" />
            Search Smart Seats ({fromStation} → {toStation})
          </Link>
          <Link
            href="/chart-vacancy"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 active:scale-[0.99]"
          >
            <Train className="h-4 w-4 text-slate-500" />
            Check Chart Vacancy
          </Link>
          {chartTimesSlug && (
            <Link
              href={`/chart-times/${chartTimesSlug}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 active:scale-[0.99]"
            >
              <Clock className="h-4 w-4 text-slate-500" />
              Chart Timing
            </Link>
          )}
        </div>
      </header>

      <section className="shadow-xs space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            How to Guarantee a Confirmed Seat on {trainName} ({trainNumber})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Two proven booking strategies when direct tickets are sold out or on
            Waitlist.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/50 p-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-blue-950">
              <ShieldCheck className="h-5 w-5 shrink-0 text-blue-600" />
              1. Smart Seats (Contiguous Split Booking)
            </h3>
            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              When tickets from {origin} to {dest} show{" "}
              <span className="inline-block rounded bg-rose-100 px-1 py-0.5 text-xs font-bold text-rose-700">
                REGRET
              </span>
              , Indian Railways locks the full route. LastBerth scans
              intermediate station pairs on this exact train to find contiguous
              confirmed berths so you travel on the same train without switching
              coaches.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50 p-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Train className="h-5 w-5 shrink-0 text-slate-700" />
              2. Post-Chart Current Reservation (`CURR_AVBL`)
            </h3>
            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              When 1st reservation charts are prepared (typically 8 hours before
              departure, or 21:00 IST the previous evening for pre-14:00
              trains), unallotted Tatkal and quota seats are released to the
              public as{" "}
              <span className="inline-block rounded bg-emerald-100 px-1 py-0.5 text-xs font-bold text-emerald-800">
                CURR_AVBL
              </span>
              . Check{" "}
              <Link
                href="/chart-vacancy"
                className="font-semibold text-blue-600 hover:underline"
              >
                Chart Vacancy
              </Link>{" "}
              right after charting to book immediately on IRCTC.
            </p>
          </div>
        </div>
      </section>

      {stations.length > 0 && (
        <section className="shadow-xs rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                <MapPin className="h-5 w-5 text-blue-600" />
                Scheduled Halts &amp; Split Booking Stations
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Intermediate stations on {trainName} ({trainNumber}) where split
                segments can be booked.
              </p>
            </div>
            <span className="self-start rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 sm:self-auto">
              {stations.length} Stops Total
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs text-slate-700">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <th className="p-3">#</th>
                  <th className="p-3">Station</th>
                  <th className="p-3">Arrival</th>
                  <th className="p-3">Departure</th>
                  <th className="p-3">Halt</th>
                  <th className="p-3">Distance</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stations.map((st, i) => {
                  const isOrigin = i === 0;
                  const isDestination = i === stations.length - 1;
                  return (
                    <tr
                      key={st.stationCode}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="p-3 font-medium text-slate-400">
                        {i + 1}
                      </td>
                      <td className="p-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>{st.stationName}</span>
                          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {st.stationCode}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-600">
                        {isOrigin ? "—" : st.arrivalTime || "—"}
                      </td>
                      <td className="p-3 text-slate-600">
                        {isDestination ? "—" : st.departureTime || "—"}
                      </td>
                      <td className="p-3 text-slate-600">
                        {st.haltTimeMinutes ? `${st.haltTimeMinutes} min` : "—"}
                      </td>
                      <td className="p-3 text-slate-600">
                        {st.distanceKm != null ? `${st.distanceKm} km` : "—"}
                      </td>
                      <td className="p-3 text-right">
                        {!isDestination && (
                          <button
                            type="button"
                            onClick={() => {
                              handleFromChange(st.stationCode);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            Search from here
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {faqEntries.length > 0 && (
        <section className="shadow-xs rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="mb-4 text-xl font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-100">
            {faqEntries.map((faq, i) => {
              const isOpen = openFaqIndex === i;
              const answerId = `confirmed-tickets-faq-answer-${i}`;
              return (
                <div key={faq.q} className="py-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                    className="flex w-full items-center justify-between gap-4 text-left font-semibold text-slate-900 transition-colors hover:text-blue-600"
                  >
                    <span className="text-sm sm:text-base">{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-blue-600" : ""
                      }`}
                    />
                  </button>
                  <p
                    id={answerId}
                    className={
                      isOpen
                        ? "mt-2.5 pr-6 text-xs leading-relaxed text-slate-600 sm:text-sm"
                        : "hidden"
                    }
                  >
                    {faq.a}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
