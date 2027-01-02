export type CoachOption = {
  coachName: string;
  classCode: string;
  positionFromEngine: number;
  vacantBerths: number;
};

export type BerthSplit = {
  splitNo: number;
  from: string;
  to: string;
  quota: string;
  occupancy: boolean;
};

export type BerthDetail = {
  cabinCoupe: string | null;
  cabinCoupeNameNo: string | null;
  berthCode: string;
  berthNo: number;
  from: string;
  to: string;
  bsd: BerthSplit[];
  enable: boolean;
};

export type CoachCompositionResponse = {
  bdd: BerthDetail[];
  coachName: string;
  error: string | null;
};

export type BerthStatus = "vacant" | "partial" | "occupied" | "disabled";

export type BerthFilter = "all" | "available" | "vacant" | "lower" | "window";

export type TimelineSegment = {
  from: string;
  to: string;
  occupied: boolean;
  quotas: string[];
};

export type BerthCodeMeta = {
  code: string;
  label: string;
  shortLabel: string;
  isLower: boolean;
  isSide: boolean;
  isWindow: boolean;
};

export type SleeperBay = {
  bayIndex: number;
  label: string;
  mainTop: BerthDetail[];
  mainBottom: BerthDetail[];
  side: BerthDetail[];
  all: BerthDetail[];
};

export type CabinGroup = {
  id: string;
  label: string;
  kind: "cabin" | "coupe";
  berths: BerthDetail[];
};

export type SeatRowGroup = {
  rowIndex: number;
  label: string;
  left: BerthDetail[];
  right: BerthDetail[];
  all: BerthDetail[];
};

export type CoachSummary = {
  total: number;
  vacant: number;
  partial: number;
  occupied: number;
  disabled: number;
  available: number;
  lowerAvailable: number;
  windowAvailable: number;
};

export type CoachLayoutModel =
  | {
      kind: "sleeper";
      tierCount: 2 | 3;
      bays: SleeperBay[];
      summary: CoachSummary;
      berthGroupLabel: Record<number, string>;
    }
  | {
      kind: "cabin";
      cabins: CabinGroup[];
      summary: CoachSummary;
      berthGroupLabel: Record<number, string>;
    }
  | {
      kind: "seating";
      leftCount: number;
      rightCount: number;
      rows: SeatRowGroup[];
      summary: CoachSummary;
      berthGroupLabel: Record<number, string>;
    };

export type BayCluster = {
  label: string;
  berthNos: number[];
  vacantCount: number;
  availableCount: number;
};

const CODE_ALIAS: Record<string, string> = {
  L: "L",
  LB: "L",
  M: "M",
  MB: "M",
  U: "U",
  UB: "U",
  SL: "SL",
  SM: "SM",
  SU: "SU",
  W: "W",
  WS: "W",
  MS: "M",
  A: "A",
  AS: "A",
};

const BERTH_META: Record<string, BerthCodeMeta> = {
  L: {
    code: "L",
    label: "Lower",
    shortLabel: "LB",
    isLower: true,
    isSide: false,
    isWindow: false,
  },
  M: {
    code: "M",
    label: "Middle",
    shortLabel: "MB",
    isLower: false,
    isSide: false,
    isWindow: false,
  },
  U: {
    code: "U",
    label: "Upper",
    shortLabel: "UB",
    isLower: false,
    isSide: false,
    isWindow: false,
  },
  SL: {
    code: "SL",
    label: "Side Lower",
    shortLabel: "SL",
    isLower: true,
    isSide: true,
    isWindow: false,
  },
  SM: {
    code: "SM",
    label: "Side Middle",
    shortLabel: "SM",
    isLower: false,
    isSide: true,
    isWindow: false,
  },
  SU: {
    code: "SU",
    label: "Side Upper",
    shortLabel: "SU",
    isLower: false,
    isSide: true,
    isWindow: false,
  },
  W: {
    code: "W",
    label: "Window",
    shortLabel: "W",
    isLower: false,
    isSide: false,
    isWindow: true,
  },
  A: {
    code: "A",
    label: "Aisle",
    shortLabel: "A",
    isLower: false,
    isSide: false,
    isWindow: false,
  },
};

