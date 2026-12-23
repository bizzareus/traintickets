import type { ChartTimeStationRow } from "@/lib/chartTimes";
import {
  formatBoardingShort,
  formatStationChartPrep,
} from "@/lib/chartTimeDisplay";
import RowAlertButton from "./RowAlertButton";

function formatDay(day?: number | null): string {
  if (day === null || day === undefined) return "—";
  return `Day ${day}`;
}

/** Day count + calendar boarding date for one run, computed once per row. */
function DayCell({
  day,
  trainStartYmd,
  compact,
}: {
  day?: number | null;
  trainStartYmd?: string | null;
  compact?: boolean;
}) {
  const boarding = formatBoardingShort(day, trainStartYmd);
  if (compact) {
    return (
      <span className="inline-flex shrink-0 flex-col items-end rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        <span>{formatDay(day)}</span>
        {boarding ? (
          <span className="font-normal text-slate-500">{boarding}</span>
        ) : null}
      </span>
    );
  }
  return (
    <>
      <span className="block">{formatDay(day)}</span>
      {boarding ? (
        <span className="block text-xs text-slate-500">{boarding}</span>
      ) : null}
    </>
  );
}

function chartBadgePad(compact?: boolean): string {
  return compact ? "px-1.5 py-0.5" : "px-2 py-1";
}

/** First-chart badge + remote charting note, or "awaiting chart data". */
function FirstChart({
  s,
  journeyDate,
  compact,
  align = "start",
}: {
  s: ChartTimeStationRow;
  journeyDate?: string | null;
  compact?: boolean;
  align?: "start" | "end";
}) {
  if (!s.chartTimeLocal) {
    return <span className="text-slate-400">awaiting chart data</span>;
  }
  return (
    <div
      className={`flex flex-col ${compact ? "gap-0.5" : "gap-1"} ${align === "end" ? "items-end" : ""}`}
    >
      <span
        className={`inline-flex w-fit items-center rounded-md bg-blue-50 font-semibold text-blue-700 ${chartBadgePad(compact)}`}
      >
        {formatStationChartPrep(
          s.chartTimeLocal,
          s.chartOneDayOffset,
          journeyDate,
          s.day,
        )}
      </span>
      {s.chartRemoteStation && s.chartRemoteStation !== s.stationCode ? (
        <span className="text-xs text-slate-500">
          charted at {s.chartRemoteStation}
        </span>
      ) : null}
    </div>
  );
}

/** Second-chart badge, or "NA". */
function SecondChart({
  s,
  journeyDate,
  compact,
}: {
  s: ChartTimeStationRow;
  journeyDate?: string | null;
  compact?: boolean;
}) {
  if (!s.chartTwoTimeLocal) {
    return <span className="font-medium text-slate-400">NA</span>;
  }
  return (
    <span
      className={`inline-flex w-fit items-center rounded-md bg-slate-100 font-medium text-slate-700 ${chartBadgePad(compact)}`}
    >
      {formatStationChartPrep(
        s.chartTwoTimeLocal,
        s.chartTwoDayOffset,
        journeyDate,
        s.day,
      )}
    </span>
  );
}

/**
 * Train schedule with chart-preparation times. Renders a desktop table on md+ screens and
 * stacked responsive cards on mobile. Data cells are server-rendered for SEO; each row/card
 * also gets a client "Get Alert" island.
 */
