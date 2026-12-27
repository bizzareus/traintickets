import assert from "node:assert/strict";
import { test } from "node:test";
import { getHomeStrings, isHomeLang } from "./home-i18n";

test("getHomeStrings - loads English base strings correctly", () => {
  const en = getHomeStrings("en");
  assert.ok(en);
  assert.ok(en.hero);
  assert.ok(en.hero.titleLead);
  assert.ok(en.hero.titleHighlight);
});

test("getHomeStrings - loads Hindi translations and falls back to English for missing keys", () => {
  const hi = getHomeStrings("hi");
  assert.ok(hi);
  assert.ok(hi.hero);
  assert.equal(typeof hi.hero.titleLead, "string");
});

test("getHomeStrings - falls back to English for unknown language code", () => {
  const unknownLang = getHomeStrings("unknown_lang_code");
  const en = getHomeStrings("en");
  assert.deepEqual(unknownLang, en);
});

test("getHomeStrings - returns cached reference on consecutive calls", () => {
  const call1 = getHomeStrings("hi");
  const call2 = getHomeStrings("hi");
  assert.strictEqual(call1, call2);
});

test("getHomeStrings - every homepage locale translates the landing copy", () => {
  const en = getHomeStrings("en");
  for (const lang of ["hi", "mr", "bn", "ta", "te", "ml"] as const) {
    const t = getHomeStrings(lang);
    assert.notEqual(t.landing.split.title, en.landing.split.title);
    assert.notEqual(t.landing.chrome.classLabel, en.landing.chrome.classLabel);
    assert.notEqual(t.landing.pnrSeo.faqs[0]?.q, en.landing.pnrSeo.faqs[0]?.q);
    assert.equal(t.landing.pnrSeo.faqs.length, en.landing.pnrSeo.faqs.length);
    assert.ok(t.nav.about.length > 0);
    assert.notEqual(t.nav.about, en.nav.about);
  }
});

test("isHomeLang - validates supported home languages", () => {
  assert.equal(isHomeLang("en"), true);
  assert.equal(isHomeLang("hi"), true);
  assert.equal(isHomeLang("fr"), false);
});
