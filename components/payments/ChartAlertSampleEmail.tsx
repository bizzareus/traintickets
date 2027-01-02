"use client";

import { formatJourneyDateUtcLabel } from "@/lib/stationChartMetaSummary";

type StationOption = { stationCode: string; stationName: string };

type SampleTicket = {
  fromStationCode: string;
  toStationCode: string;
  fare: number;
};

function sampleTickets(
  fromStationCode: string,
  toStationCode: string,
  destinationStations: StationOption[],
): SampleTicket[] {
  const toIndex = destinationStations.findIndex(
    (s) => s.stationCode === toStationCode,
  );
  const route = [
    fromStationCode,
    ...destinationStations
      .slice(0, toIndex >= 0 ? toIndex + 1 : destinationStations.length)
      .map((s) => s.stationCode),
  ];
  if (route.length < 3) {
    return [{ fromStationCode, toStationCode, fare: 1245 }];
  }
  const mid = route[Math.floor(route.length / 2)];
  return [
    { fromStationCode: route[0], toStationCode: mid, fare: 545 },
    { fromStationCode: mid, toStationCode: route[route.length - 1], fare: 700 },
  ];
}

function SampleTicketCard({
  ticketIndex,
  classTag,
  fromStationCode,
  toStationCode,
  fare,
}: SampleTicket & { ticketIndex: number; classTag: string }) {
  return (
    <div className="rounded-xl border border-green-300 bg-[#e6ffe6] p-4 shadow-sm">
      <p className="text-sm font-medium text-slate-800">
        Ticket {ticketIndex}
        <span className="ml-2 inline-block rounded-lg bg-green-500 px-2.5 py-0.5 text-xs font-semibold text-white">
          {classTag}
        </span>
      </p>
      <p className="mt-2 text-sm font-medium text-slate-800">
        {fromStationCode} → {toStationCode}
      </p>
      <p className="mt-2 text-xs font-semibold text-green-700">AVAILABLE</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="inline-block rounded-xl bg-green-500 px-5 py-2 text-sm font-semibold text-white">
          Book
        </span>
        <p className="text-sm font-semibold text-slate-900">
          <span className="text-xs font-normal text-slate-500">approx </span>₹
          {fare.toLocaleString("en-IN")}
        </p>
      </div>
    </div>
  );
}

export function ChartAlertSampleEmail({
  trainNumber,
  trainName,
  fromStationCode,
  fromStationName,
  toStationCode,
  toStationName,
  destinationStations = [],
  journeyDate,
  classCode,
}: {
  trainNumber: string;
  trainName: string;
  fromStationCode: string;
  fromStationName: string;
  toStationCode: string;
  toStationName: string;
  destinationStations?: StationOption[];
  journeyDate: string;
  classCode: string;
}) {
  const dateLabel = formatJourneyDateUtcLabel(journeyDate);
  const classTag = classCode && classCode !== "ANY" ? classCode : "3A";
  const tickets = sampleTickets(
    fromStationCode,
    toStationCode,
    destinationStations,
  );
  const totalFare = tickets.reduce((sum, ticket) => sum + ticket.fare, 0);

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
      <div className="flex flex-col gap-3 px-4 pb-4">
        {tickets.map((ticket, index) => (
          <SampleTicketCard
            key={`${ticket.fromStationCode}-${ticket.toStationCode}`}
            ticketIndex={index + 1}
            classTag={classTag}
            {...ticket}
          />
        ))}
        <p className="text-right text-sm font-medium text-slate-800">
          Total approx. fare: ~ ₹{totalFare.toLocaleString("en-IN")}
        </p>
      </div>
      <p className="px-4 pb-4 text-center text-[11px] text-slate-400">
        You received this because you asked LastBerth to monitor seat
        availability.
      </p>
    </div>
  );
}
