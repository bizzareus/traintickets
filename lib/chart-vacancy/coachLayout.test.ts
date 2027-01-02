import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCoachLayout,
  getBerthCodeMeta,
  getBerthStatus,
  getBerthTimelineSegments,
  getBestAvailableClusters,
  getFreeSpans,
  matchesBerthFilter,
  normalizeBerthCode,
  sortCoachesByPosition,
  type BerthDetail,
} from "./coachLayout";

function makeBerth(
  berthNo: number,
  berthCode: string,
  opts?: Partial<BerthDetail>,
): BerthDetail {
  return {
    cabinCoupe: null,
    cabinCoupeNameNo: null,
    berthCode,
    berthNo,
    from: "NDLS",
    to: "MMCT",
    enable: true,
    bsd: [
      { splitNo: 1, from: "NDLS", to: "KOTA", quota: "GN", occupancy: false },
      { splitNo: 2, from: "KOTA", to: "MMCT", quota: "GN", occupancy: false },
    ],
    ...opts,
  };
}

test("normalizeBerthCode normalizes IRCTC berth aliases", () => {
  assert.equal(normalizeBerthCode("lb"), "L");
  assert.equal(normalizeBerthCode("MB"), "M");
  assert.equal(normalizeBerthCode("ub"), "U");
  assert.equal(normalizeBerthCode("SL"), "SL");
  assert.equal(normalizeBerthCode("WS"), "W");
  assert.equal(normalizeBerthCode("AS"), "A");
});

test("getBerthStatus classifies vacant, partial, occupied, and disabled berths", () => {
  const vacant = makeBerth(1, "L");
  assert.equal(getBerthStatus(vacant), "vacant");

  const partial = makeBerth(2, "U", {
    bsd: [
      { splitNo: 1, from: "NDLS", to: "ABR", quota: "GN", occupancy: false },
      { splitNo: 2, from: "ABR", to: "ADI", quota: "GN", occupancy: true },
    ],
  });
  assert.equal(getBerthStatus(partial), "partial");

  const occupied = makeBerth(3, "L", {
    bsd: [
      { splitNo: 1, from: "NDLS", to: "ABR", quota: "GN", occupancy: true },
      { splitNo: 2, from: "ABR", to: "ADI", quota: "GN", occupancy: true },
    ],
  });
  assert.equal(getBerthStatus(occupied), "occupied");

  const disabled = makeBerth(4, "U", { enable: false });
  assert.equal(getBerthStatus(disabled), "disabled");
});

test("getFreeSpans and getBerthTimelineSegments merge contiguous splits", () => {
  const berth = makeBerth(11, "SL", {
    bsd: [
      { splitNo: 1, from: "NDLS", to: "JP", quota: "GN", occupancy: false },
      { splitNo: 2, from: "JP", to: "ABR", quota: "PQ", occupancy: false },
      { splitNo: 3, from: "ABR", to: "MSH", quota: "GN", occupancy: true },
      { splitNo: 4, from: "MSH", to: "ADI", quota: "RL", occupancy: false },
    ],
  });

  assert.deepEqual(getFreeSpans(berth), [
    ["NDLS", "ABR"],
    ["MSH", "ADI"],
  ]);

  assert.deepEqual(getBerthTimelineSegments(berth), [
    { from: "NDLS", to: "ABR", occupied: false, quotas: ["GN", "PQ"] },
    { from: "ABR", to: "MSH", occupied: true, quotas: ["GN"] },
    { from: "MSH", to: "ADI", occupied: false, quotas: ["RL"] },
  ]);
});

test("buildCoachLayout builds 2A 6-berth bays including trailing partial bay", () => {
  const pattern = ["L", "U", "L", "U", "SL", "SU"];
  const berths: BerthDetail[] = [];
  for (let i = 1; i <= 52; i += 1) {
    berths.push(makeBerth(i, pattern[(i - 1) % 6]));
  }

  const layout = buildCoachLayout(berths, "2A");
  assert.equal(layout.kind, "sleeper");
  assert.equal(layout.tierCount, 2);
  assert.equal(layout.bays.length, 9);
  assert.deepEqual(
    layout.bays[0].mainTop.map((b) => b.berthNo),
    [1, 2],
  );
  assert.deepEqual(
    layout.bays[0].mainBottom.map((b) => b.berthNo),
    [3, 4],
  );
  assert.deepEqual(
    layout.bays[0].side.map((b) => b.berthNo),
    [5, 6],
  );
  // Trailing partial bay (49..52)
  assert.deepEqual(
    layout.bays[8].all.map((b) => b.berthNo),
    [49, 50, 51, 52],
  );
  assert.equal(layout.berthGroupLabel[11], "Bay 2");
});

