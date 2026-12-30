import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLocalizedHreflang,
  buildOpenGraph,
  buildPageMetadata,
  buildTrainTripItemListJsonLd,
  buildWebPageJsonLd,
  composeMetaDescription,
  pickFittingTitle,
  resolveHtmlLang,
  shortenTrainName,
  truncateMetaDescription,
  truncateTitle,
} from "./metadata";

test("composeMetaDescription - appends longest fitting suffix when base is short", () => {
  const base =
    "1st & 2nd IRCTC reservation chart preparation times for Mandovi Express (10103) from CSMT to MAO.";
  const result = composeMetaDescription(base, [
    "Check station-by-station chart timings and post-chart vacant berths.",
    "Check station chart timings & vacant berths.",
    "Check station chart timings.",
  ]);
  assert.ok(result.length >= 120 && result.length <= 158);
  assert.ok(!result.endsWith("…"));
  assert.equal(result, `${base} Check station chart timings & vacant berths.`);
});

test("composeMetaDescription - preserves base when already within target range", () => {
  const base =
    "Compare train schedules and boarding stations from Delhi to Mumbai, then search live seat availability for your travel date.";
  const result = composeMetaDescription(base, ["Extra suffix."]);
  assert.equal(result, base);
});

test("truncateTitle - caps at word boundary without breaking mid-word", () => {
  const t = truncateTitle("Indian Railways Train Routes & Timetables", 48);
  assert.equal(t, "Indian Railways Train Routes & Timetables");
  assert.ok(!t.endsWith("…"));
});

test("buildPageMetadata - builds canonical, OG, and Twitter cards", () => {
  const meta = buildPageMetadata({
    title: "Indian Railways Train Routes & Timetables",
    description: truncateMetaDescription(
      "Browse major Indian Railways train corridors across India with schedules.",
    ),
    canonical: "/routes",
  });
  assert.equal(meta.alternates?.canonical, "/routes");
  assert.equal(
    meta.openGraph?.title,
    "Indian Railways Train Routes & Timetables | LastBerth",
  );
  assert.equal(
    meta.twitter?.title,
    "Indian Railways Train Routes & Timetables | LastBerth",
  );
});

test("buildLocalizedHreflang - emits lang, lang-IN, and x-default", () => {
  const langs = buildLocalizedHreflang(["en", "hi"], (l) =>
    l === "en" ? "/glossary" : `/glossary/${l}`,
  );
  assert.deepEqual(langs, {
    en: "/glossary",
    "en-IN": "/glossary",
    hi: "/glossary/hi",
    "hi-IN": "/glossary/hi",
    "x-default": "/glossary",
  });
});

test("buildTrainTripItemListJsonLd - maps Trip entries with url and provider", () => {
  const list = buildTrainTripItemListJsonLd({
    name: "Rajdhani Express Trains",
    baseUrl: "https://lastberth.com",
    familyLabel: "Rajdhani Express",
    limit: 1,
    trains: [
      {
        trainName: "MUMBAI RAJDHANI",
        trainNumber: "12951",
        trainDetailUrl: "/trains/12951-mumbai-rajdhani",
        originStation: { name: "Mumbai Central" },
        destinationStation: { name: "New Delhi" },
      },
      {
        trainName: "HOWRAH RAJDHANI",
        trainNumber: "12301",
        trainDetailUrl: "/trains/12301-howrah-rajdhani",
        originStation: { name: "Howrah" },
        destinationStation: { name: "New Delhi" },
      },
    ],
  });
  assert.equal(list["@type"], "ItemList");
  assert.equal(list.numberOfItems, 2);
  assert.equal(list.itemListElement.length, 1);
  assert.equal(
    list.itemListElement[0].item.url,
    "https://lastberth.com/trains/12951-mumbai-rajdhani",
  );
  assert.equal(list.itemListElement[0].item.provider.name, "Indian Railways");
});

test("buildWebPageJsonLd - connects WebPage/CollectionPage to #website", () => {
  const page = buildWebPageJsonLd({
    url: "https://lastberth.com/trains",
    name: "Trains Directory",
    description: "Indian Railways trains.",
    baseUrl: "https://lastberth.com",
    type: "CollectionPage",
    dateModified: "2026-12-08",
  });
  assert.equal(page["@type"], "CollectionPage");
  assert.equal(page["@id"], "https://lastberth.com/trains#webpage");
  assert.deepEqual(page.isPartOf, { "@id": "https://lastberth.com/#website" });
  assert.equal(page.dateModified, "2026-12-08");
});

test("pickFittingTitle - selects first candidate within max length without ellipsis", () => {
  const result = pickFittingTitle(
    [
      "Trains from Vijayawada to Visakhapatnam — Timetables",
      "Trains from Vijayawada to Visakhapatnam",
      "Vijayawada to Visakhapatnam Trains",
    ],
    48,
  );
  assert.equal(result, "Trains from Vijayawada to Visakhapatnam");
  assert.ok(!result.endsWith("…"));
});

test("shortenTrainName - compacts verbose train suffixes cleanly", () => {
  assert.equal(
    shortenTrainName("New Delhi - Varanasi Vande Bharat Express"),
    "New Delhi - Varanasi Vande Bharat",
  );
  assert.equal(
    shortenTrainName(
      "Mumbai CSMT - SMVT Bengaluru Vande Bharat Sleeper Express",
    ),
    "Mumbai CSMT - SMVT Bengaluru Vande Bharat Sleeper",
  );
});

test("resolveHtmlLang - resolves locale from localized routes and overrides", () => {
  assert.equal(resolveHtmlLang("/"), "en");
  assert.equal(resolveHtmlLang("/hi"), "hi");
  assert.equal(resolveHtmlLang("/hi/chart-vacancy"), "hi");
  assert.equal(resolveHtmlLang("/ta"), "ta");
  assert.equal(resolveHtmlLang("/blog/mr/some-slug"), "mr");
  assert.equal(resolveHtmlLang("/blog/some-english-slug"), "en");
  assert.equal(resolveHtmlLang("/glossary/te/wl"), "te");
  assert.equal(resolveHtmlLang("/glossary/wl"), "en");
  assert.equal(resolveHtmlLang("/blog/custom", "bn"), "bn");
});

test("buildOpenGraph - includes article timestamps when provided", () => {
  const og = buildOpenGraph({
    title: "Guide | LastBerth",
    description: "Description",
    url: "/blog/guide",
    type: "article",
    lang: "en",
    publishedTime: "2026-08-01",
    modifiedTime: "2026-09-15",
  }) as {
    type?: string;
    publishedTime?: string;
    modifiedTime?: string;
  };
  assert.equal(og.type, "article");
  assert.equal(og.publishedTime, "2026-08-01");
  assert.equal(og.modifiedTime, "2026-09-15");
});
