import assert from "node:assert/strict";
import { test } from "node:test";
import { flightBannerInsertIndex } from "./flights";

test("flightBannerInsertIndex keeps the banner inside the middle of the list", () => {
  assert.equal(
    flightBannerInsertIndex(0, () => 0.5),
    0,
  );
  assert.equal(
    flightBannerInsertIndex(1, () => 0.5),
    1,
  );
  assert.equal(
    flightBannerInsertIndex(2, () => 0),
    1,
  );
  assert.equal(
    flightBannerInsertIndex(2, () => 1),
    1,
  );

  for (const count of [3, 6, 9, 10, 15]) {
    const min = Math.max(1, Math.floor(count / 3));
    const max = Math.min(count - 1, Math.ceil((count * 2) / 3));
    assert.equal(
      flightBannerInsertIndex(count, () => 0),
      min,
    );
    assert.equal(
      flightBannerInsertIndex(count, () => 1),
      max,
    );
    const mid = flightBannerInsertIndex(count, () => 0.5);
    assert.ok(mid >= min && mid <= max);
  }
});