test("buildCoachLayout builds 3A / SL 8-berth bays and 3E 83-berth partial bay", () => {
  const pattern = ["L", "M", "U", "L", "M", "U", "SL", "SU"];
  const berths: BerthDetail[] = [];
  for (let i = 1; i <= 83; i += 1) {
    berths.push(makeBerth(i, pattern[(i - 1) % 8]));
  }

  const layout = buildCoachLayout(berths, "3E");
  assert.equal(layout.kind, "sleeper");
  assert.equal(layout.tierCount, 3);
  assert.equal(layout.bays.length, 11);
  assert.deepEqual(
    layout.bays[0].mainTop.map((b) => b.berthNo),
    [1, 2, 3],
  );
  assert.deepEqual(
    layout.bays[0].mainBottom.map((b) => b.berthNo),
    [4, 5, 6],
  );
  assert.deepEqual(
    layout.bays[0].side.map((b) => b.berthNo),
    [7, 8],
  );
  assert.deepEqual(
    layout.bays[10].all.map((b) => b.berthNo),
    [81, 82, 83],
  );
});

test("buildCoachLayout groups 1A cabins and coupes by cabinCoupeNameNo", () => {
  const berths: BerthDetail[] = [
    makeBerth(1, "L", { cabinCoupe: "C", cabinCoupeNameNo: "A" }),
    makeBerth(2, "U", { cabinCoupe: "C", cabinCoupeNameNo: "A" }),
    makeBerth(3, "L", { cabinCoupe: "C", cabinCoupeNameNo: "A" }),
    makeBerth(4, "U", { cabinCoupe: "C", cabinCoupeNameNo: "A" }),
    makeBerth(5, "L", { cabinCoupe: "E", cabinCoupeNameNo: "B" }),
    makeBerth(6, "U", { cabinCoupe: "E", cabinCoupeNameNo: "B" }),
  ];

  const layout = buildCoachLayout(berths, "1A");
  assert.equal(layout.kind, "cabin");
  assert.equal(layout.cabins.length, 2);
  assert.equal(layout.cabins[0].label, "Cabin A");
  assert.equal(layout.cabins[0].kind, "cabin");
  assert.equal(layout.cabins[1].label, "Coupe B");
  assert.equal(layout.cabins[1].kind, "coupe");
  assert.equal(layout.berthGroupLabel[5], "Coupe B");
});

test("buildCoachLayout builds Chair Car (CC 3+2) and Executive (EC 2+2) rows", () => {
  const ccPattern = ["W", "M", "A", "A", "W"];
  const ccSeats = Array.from({ length: 10 }, (_, idx) =>
    makeBerth(idx + 1, ccPattern[idx % 5]),
  );
  const ccLayout = buildCoachLayout(ccSeats, "CC");
  assert.equal(ccLayout.kind, "seating");
  assert.equal(ccLayout.leftCount, 3);
  assert.equal(ccLayout.rightCount, 2);
  assert.equal(ccLayout.rows.length, 2);
  assert.equal(ccLayout.rows[0].left.length, 3);
  assert.equal(ccLayout.rows[0].right.length, 2);
  assert.equal(getBerthCodeMeta("M", true).label, "Middle Seat");

  const ecPattern = ["W", "A", "A", "W"];
  const ecSeats = Array.from({ length: 8 }, (_, idx) =>
    makeBerth(idx + 1, ecPattern[idx % 4]),
  );
  const ecLayout = buildCoachLayout(ecSeats, "EC");
  assert.equal(ecLayout.kind, "seating");
  assert.equal(ecLayout.leftCount, 2);
  assert.equal(ecLayout.rightCount, 2);
  assert.equal(ecLayout.rows.length, 2);
});

test("matchesBerthFilter and getBestAvailableClusters filter and rank bays", () => {
  const b1 = makeBerth(1, "L");
  const b2 = makeBerth(2, "U");
  const b3 = makeBerth(3, "L", {
    bsd: [
      { splitNo: 1, from: "NDLS", to: "MMCT", quota: "GN", occupancy: true },
    ],
  });
  const b4 = makeBerth(4, "U", {
    bsd: [
      { splitNo: 1, from: "NDLS", to: "KOTA", quota: "GN", occupancy: false },
      { splitNo: 2, from: "KOTA", to: "MMCT", quota: "GN", occupancy: true },
    ],
  });

  assert.equal(matchesBerthFilter(b1, "lower"), true);
  assert.equal(matchesBerthFilter(b2, "lower"), false);
  assert.equal(matchesBerthFilter(b3, "lower"), false);
  assert.equal(matchesBerthFilter(b4, "vacant"), false);
  assert.equal(matchesBerthFilter(b4, "available"), true);

  const layout = buildCoachLayout([b1, b2, b3, b4], "2A");
  const clusters = getBestAvailableClusters(layout);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].label, "Bay 1");
  assert.deepEqual(clusters[0].berthNos, [1, 2, 4]);
});

test("sortCoachesByPosition orders coaches from engine to rear", () => {
  const sorted = sortCoachesByPosition([
    {
      coachName: "B2",
      classCode: "3A",
      positionFromEngine: 5,
      vacantBerths: 2,
    },
    {
      coachName: "A1",
      classCode: "2A",
      positionFromEngine: 2,
      vacantBerths: 9,
    },
    {
      coachName: "H1",
      classCode: "1A",
      positionFromEngine: 1,
      vacantBerths: 0,
    },
  ]);
  assert.deepEqual(
    sorted.map((c) => c.coachName),
    ["H1", "A1", "B2"],
  );
});
