/**
 * Shapes alternate-path legs for the booking v2 modal.
 *
 * Any contiguous run of ≥2 consecutive `check_realtime` legs that chain
 * (leg[i].to === leg[i+1].from) is collapsed into a single "unavailable
 * segment" display item showing the span from the first leg's origin to the
 * last leg's destination.  A lone `check_realtime` hop is kept as-is.
 *
 * This produces a flat list of `AlternatePathDisplayItem`s ready to render
 * directly — one card per item.
 */

export type AlternatePathLegForPartition = {
  from: string;
  to: string;
  segmentKind: "confirmed" | "check_realtime";
  trainNumber?: string | null;
};

/** A single leg shown as one card (confirmed or lone check_realtime). */
export type AlternatePathDisplayItemSingle<
  T extends AlternatePathLegForPartition,
> = {
  kind: "single";
  leg: T;
};

/**
 * A collapsed span of ≥2 chained `check_realtime` legs shown as one merged
 * "no tickets" card spanning `from` → `to`.
 */
export type AlternatePathDisplayItemCollapsed<
  T extends AlternatePathLegForPartition,
> = {
  kind: "collapsed";
  from: string;
  to: string;
  /** Original legs making up this span, for timing aggregation. */
  legs: T[];
};

export type AlternatePathDisplayItem<T extends AlternatePathLegForPartition> =
  AlternatePathDisplayItemSingle<T> | AlternatePathDisplayItemCollapsed<T>;

/** One train's tickets inside a connecting journey, in ride order. */
export type ConnectingTrainTicketGroup<T extends AlternatePathLegForPartition> =
  {
    trainNumber: string;
    from: string;
    to: string;
    /** A-B, B-C, … continuing across the whole connecting journey. */
    segments: Array<{ label: string; item: AlternatePathDisplayItem<T> }>;
  };

const TICKET_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function normCode(s: string): string {
  return s.trim().toUpperCase();
}

export function alternatePathItemSpan<T extends AlternatePathLegForPartition>(
  item: AlternatePathDisplayItem<T>,
): { from: string; to: string } {
  return item.kind === "single"
    ? { from: item.leg.from, to: item.leg.to }
    : { from: item.from, to: item.to };
}

export function alternatePathItemTrainNumber<
  T extends AlternatePathLegForPartition,
>(item: AlternatePathDisplayItem<T>): string {
  const raw =
    item.kind === "single" ? item.leg.trainNumber : item.legs[0]?.trainNumber;
  return (raw ?? "").trim();
}

/** Segment ticket name: 0 → "A-B", 1 → "B-C". */
export function ticketSegmentLabel(index: number): string {
  const letter = (n: number) => TICKET_LETTERS[n] ?? String(n + 1);
  return `${letter(index)}-${letter(index + 1)}`;
}

/**
 * When a result mixes two or more trains, group consecutive same-train
 * segments into one ticket per train. A single-train alternate path (or any
 * leg missing a train number) stays ungrouped.
 */
export function groupConnectingTrainTickets<
  T extends AlternatePathLegForPartition,
>(
  items: AlternatePathDisplayItem<T>[],
): ConnectingTrainTicketGroup<T>[] | null {
  if (items.length < 2) return null;
  const trainNumbers = items.map(alternatePathItemTrainNumber);
  if (trainNumbers.some((trainNumber) => !trainNumber)) return null;
  if (new Set(trainNumbers).size < 2) return null;

  const groups: ConnectingTrainTicketGroup<T>[] = [];
  items.forEach((item, index) => {
    const trainNumber = trainNumbers[index];
    const span = alternatePathItemSpan(item);
    const segment = { label: ticketSegmentLabel(index), item };
    const last = groups[groups.length - 1];
    if (last?.trainNumber === trainNumber) {
      last.to = span.to;
      last.segments.push(segment);
      return;
    }
    groups.push({
      trainNumber,
      from: span.from,
      to: span.to,
      segments: [segment],
    });
  });

  return groups;
}

/**
 * Convert a legs array into a flat sequence of display items, collapsing
 * any contiguous chain of ≥2 `check_realtime` legs into a single item.
 */
export function buildAlternatePathDisplayItems<
  T extends AlternatePathLegForPartition,
>(legs: T[]): AlternatePathDisplayItem<T>[] {
  const items: AlternatePathDisplayItem<T>[] = [];
  let i = 0;

  while (i < legs.length) {
    const leg = legs[i];

    if (leg.segmentKind !== "check_realtime") {
      items.push({ kind: "single", leg });
      i++;
      continue;
    }

    // Walk forward to find the longest chained run of check_realtime legs on the same train.
    let end = i; // inclusive index of last leg in the run
    for (let j = i + 1; j < legs.length; j++) {
      const next = legs[j];
      if (next.segmentKind !== "check_realtime") break;
      if (
        (legs[j - 1].trainNumber ?? "").trim() !==
        (next.trainNumber ?? "").trim()
      ) {
        break;
      }
      if (normCode(legs[j - 1].to) !== normCode(next.from)) break;
      end = j;
    }

    const runLegs = legs.slice(i, end + 1);

    if (runLegs.length >= 2) {
      // Collapse the whole chain into one card.
      items.push({
        kind: "collapsed",
        from: runLegs[0].from,
        to: runLegs[runLegs.length - 1].to,
        legs: runLegs,
      });
    } else {
      // Single unavailable hop — keep as-is.
      items.push({ kind: "single", leg });
    }

    i = end + 1;
  }

  return items;
}

// ---------------------------------------------------------------------------
// Legacy export kept for backward-compat with existing e2e tests that assert
// on the old "collapsed suffix" shape.  New code should use
// `buildAlternatePathDisplayItems` instead.
// ---------------------------------------------------------------------------

export type AlternatePathLegsModalPartition<
  T extends AlternatePathLegForPartition,
> =
  | { mode: "flat"; legs: T[] }
  | {
      mode: "collapsed";
      /** Legs shown individually before the merged realtime tail. */
      confirmedPrefix: T[];
      fromLastConfirmedStopToDestination: { from: string; to: string };
    };

function findCollapsibleRealtimeSuffixStart<
  T extends AlternatePathLegForPartition,
>(legs: T[], dest: string): number | null {
  const n = legs.length;
  if (n === 0) return null;
  const d = normCode(dest);
  const last = legs[n - 1];
  if (normCode(last.to) !== d) return null;
  if (last.segmentKind !== "check_realtime") return null;

  let start = n - 1;
  for (let i = n - 2; i >= 0; i--) {
    if (legs[i].segmentKind !== "check_realtime") break;
    if (normCode(legs[i].to) !== normCode(legs[i + 1].from)) break;
    start = i;
  }
  return start;
}

export function partitionAlternatePathLegsForModal<
  T extends AlternatePathLegForPartition,
>(
  legs: T[],
  journeyDestinationCode: string,
): AlternatePathLegsModalPartition<T> {
  const dest = journeyDestinationCode.trim();
  if (legs.length === 0) {
    return { mode: "flat", legs: [] };
  }

  const start = findCollapsibleRealtimeSuffixStart(legs, dest);
  if (start === null) {
    return { mode: "flat", legs };
  }

  const confirmedPrefix = legs.slice(0, start);
  const suffix = legs.slice(start);
  const from = suffix[0].from;
  const to = suffix[suffix.length - 1].to;

  return {
    mode: "collapsed",
    confirmedPrefix,
    fromLastConfirmedStopToDestination: { from, to },
  };
}
