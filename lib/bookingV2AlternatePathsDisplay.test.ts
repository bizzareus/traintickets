import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildAlternatePathDisplayItems,
  groupConnectingTrainTickets,
  type AlternatePathLegForPartition,
} from "./bookingV2AlternatePathsDisplay";

describe("buildAlternatePathDisplayItems", () => {
  test("collapses chained check_realtime legs on the same train", () => {
    const legs: AlternatePathLegForPartition[] = [
      {
        from: "NDLS",
        to: "CNB",
        segmentKind: "check_realtime",
        trainNumber: "12561",
      },
      {
        from: "CNB",
        to: "BSB",
        segmentKind: "check_realtime",
        trainNumber: "12561",
      },
      {
        from: "BSB",
        to: "PNBE",
        segmentKind: "confirmed",
        trainNumber: "05585",
      },
    ];

    const items = buildAlternatePathDisplayItems(legs);
    assert.equal(items.length, 2);
    assert.equal(items[0].kind, "collapsed");
    if (items[0].kind === "collapsed") {
      assert.equal(items[0].from, "NDLS");
      assert.equal(items[0].to, "BSB");
      assert.equal(items[0].legs.length, 2);
    }
    assert.equal(items[1].kind, "single");
  });

  test("does not merge chained check_realtime legs across different connecting trains", () => {
    const legs: AlternatePathLegForPartition[] = [
      {
        from: "NDLS",
        to: "CNB",
        segmentKind: "check_realtime",
        trainNumber: "12561",
      },
      {
        from: "CNB",
        to: "BSB",
        segmentKind: "check_realtime",
        trainNumber: "12561",
      },
      {
        from: "BSB",
        to: "DDU",
        segmentKind: "check_realtime",
        trainNumber: "05585",
      },
      {
        from: "DDU",
        to: "PNBE",
        segmentKind: "check_realtime",
        trainNumber: "05585",
      },
    ];

    const items = buildAlternatePathDisplayItems(legs);
    assert.equal(items.length, 2);
    assert.deepEqual(
      items.map((item) =>
        item.kind === "collapsed"
          ? {
              kind: item.kind,
              from: item.from,
              to: item.to,
              train: item.legs[0].trainNumber,
            }
          : null,
      ),
      [
        { kind: "collapsed", from: "NDLS", to: "BSB", train: "12561" },
        { kind: "collapsed", from: "BSB", to: "PNBE", train: "05585" },
      ],
    );
  });
});

describe("groupConnectingTrainTickets", () => {
  test("groups train 22590 A-B and B-C into one ticket, then the next train", () => {
    const legs: AlternatePathLegForPartition[] = [
      {
        from: "HDP",
        to: "MMR",
        segmentKind: "confirmed",
        trainNumber: "22590",
      },
      {
        from: "MMR",
        to: "BSL",
        segmentKind: "check_realtime",
        trainNumber: "22590",
      },
      { from: "BSL", to: "ET", segmentKind: "confirmed", trainNumber: "12627" },
      {
        from: "ET",
        to: "NGP",
        segmentKind: "check_realtime",
        trainNumber: "12627",
      },
    ];

    const groups = groupConnectingTrainTickets(
      buildAlternatePathDisplayItems(legs),
    );
    assert.ok(groups);
    assert.equal(groups.length, 2);
    assert.deepEqual(
      groups.map((group) => ({
        trainNumber: group.trainNumber,
        from: group.from,
        to: group.to,
        labels: group.segments.map((segment) => segment.label),
      })),
      [
        {
          trainNumber: "22590",
          from: "HDP",
          to: "BSL",
          labels: ["A-B", "B-C"],
        },
        {
          trainNumber: "12627",
          from: "BSL",
          to: "NGP",
          labels: ["C-D", "D-E"],
        },
      ],
    );
  });

  test("leaves a single-train path ungrouped", () => {
    const legs: AlternatePathLegForPartition[] = [
      {
        from: "HDP",
        to: "MMR",
        segmentKind: "confirmed",
        trainNumber: "22590",
      },
      {
        from: "MMR",
        to: "BSL",
        segmentKind: "confirmed",
        trainNumber: "22590",
      },
    ];
    assert.equal(
      groupConnectingTrainTickets(buildAlternatePathDisplayItems(legs)),
      null,
    );
  });

  test("leaves legs without train numbers ungrouped", () => {
    const legs: AlternatePathLegForPartition[] = [
      { from: "ORIG", to: "MID", segmentKind: "confirmed" },
      { from: "MID", to: "DEST", segmentKind: "confirmed" },
    ];
    assert.equal(
      groupConnectingTrainTickets(buildAlternatePathDisplayItems(legs)),
      null,
    );
  });
});
