import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateAvailableSeatsByDate,
  buildMonthCalendarCells,
  buildTrainSearchUrl,
  canNavigateMonth,
  formatMonthYearLabel,
  monthStartYmd,
  shiftMonthYmd,
} from "./trainSeatCalendar";

test("aggregateAvailableSeatsByDate sums available seats across classes per day", () => {
  const map = aggregateAvailableSeatsByDate([
    { date: "2026-12-12", status: "AVAILABLE-0010" },
    { date: "2026-12-12", status: "AVAILABLE-0005" },
    { date: "2026-12-12", status: "REGRET" },
    { date: "2026-12-13", status: "WL 12" },
    { date: "2026-12-14", status: "CURR_AVBL 3" },
  ]);

  assert.equal(map.get("2026-12-12")?.availableCount, 15);
  assert.equal(map.get("2026-12-12")?.hasCachedStatus, true);
  assert.equal(map.get("2026-12-13")?.availableCount, 0);
  assert.equal(map.get("2026-12-13")?.hasCachedStatus, true);
  assert.equal(map.get("2026-12-14")?.availableCount, 3);
  assert.equal(map.has("2026-12-15"), false);
});

test("buildTrainSearchUrl includes from, to, date and optional names", () => {
  assert.equal(
    buildTrainSearchUrl({
      from: "gaya",
      to: "hwh",
      date: "2026-12-20",
      fromName: "Gaya Jn",
      toName: "Howrah Jn",
    }),
    "/?from=GAYA&to=HWH&date=2026-12-20&fromName=Gaya+Jn&toName=Howrah+Jn",
  );
});

test("month helpers format and shift calendar months", () => {
  assert.equal(monthStartYmd("2026-12-15"), "2026-12-01");
  assert.equal(shiftMonthYmd("2026-12-01", 1), "2027-01-01");
  assert.equal(shiftMonthYmd("2026-12-01", -1), "2026-11-01");
  assert.equal(formatMonthYearLabel("2026-12-01"), "December 2026");
});

test("buildMonthCalendarCells pads to full weeks and marks booking window", () => {
  const now = new Date("2026-12-11T06:30:00.000Z"); // midday IST Dec 11
  const cells = buildMonthCalendarCells("2026-12-01", now);
  assert.equal(cells.length % 7, 0);
  const firstReal = cells.find((c) => c.date === "2026-12-01");
  assert.ok(firstReal);
  assert.equal(firstReal?.day, 1);
  assert.equal(firstReal?.inBookingWindow, false); // past relative to Dec 11
  const today = cells.find((c) => c.date === "2026-12-11");
  assert.equal(today?.inBookingWindow, true);
});

test("canNavigateMonth blocks months fully outside booking window", () => {
  const now = new Date("2026-12-11T06:30:00.000Z");
  assert.equal(canNavigateMonth("2026-12-01", -1, now), false);
  assert.equal(canNavigateMonth("2026-12-01", 1, now), true);
});
