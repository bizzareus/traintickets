import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { connectionLayoverMinutes } from "../components/booking-v2/alternatePathHelpers";

describe("connectionLayoverMinutes", () => {
  test("uses boarding dates when both legs provide them", () => {
    assert.equal(
      connectionLayoverMinutes(
        {
          departureTime: "23:50",
          arrivalTime: "03:04",
          boardingDate: "2026-12-16",
        },
        { departureTime: "05:15", boardingDate: "2026-12-17" },
      ),
      131,
    );
  });

  test("wraps past midnight when dates are missing", () => {
    assert.equal(
      connectionLayoverMinutes(
        { arrivalTime: "23:00", departureTime: "20:00" },
        { departureTime: "01:30" },
      ),
      150,
    );
  });

  test("returns null when times are missing", () => {
    assert.equal(
      connectionLayoverMinutes(
        { arrivalTime: null, departureTime: "10:00" },
        { departureTime: "12:00" },
      ),
      null,
    );
  });
});
