"use client";

import { formatJourneyDateUtcLabel } from "@/lib/stationChartMetaSummary";

export function ChartAlertSampleEmail({
  trainNumber,
  trainName,
  fromStationCode,
  fromStationName,
  toStationCode,
  toStationName,
  journeyDate,
  classCode,
}: {
  trainNumber: string;
  trainName: string;
  fromStationCode: string;
  fromStationName: string;
  toStationCode: string;
  toStationName: string;
  journeyDate: string;
  classCode: string;
}) {
  const dateLabel = formatJourneyDateUtcLabel(journeyDate);
  const classTag = classCode && classCode !== "ANY" ? classCode : "3A";

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div className="bg-white px-4 py-4">
        <p className="text-base font-bold text-slate-900">
          {trainName} ({trainNumber})
        </p>
        <p className="mt-1 text-sm text-slate-500">
          {fromStationName} ({fromStationCode}) → {toStationName} (
          {toStationCode})
        </p>
        <p className="mt-1 text-sm text-slate-700">{dateLabel}</p>
        <p className="mt-1 text-xs text-slate-500">
          Chart prepared · seats found for your alert
        </p>
      </div>
      <div className="px-4 pb-4">
        <div className="rounded-xl border border-green-300 bg-[#e6ffe6] p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-800">
            Ticket 1
            <span className="ml-2 inline-block rounded-lg bg-green-500 px-2.5 py-0.5 text-xs font-semibold text-white">
              {classTag}
            </span>
          </p>
          <p className="mt-2 text-sm font-medium text-slate-800">
            {fromStationCode} → {toStationCode}
          </p>
          <p className="mt-2 text-xs font-semibold text-green-700">AVAILABLE</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            <span className="text-xs font-normal text-slate-500">approx </span>
            ₹1,245
          </p>
          <span className="mt-3 inline-block rounded-xl bg-green-500 px-5 py-2 text-sm font-semibold text-white">
            Book
          </span>
        </div>
        <p className="mt-3 text-right text-sm font-medium text-slate-800">
          Total approx. fare: ~ ₹1,245
        </p>
      </div>
      <p className="px-4 pb-4 text-center text-[11px] text-slate-400">
        You received this because you asked LastBerth to monitor seat
        availability.
      </p>
    </div>
  );
}
