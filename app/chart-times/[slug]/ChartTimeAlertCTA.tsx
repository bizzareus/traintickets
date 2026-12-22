"use client";

import { BellRing } from "lucide-react";
import RowAlertButton from "./RowAlertButton";

type StationOption = {
  stationCode: string;
  stationName: string;
  day?: number | null;
  chartTimeLocal?: string | null;
  chartOneDayOffset?: number | null;
  chartTwoTimeLocal?: string | null;
  chartTwoDayOffset?: number | null;
};

/**
 * Top-of-page seat-availability alert. Opens the same station alert popup used
 * by the chart-times table rows, boarded at the origin station.
 */
export default function ChartTimeAlertCTA({
  trainNumber,
  trainName,
  stations,
  availableClasses,
  initialJourneyDate,
  initialStationCode,
}: {
  trainNumber: string;
  trainName: string;
  stations: StationOption[];
  availableClasses?: string[];
  initialJourneyDate?: string | null;
  initialStationCode?: string;
}) {
  const stationIndex = Math.max(
    0,
    stations.findIndex((s) => s.stationCode === initialStationCode),
  );
  const station = stations[stationIndex] ?? stations[0];
  if (!station) return null;

  const destination = stations[stations.length - 1];

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <BellRing className="h-4 w-4 text-blue-700" />
          Get seat availability alert
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          When the chart is prepared, we scan your {station.stationCode}{" "}
          &lt;&gt; {destination?.stationCode || "…"} route for any ticket that
          is made available and notify you instantly.
        </p>
      </div>
      <RowAlertButton
        trigger="cta"
        source="chart_times_cta"
        paymentSource="page"
        trainNumber={trainNumber}
        trainName={trainName}
        stationCode={station.stationCode}
        stationName={station.stationName}
        destinationStations={stations.slice(stationIndex + 1).map((s) => ({
          stationCode: s.stationCode,
          stationName: s.stationName,
        }))}
        availableClasses={availableClasses}
        initialJourneyDate={initialJourneyDate}
        trainStartDate={initialJourneyDate}
        stationDay={station.day}
        chartTimeLocal={station.chartTimeLocal}
        chartOneDayOffset={station.chartOneDayOffset}
        chartTwoTimeLocal={station.chartTwoTimeLocal}
        chartTwoDayOffset={station.chartTwoDayOffset}
      />
    </div>
  );
}
