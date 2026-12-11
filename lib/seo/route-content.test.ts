import test from "node:test";
import assert from "node:assert/strict";
import { getRouteData, getTopRoutes, listCuratedRouteSlugs } from "./routes-db";
import { getRouteTrains } from "./route-content";
import { getIndexedRoute, listIndexedRoutes } from "./route-timetable";

test("route guides use actual stations and exclude trains missing the corridor", async () => {
  const route = await getRouteData("chennai", "bengaluru");
  assert.ok(route);
  const trains = await getRouteTrains(route);
  assert.ok(
    trains.some(
      (train) =>
        train.number === "12007" &&
        train.from.stationCode === "MAS" &&
        train.to.stationCode === "SBC",
    ),
  );
  assert.ok(!trains.some((train) => train.number === "12607"));
});

test("every published route has matching timetable data", async () => {
  for (const { origin, dest } of await getTopRoutes()) {
    const route = await getRouteData(origin, dest);
    assert.ok(route);
    const trains = await getRouteTrains(route);
    assert.ok(trains.length > 0, `${origin}-to-${dest} has no valid trains`);
    for (const train of trains) {
      assert.ok(train.from.departureTime && train.to.arrivalTime);
      assert.ok(train.distanceKm === null || train.distanceKm > 0);
    }
  }
});

test("route pages list every timetable train, not only the curated sample", async () => {
  const route = await getRouteData("delhi", "mumbai");
  assert.ok(route);
  const trains = await getRouteTrains(route);
  assert.ok(trains.length > route.trainNumbers.length);
  assert.ok(trains.some((train) => train.number === "12952"));
  assert.ok(trains.every((train) => train.durationMinutes > 0));

  const indexed = listIndexedRoutes();
  assert.ok(indexed.length > listCuratedRouteSlugs().length);
  const surat = getIndexedRoute("vadodara", "surat");
  assert.ok(surat && surat.trainCount >= 50);
  assert.equal(getIndexedRoute("puri", "goa"), null);
});

test("route distance is measured between boarding and destination stations", async () => {
  const route = await getRouteData("bengaluru", "chennai");
  assert.ok(route);
  const train = (await getRouteTrains(route)).find((t) => t.number === "12008");
  assert.equal(train?.distanceKm, 361);
  assert.equal(train?.to.day, 1);
});
