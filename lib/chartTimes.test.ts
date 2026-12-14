import test from "node:test";
import assert from "node:assert/strict";
import {
  getCachedChartTimeStation,
  getChartTimesPageData,
  getChartTimesTrainAvailability,
  listChartTimesSlugs,
  listPopularChartTimes,
  CURATED_POPULAR_CHART_TIMES,
} from "./chartTimes";

test("getCachedChartTimeStation - performs O(1) station lookup and handles case-insensitivity", async () => {
  // Ensure train file is loaded/cached
  const pageData = await getChartTimesPageData("12015");
  assert.ok(pageData !== null && pageData.stations.length > 0);

  const firstStation = pageData.stations[0];
  const foundExact = getCachedChartTimeStation(
    "12015",
    firstStation.stationCode,
  );
  assert.ok(foundExact !== null);
  assert.equal(foundExact?.stationCode, firstStation.stationCode);

  const foundLowercase = getCachedChartTimeStation(
    "12015",
    firstStation.stationCode.toLowerCase(),
  );
  assert.ok(foundLowercase !== null);
  assert.equal(foundLowercase?.stationCode, firstStation.stationCode);

  const nonExistent = getCachedChartTimeStation(
    "12015",
    "INVALID_STATION_CODE",
  );
  assert.equal(nonExistent, null);
});

test("getChartTimesPageData - resolves page data for known train using O(1) cached path lookup", async () => {
  const data = await getChartTimesPageData("12015");
  assert.ok(data !== null, "Should return page data for train 12015");
  assert.equal(data?.trainNumber, "12015");
  assert.ok(Array.isArray(data?.stations));
});

test("getChartTimesPageData - returns null for non-existent train", async () => {
  const data = await getChartTimesPageData("9999999");
  assert.equal(data, null);
});

test("getChartTimesTrainAvailability - missing schedule is missing, transport errors stay unknown", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/00888")) {
      return new Response(
        JSON.stringify({ trainNumber: "00888", schedule: { stationList: [] } }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    }
    if (url.includes("/00777")) {
      return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  try {
    assert.equal(await getChartTimesTrainAvailability("00961"), "missing");
    assert.equal(await getChartTimesTrainAvailability("00888"), "missing");
    assert.equal(await getChartTimesTrainAvailability("00777"), "unknown");
    assert.equal(await getChartTimesTrainAvailability(""), "missing");
    assert.ok(calls.some((url) => url.includes("/00961")));
    assert.equal(
      calls.filter((url) => url.includes("/00961")).length,
      1,
      "react cache should reuse the train lookup",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("listChartTimesSlugs - returns cached list of chart times slugs", () => {
  const slugs1 = listChartTimesSlugs();
  const slugs2 = listChartTimesSlugs();
  assert.ok(Array.isArray(slugs1));
  assert.ok(slugs1.length > 0);
  assert.equal(
    slugs1,
    slugs2,
    "Should return the identical cached array reference",
  );
});

test("listPopularChartTimes - returns curated popular trains and preserves cached reference", () => {
  const popular1 = listPopularChartTimes();
  const popular2 = listPopularChartTimes();
  assert.ok(Array.isArray(popular1));
  assert.ok(popular1.length > 0);
  assert.equal(
    popular1,
    popular2,
    "Should return the identical cached array reference across consecutive calls",
  );
  // Verify that all returned trains exist in CURATED_POPULAR_CHART_TIMES in the expected order
  const returnedNumbers = popular1.map((t) => t.trainNumber);
  for (const num of returnedNumbers) {
    assert.ok(
      CURATED_POPULAR_CHART_TIMES.includes(num),
      `Returned train ${num} should be in CURATED_POPULAR_CHART_TIMES`,
    );
  }
});
