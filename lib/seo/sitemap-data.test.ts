import test from "node:test";
import assert from "node:assert/strict";
import { buildSitemapBucket, serializeUrlset } from "./sitemap-data";

test("buildSitemapBucket(chart-times) - uses per-train generatedAt timestamps instead of uniform clock", async () => {
  const entries = await buildSitemapBucket("chart-times");
  assert.ok(entries.length > 0, "Expected published chart-times entries");

  const withDates = entries.filter((e) => e.lastModified instanceof Date);
  assert.ok(withDates.length > 0, "Expected valid generatedAt dates");

  const uniqueDates = new Set(
    withDates.map((e) => (e.lastModified as Date).toISOString()),
  );
  assert.ok(
    uniqueDates.size > 1,
    "Expected distinct generatedAt timestamps across chart-times entries",
  );
});

test("buildSitemapBucket(confirmed-tickets) lists confirmed-ticket URLs", async () => {
  const entries = await buildSitemapBucket("confirmed-tickets");
  assert.ok(entries.length > 100);
  assert.ok(
    entries.every((entry) => entry.url.includes("/train/confirmed_tickets/")),
  );
});

test("buildSitemapBucket(food-menu) and (trains) - omit synthetic lastModified when no real date exists", async () => {
  const [foodEntries, trainEntries] = await Promise.all([
    buildSitemapBucket("food-menu"),
    buildSitemapBucket("trains"),
  ]);
  assert.ok(foodEntries.length > 0);
  assert.ok(trainEntries.length > 0);
  assert.ok(foodEntries.every((e) => e.lastModified === undefined));
  assert.ok(trainEntries.every((e) => e.lastModified === undefined));

  const xml = serializeUrlset(trainEntries.slice(0, 3));
  assert.ok(!xml.includes("<lastmod>"));
});

test("buildSitemapBucket(pages) - includes hreflang alternates for chart-vacancy", async () => {
  const entries = await buildSitemapBucket("pages");
  const en = entries.find(
    (e) => e.url.endsWith("/chart-vacancy") && !e.url.includes("/hi/"),
  );
  const hi = entries.find((e) => e.url.endsWith("/hi/chart-vacancy"));
  assert.ok(en?.alternates?.languages?.hi?.endsWith("/hi/chart-vacancy"));
  assert.ok(
    en?.alternates?.languages?.["x-default"]?.endsWith("/chart-vacancy"),
  );
  assert.ok(hi?.alternates?.languages?.en?.endsWith("/chart-vacancy"));
});
