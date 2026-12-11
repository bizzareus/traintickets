import type { RouteData } from "@/lib/seo/routes-db";
import { listCorridorTrains, type RouteTrain } from "@/lib/seo/route-timetable";

export type { RouteTrain };

/** Every committed timetable train that stops in the origin city before the destination city. */
export async function getRouteTrains(route: RouteData): Promise<RouteTrain[]> {
  return listCorridorTrains(route.origin.slug, route.destination.slug);
}
