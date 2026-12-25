import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BLOG_SOURCES,
  prepareBlogMarkdown,
  resolveBlogSources,
} from "./blog-seo";

test("resolveBlogSources - falls back to official citations", () => {
  assert.deepEqual(resolveBlogSources([]), [...DEFAULT_BLOG_SOURCES]);
  assert.deepEqual(resolveBlogSources(["https://example.com"]), [
    "https://example.com",
  ]);
});

test("prepareBlogMarkdown - rewrites dead IRCTC URLs and emails", () => {
  const markdown = [
    "See [Tatkal](https://contents.irctc.co.in/en/tatkalBookingRules.html).",
    "Mail care@irctc.co.in for help.",
  ].join("\n");
  const prepared = prepareBlogMarkdown(markdown);
  assert.match(prepared, /TatkalBooking\.html/);
  assert.doesNotMatch(prepared, /tatkalBookingRules\.html/);
  assert.match(prepared, /care \[at\] irctc\.co\.in/);
  assert.doesNotMatch(prepared, /care@irctc\.co\.in/);
});