const SEATING_CLASSES = new Set(["CC", "EC", "EA", "EV", "2S"]);
const EXECUTIVE_SEATING_CLASSES = new Set(["EC", "EA", "EV"]);
const THREE_TIER_CLASSES = new Set(["SL", "3A", "3E"]);
const SIDE_CODES = new Set(["SL", "SM", "SU"]);

export function normalizeBerthCode(raw?: string | null): string {
  const clean = (raw ?? "").trim().toUpperCase();
  return CODE_ALIAS[clean] ?? clean;
}

export function getBerthCodeMeta(
  raw?: string | null,
  isSeating = false,
): BerthCodeMeta {
  const code = normalizeBerthCode(raw);
  if (isSeating && code === "M") {
    return {
      code: "M",
      label: "Middle Seat",
      shortLabel: "M",
      isLower: false,
      isSide: false,
      isWindow: false,
    };
  }
  return (
    BERTH_META[code] ?? {
      code: code || "S",
      label: code || "Seat",
      shortLabel: code || "S",
      isLower: false,
      isSide: false,
      isWindow: false,
    }
  );
}

export function getBerthStatus(berth: BerthDetail): BerthStatus {
  if (!berth.enable) return "disabled";
  if (!berth.bsd || berth.bsd.length === 0) return "vacant";
  const occupiedCount = berth.bsd.filter((s) => s.occupancy).length;
  if (occupiedCount === 0) return "vacant";
  if (occupiedCount === berth.bsd.length) return "occupied";
  return "partial";
}

export function isBerthAvailable(status: BerthStatus): boolean {
  return status === "vacant" || status === "partial";
}

export function getFreeSpans(berth: BerthDetail): [string, string][] {
  if (!berth.bsd || berth.bsd.length === 0) {
    return berth.enable && berth.from && berth.to
      ? [[berth.from, berth.to]]
      : [];
  }

  const spans: [string, string][] = [];
  let current: [string, string] | null = null;

  for (const split of berth.bsd) {
    if (!split.occupancy) {
      if (!current) {
        current = [split.from, split.to];
      } else {
        current[1] = split.to;
      }
    } else if (current) {
      spans.push(current);
      current = null;
    }
  }
  if (current) spans.push(current);
  return spans;
}

export function getBerthTimelineSegments(
  berth: BerthDetail,
): TimelineSegment[] {
  if (!berth.bsd || berth.bsd.length === 0) {
    if (berth.from && berth.to) {
      return [
        {
          from: berth.from,
          to: berth.to,
          occupied: !berth.enable,
          quotas: [],
        },
      ];
    }
    return [];
  }

  const segments: TimelineSegment[] = [];
  for (const split of berth.bsd) {
    const quota = split.quota?.trim();
    const prev = segments[segments.length - 1];
    if (prev && prev.occupied === split.occupancy && prev.to === split.from) {
      prev.to = split.to;
      if (quota && !prev.quotas.includes(quota)) {
        prev.quotas.push(quota);
      }
    } else {
      segments.push({
        from: split.from,
        to: split.to,
        occupied: split.occupancy,
        quotas: quota ? [quota] : [],
      });
    }
  }
  return segments;
}

export function matchesBerthFilter(
  berth: BerthDetail,
  filter: BerthFilter,
  isSeating = false,
): boolean {
  if (filter === "all") return true;
  const status = getBerthStatus(berth);
  if (filter === "vacant") return status === "vacant";
  if (filter === "available") return isBerthAvailable(status);
  const meta = getBerthCodeMeta(berth.berthCode, isSeating);
  if (filter === "lower") return isBerthAvailable(status) && meta.isLower;
  if (filter === "window") return isBerthAvailable(status) && meta.isWindow;
  return true;
}

