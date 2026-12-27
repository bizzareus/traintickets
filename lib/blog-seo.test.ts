import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BLOG_SOURCES,
  prepareBlogMarkdown,
  prepareSorankArticleHtml,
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

test("prepareSorankArticleHtml - adds missing dimensions to Sorank illustrations and preserves sized screenshots", () => {
  const html = [
    '<img src="https://example.supabase.co/storage/v1/object/public/article-images/article-abc-img-1.webp" alt="Illus" />',
    '<img src="https://example.supabase.co/storage/v1/object/public/article-images/profiles/homepage/shot.webp" alt="Shot" width="1440" height="810">',
  ].join("\n");
  const prepared = prepareSorankArticleHtml(html);
  assert.match(
    prepared,
    /article-abc-img-1\.webp" alt="Illus" width="1536" height="864" loading="lazy" decoding="async" \/>/,
  );
  assert.match(
    prepared,
    /shot\.webp" alt="Shot" width="1440" height="810" loading="lazy" decoding="async">/,
  );
});