export default function ChartTimesTable({
  stations,
  journeyDate,
  trainNumber,
  trainName,
  destinationCode,
  availableClasses,
}: {
  stations: ChartTimeStationRow[];
  journeyDate?: string | null;
  trainNumber: string;
  trainName: string;
  destinationCode: string;
  availableClasses?: string[];
}) {
  const alertFor = (s: ChartTimeStationRow, idx: number) =>
    s.stationCode !== destinationCode && idx < stations.length - 1 ? (
      <RowAlertButton
        trainNumber={trainNumber}
        trainName={trainName}
        stationCode={s.stationCode}
        stationName={s.stationName}
        destinationStations={stations.slice(idx + 1).map((stn) => ({
          stationCode: stn.stationCode,
          stationName: stn.stationName,
        }))}
        availableClasses={availableClasses}
        initialJourneyDate={journeyDate}
        trainStartDate={journeyDate}
        stationDay={s.day}
        chartTimeLocal={s.chartTimeLocal}
        chartOneDayOffset={s.chartOneDayOffset}
        chartTwoTimeLocal={s.chartTwoTimeLocal}
        chartTwoDayOffset={s.chartTwoDayOffset}
      />
    ) : null;

  return (
    <div>
      {/* Mobile view: compact station cards */}
      <div className="space-y-2 md:hidden">
        {stations.map((s, i) => {
          const alert = alertFor(s, i);
          return (
            <article
              key={`mobile-${s.stationCode}-${i}`}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-sm"
            >
              <div className="flex items-start gap-2 border-b border-slate-100 pb-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-600">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h3 className="text-sm font-bold leading-snug text-slate-900">
                        {s.stationName}{" "}
                        <span className="font-mono text-xs font-medium text-slate-500">
                          ({s.stationCode})
                        </span>
                      </h3>
                      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-600">
                        <span>
                          <span className="text-slate-400">Arr</span>{" "}
                          <span className="font-semibold tabular-nums text-slate-800">
                            {s.arrivalTime || "Origin"}
                          </span>
                        </span>
                        <span>
                          <span className="text-slate-400">Dep</span>{" "}
                          <span className="font-semibold tabular-nums text-slate-800">
                            {s.departureTime || "Destination"}
                          </span>
                        </span>
                      </p>
                    </div>
                    <DayCell day={s.day} trainStartYmd={journeyDate} compact />
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 text-xs">
                <div className="flex items-start justify-between gap-2 py-2">
                  <dt className="shrink-0 pt-0.5 font-medium text-slate-500">
                    1st Chart
                  </dt>
                  <dd className="min-w-0 text-right">
                    <FirstChart
                      s={s}
                      journeyDate={journeyDate}
                      compact
                      align="end"
                    />
                  </dd>
                </div>
                {s.chartTwoTimeLocal ? (
                  <div className="flex items-center justify-between gap-2 py-2">
                    <dt className="shrink-0 font-medium text-slate-500">
                      2nd Chart
                    </dt>
                    <dd className="min-w-0 text-right">
                      <SecondChart s={s} journeyDate={journeyDate} compact />
                    </dd>
                  </div>
                ) : null}
              </dl>

              {alert ? (
                <div className="border-t border-slate-100 pt-2">{alert}</div>
              ) : null}
            </article>
          );
        })}
      </div>

      {/* Desktop view: Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <table
          className="w-full min-w-[640px] text-left text-sm"
          id="chart-times-table"
        >
          <caption className="sr-only">
            {trainName} ({trainNumber}) Station-by-Station IRCTC Reservation
            Chart Preparation Times and Schedule Table
          </caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <tr>
              <th scope="col" className="w-12 px-4 py-3 font-semibold">
                #
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Station
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                Arrival
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                Departure
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                Day
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                1st Chart Preparation Time
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                2nd Chart Preparation Time
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stations.map((s, i) => {
              const alert = alertFor(s, i);
              return (
                <tr
                  key={`${s.stationCode}-${i}`}
                  className="align-top transition-colors hover:bg-slate-50/60"
                >
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {i + 1}
                  </td>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <span className="font-semibold text-slate-900">
                      {s.stationName}
                    </span>
                    <span className="ml-1 font-mono text-xs text-slate-500">
                      ({s.stationCode})
                    </span>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                    {s.arrivalTime || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                    {s.departureTime || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    <DayCell day={s.day} trainStartYmd={journeyDate} />
                  </td>
                  <td className="px-4 py-3">
                    <FirstChart s={s} journeyDate={journeyDate} />
                    {alert ? <div className="mt-2">{alert}</div> : null}
                  </td>
                  <td className="px-4 py-3">
                    <SecondChart s={s} journeyDate={journeyDate} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
