import test from "node:test";
import assert from "node:assert/strict";
import {
  formatLlmsGuideBodies,
  formatLlmsGuideLinks,
  type PublicBlogEntry,
} from "./blog-discovery";

const entry: PublicBlogEntry = {
  slug: "sorank-guide",
  title: "Sorank Guide",
  description: "A published guide.",
  url: "https://lastberth.com/blog/sorank-guide",
  publishedAt: "2026-01-31T10:00:00+00:00",
  updatedAt: "2026-02-02T12:00:00+00:00",
  bodyText: "Full article body for AI readers.",
};

test("llms.txt guide links include title, URL, and description", () => {
  const text = formatLlmsGuideLinks([entry]);
  assert.match(
    text,
    /\[Sorank Guide\]\(https:\/\/lastberth.com\/blog\/sorank-guide\)/,
  );
  assert.match(text, /A published guide/);
});

test("llms-full.txt guide bodies include the article text", () => {
  const text = formatLlmsGuideBodies([entry]);
  assert.match(text, /Full article body for AI readers/);
  assert.match(text, /Updated: 2026-02-02T12:00:00\+00:00/);
});
