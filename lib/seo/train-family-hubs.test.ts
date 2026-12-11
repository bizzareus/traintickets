import test from "node:test";
import assert from "node:assert/strict";
import { TRAIN_FAMILY_HUBS, listTrainFamilyRows } from "./train-family-hubs";
import { getTopRoutes } from "./routes-db";

test("train family hubs list scheduled rakes from the timetable", () => {
  for (const hub of TRAIN_FAMILY_HUBS) {
    const rows = listTrainFamilyRows(hub.slug);
    assert.ok(rows.length > 10, `${hub.slug} should list timetable rakes`);
    assert.ok(rows.every((row) => !row.trainNumber.startsWith("0")));
    assert.ok(rows.every((row) => row.chartUrl.includes("/chart-times/")));
    assert.ok(
      rows.every((row) =>
        row.confirmedUrl.includes("/train/confirmed_tickets/"),
      ),
    );
  }
});

test("published route directory covers the expanded city pairs", async () => {
  const routes = await getTopRoutes();
  assert.ok(routes.length >= 100);
  const slugs = new Set(
    routes.map((route) => `${route.origin}-to-${route.dest}`),
  );
  for (const slug of [
    "delhi-to-agra",
    "mumbai-to-goa",
    "chennai-to-coimbatore",
    "kolkata-to-siliguri",
  ]) {
    assert.equal(slugs.has(slug), true, slug);
  }
});