export function sortCoachesByPosition(coaches: CoachOption[]): CoachOption[] {
  return [...coaches].sort((a, b) => {
    const posDiff =
      (a.positionFromEngine ?? Number.MAX_SAFE_INTEGER) -
      (b.positionFromEngine ?? Number.MAX_SAFE_INTEGER);
    if (posDiff !== 0) return posDiff;
    return a.coachName.localeCompare(b.coachName, undefined, { numeric: true });
  });
}

function summarizeBerths(
  berths: BerthDetail[],
  isSeating: boolean,
): CoachSummary {
  const summary: CoachSummary = {
    total: berths.length,
    vacant: 0,
    partial: 0,
    occupied: 0,
    disabled: 0,
    available: 0,
    lowerAvailable: 0,
    windowAvailable: 0,
  };

  for (const berth of berths) {
    const status = getBerthStatus(berth);
    summary[status] += 1;
    if (isBerthAvailable(status)) {
      summary.available += 1;
      const meta = getBerthCodeMeta(berth.berthCode, isSeating);
      if (meta.isLower) summary.lowerAvailable += 1;
      if (meta.isWindow) summary.windowAvailable += 1;
    }
  }

  return summary;
}

function buildSeatingLayout(
  sorted: BerthDetail[],
  cls: string,
  summary: CoachSummary,
): CoachLayoutModel {
  const leftCount = EXECUTIVE_SEATING_CLASSES.has(cls) ? 2 : 3;
  const rightCount = cls === "2S" ? 3 : 2;
  const rowSize = leftCount + rightCount;

  const rows: SeatRowGroup[] = [];
  const berthGroupLabel: Record<number, string> = {};

  for (let i = 0; i < sorted.length; i += rowSize) {
    const slice = sorted.slice(i, i + rowSize);
    const rowIndex = rows.length + 1;
    const label = `Row ${rowIndex}`;
    const left = slice.slice(0, leftCount);
    const right = slice.slice(leftCount);
    for (const berth of slice) {
      berthGroupLabel[berth.berthNo] = label;
    }
    rows.push({ rowIndex, label, left, right, all: slice });
  }

  return {
    kind: "seating",
    leftCount,
    rightCount,
    rows,
    summary,
    berthGroupLabel,
  };
}

function buildCabinLayout(
  sorted: BerthDetail[],
  summary: CoachSummary,
): CoachLayoutModel {
  const hasNamedCabins = sorted.some((b) =>
    Boolean(b.cabinCoupeNameNo?.trim()),
  );
  const cabins: CabinGroup[] = [];
  const berthGroupLabel: Record<number, string> = {};

  if (hasNamedCabins) {
    const buckets = new Map<string, BerthDetail[]>();
    for (const berth of sorted) {
      const key = berth.cabinCoupeNameNo?.trim() || "Other";
      const list = buckets.get(key) ?? [];
      list.push(berth);
      buckets.set(key, list);
    }
    for (const [name, berths] of buckets.entries()) {
      const rawType = (berths[0]?.cabinCoupe ?? "").trim().toUpperCase();
      const isCoupe =
        rawType === "E" ||
        rawType === "CP" ||
        rawType === "COUPE" ||
        berths.length <= 2;
      const label = `${isCoupe ? "Coupe" : "Cabin"} ${name}`;
      for (const berth of berths) {
        berthGroupLabel[berth.berthNo] = label;
      }
      cabins.push({
        id: name,
        label,
        kind: isCoupe ? "coupe" : "cabin",
        berths,
      });
    }
  } else {
    for (let i = 0; i < sorted.length; i += 4) {
      const berths = sorted.slice(i, i + 4);
      const idx = cabins.length + 1;
      const isCoupe = berths.length <= 2;
      const label = `${isCoupe ? "Coupe" : "Cabin"} ${idx}`;
      for (const berth of berths) {
        berthGroupLabel[berth.berthNo] = label;
      }
      cabins.push({
        id: String(idx),
        label,
        kind: isCoupe ? "coupe" : "cabin",
        berths,
      });
    }
  }

  return { kind: "cabin", cabins, summary, berthGroupLabel };
}

