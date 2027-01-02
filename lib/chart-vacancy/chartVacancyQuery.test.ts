import test from "node:test";
import assert from "node:assert/strict";
import {
  canAutoLoadChartVacancy,
  chartVacancyMinOffsetDays,
  parseChartVacancyQuery,
} from "./chartVacancyQuery";

test("parseChartVacancyQuery reads train, date, and boarding station", () => {
  const query = parseChartVacancyQuery(
    new URLSearchParams("trainNo=12015&date=2027-01-03&from=ndls&to=aii"),
  );
  assert.deepEqual(query, {
    trainNo: "12015",
    date: "2027-01-03",
    from: "NDLS",
    to: "AII",
  });
  assert.equal(canAutoLoadChartVacancy(query), true);
});

test("parseChartVacancyQuery accepts aliases and rejects invalid values", () => {
  const query = parseChartVacancyQuery(
    new URLSearchParams("train=99&date=03-01-2027&boarding=NDLS"),
  );
  assert.equal(query.trainNo, null);
  assert.equal(query.date, null);
  assert.equal(query.from, "NDLS");
  assert.equal(canAutoLoadChartVacancy(query), false);
});

test("chartVacancyMinOffsetDays opens the picker for a past deep-link date", () => {
  assert.equal(chartVacancyMinOffsetDays("2027-01-01", "2027-01-03"), -2);
  assert.equal(chartVacancyMinOffsetDays("2027-01-03", "2027-01-03"), 0);
  assert.equal(chartVacancyMinOffsetDays(null, "2027-01-03"), 0);
});
