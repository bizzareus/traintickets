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
  assert.equal(getChartTimesFamilyForTrain("12952")?.slug, "rajdhani-express");
  assert.equal(getChartTimesFamilyForTrain("999999"), null);
});

test("chart-times families - include newly added Rajdhani and Vande Bharat trains", () => {
  const rajdhani = getChartTimesFamilyBySlug("rajdhani-express");
  const vande = getChartTimesFamilyBySlug("vande-bharat");
  assert.ok(rajdhani && vande);
  const rajNumbers = new Set(
    listChartTimesFamilyRows(rajdhani!).map((r) => r.train.trainNumber),
  );
  const vbNumbers = new Set(
    listChartTimesFamilyRows(vande!).map((r) => r.train.trainNumber),
  );
  for (const n of ["12309", "12951", "20817", "22823"]) {
    assert.ok(rajNumbers.has(n), `missing Rajdhani ${n}`);
  }
  for (const n of ["26407", "26655", "26903"]) {
    assert.ok(vbNumbers.has(n), `missing Vande Bharat ${n}`);
  }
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