function buildSleeperLayout(
  sorted: BerthDetail[],
  cls: string,
  summary: CoachSummary,
): CoachLayoutModel {
  const hasMiddle =
    THREE_TIER_CLASSES.has(cls) ||
    sorted.some((b) => normalizeBerthCode(b.berthCode) === "M");
  const tierCount: 2 | 3 = hasMiddle ? 3 : 2;
  const maxMain = tierCount * 2;

  const rawBays: { main: BerthDetail[]; side: BerthDetail[] }[] = [];
  let current: { main: BerthDetail[]; side: BerthDetail[] } = {
    main: [],
    side: [],
  };

  for (const berth of sorted) {
    const code = normalizeBerthCode(berth.berthCode);
    const isSide = SIDE_CODES.has(code);

    if (
      !isSide &&
      (current.side.length > 0 || current.main.length >= maxMain)
    ) {
      rawBays.push(current);
      current = { main: [], side: [] };
    }

    if (isSide) {
      current.side.push(berth);
    } else {
      current.main.push(berth);
    }
  }

  if (current.main.length > 0 || current.side.length > 0) {
    rawBays.push(current);
  }

  const berthGroupLabel: Record<number, string> = {};
  const bays: SleeperBay[] = rawBays.map((raw, idx) => {
    const bayIndex = idx + 1;
    const label = `Bay ${bayIndex}`;
    const mainTop = raw.main.slice(0, tierCount);
    const mainBottom = raw.main.slice(tierCount);
    const all = [...raw.main, ...raw.side];
    for (const berth of all) {
      berthGroupLabel[berth.berthNo] = label;
    }
    return { bayIndex, label, mainTop, mainBottom, side: raw.side, all };
  });

  return { kind: "sleeper", tierCount, bays, summary, berthGroupLabel };
}

export function buildCoachLayout(
  bdd: BerthDetail[],
  classCode?: string | null,
): CoachLayoutModel {
  const cls = (classCode ?? "").trim().toUpperCase();
  const sorted = [...bdd].sort((a, b) => a.berthNo - b.berthNo);

  const hasSideBerths = sorted.some((b) =>
    SIDE_CODES.has(normalizeBerthCode(b.berthCode)),
  );
  const hasSeatCodes = sorted.some((b) => {
    const code = normalizeBerthCode(b.berthCode);
    return code === "W" || code === "A";
  });
  const hasCabinNames = sorted.some((b) => Boolean(b.cabinCoupeNameNo?.trim()));

  const isSeating =
    SEATING_CLASSES.has(cls) || (!hasSideBerths && hasSeatCodes);
  const summary = summarizeBerths(sorted, isSeating);

  if (isSeating) {
    return buildSeatingLayout(sorted, cls, summary);
  }

  const isCabin = cls === "1A" || (hasCabinNames && !hasSideBerths);
  if (isCabin) {
    return buildCabinLayout(sorted, summary);
  }

  return buildSleeperLayout(sorted, cls, summary);
}

export function getBestAvailableClusters(
  layout: CoachLayoutModel,
  limit = 4,
): BayCluster[] {
  const groups =
    layout.kind === "sleeper"
      ? layout.bays.map((bay) => ({ label: bay.label, berths: bay.all }))
      : layout.kind === "cabin"
        ? layout.cabins.map((c) => ({ label: c.label, berths: c.berths }))
        : layout.rows.map((r) => ({ label: r.label, berths: r.all }));

  return groups
    .map((group) => {
      const available = group.berths.filter((b) =>
        isBerthAvailable(getBerthStatus(b)),
      );
      const vacantCount = available.filter(
        (b) => getBerthStatus(b) === "vacant",
      ).length;
      return {
        label: group.label,
        berthNos: available.map((b) => b.berthNo),
        vacantCount,
        availableCount: available.length,
      };
    })
    .filter((cluster) => cluster.availableCount >= 2)
    .sort((a, b) => {
      if (b.vacantCount !== a.vacantCount) return b.vacantCount - a.vacantCount;
      return b.availableCount - a.availableCount;
    })
    .slice(0, limit);
}
