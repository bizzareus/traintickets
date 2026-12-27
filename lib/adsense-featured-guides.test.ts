import test from "node:test";
import assert from "node:assert/strict";
import {
  FEATURED_GUIDE_SLUGS,
  listFeaturedGuides,
} from "./adsense-featured-guides";

test("listFeaturedGuides returns evergreen posts in declared order", () => {
  const guides = listFeaturedGuides();
  assert.ok(guides.length >= 6, "expected most featured guides to resolve");
  assert.equal(guides[0]?.slug, FEATURED_GUIDE_SLUGS[0]);
  for (const guide of guides) {
    assert.ok(guide.title.length > 10);
    assert.ok(guide.description.length > 40);
    assert.ok(guide.readingTimeMinutes >= 1);
  }
});

test("listFeaturedGuides skips unknown slugs", () => {
  const guides = listFeaturedGuides([
    "does-not-exist",
    FEATURED_GUIDE_SLUGS[0],
  ]);
  assert.equal(guides.length, 1);
  assert.equal(guides[0]?.slug, FEATURED_GUIDE_SLUGS[0]);
});
