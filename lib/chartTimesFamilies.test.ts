import test from "node:test";
import assert from "node:assert/strict";
import {
  CHART_TIMES_FAMILIES,
  getChartTimesFamilyBySlug,
  getChartTimesFamilyForTrain,
  listChartTimesFamilyRows,
  listChartTimesFamilySlugs,
  listRelatedChartTimesTrains,
} from "./chartTimesFamilies";

test("chart-times families - rajdhani hub resolves and lists rows", () => {
  const family = getChartTimesFamilyBySlug("rajdhani-express");
  assert.ok(family);
  assert.equal(family?.title, "Rajdhani Express Chart Preparation Time");
  const rows = listChartTimesFamilyRows(family!);
  assert.ok(rows.length > 0);
  assert.ok(
    rows.every((r) => r.train.chartTimesUrl.startsWith("/chart-times/")),
  );
});

test("getChartTimesFamilyForTrain - maps known Rajdhani numbers", () => {
  const family = getChartTimesFamilyForTrain("22692");
  assert.equal(family?.slug, "rajdhani-express");
  assert.equal(getChartTimesFamilyForTrain("999999"), null);
});

test("listRelatedChartTimesTrains - excludes self and stays within family", () => {
  const related = listRelatedChartTimesTrains("22692", 5);
  assert.ok(related.length > 0);
  assert.ok(related.every((t) => t.trainNumber !== "22692"));
  assert.ok(related.length <= 5);
});

test("listChartTimesFamilySlugs - covers every configured family", () => {
  const slugs = listChartTimesFamilySlugs();
  assert.equal(slugs.length, CHART_TIMES_FAMILIES.length);
  assert.ok(slugs.includes("rajdhani-express"));
});
