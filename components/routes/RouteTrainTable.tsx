import Link from "next/link";
import type { RouteTrain } from "@/lib/seo/route-timetable";
import { buildTrainSlug } from "@/lib/trainSlug";

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours <= 0) return `${remainder}m`;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}

export function RouteTrainTable({
  trains,
  campaign,
}: {
  trains: RouteTrain[];
  campaign: string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <caption className="sr-only">
          All trains on this route, sorted by departure time
        </caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">
              Train
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              From
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              Dep
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              To
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              Arr
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              Duration
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              Km
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              Seats
            </th>
          </tr>
        </thead>
        <tbody>
          {trains.map((train) => {
            const searchHref = `/?from=${train.from.stationCode}&to=${train.to.stationCode}&fromName=${encodeURIComponent(train.from.stationName)}&toName=${encodeURIComponent(train.to.stationName)}&utm_source=route_page&utm_medium=table&utm_campaign=${campaign}`;
            return (
              <tr
                key={train.number}
                className="border-t border-slate-100 align-top"
              >
                <td className="px-3 py-3">
                  <Link
                    href={`/trains/${buildTrainSlug(train.number, train.name)}`}
                    className="font-semibold text-slate-900 hover:text-blue-700 hover:underline"
                  >
                    {train.name}
                  </Link>
                  <p className="text-xs text-slate-500">{train.number}</p>
                  {train.via.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">
                      Via {train.via.join(", ")}
                    </p>
                  )}
                </td>
                <td className="px-3 py-3 text-slate-700">
                  {train.from.stationName}
                  <span className="block text-xs text-slate-500">
                    {train.from.stationCode}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                  {train.from.departureTime}
                </td>
                <td className="px-3 py-3 text-slate-700">
                  {train.to.stationName}
                  <span className="block text-xs text-slate-500">
                    {train.to.stationCode}
                    {(train.to.day ?? 1) > (train.from.day ?? 1)
                      ? ` · Day ${train.to.day}`
                      : ""}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                  {train.to.arrivalTime}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                  {formatDuration(train.durationMinutes)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                  {train.distanceKm ?? "—"}
                </td>
                <td className="px-3 py-3">
                  <Link
                    href={searchHref}
                    rel="nofollow"
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Search
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
