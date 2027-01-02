"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
  Sparkles,
  TrainFront,
  Users,
} from "lucide-react";
import {
  buildCoachLayout,
  getBerthCodeMeta,
  getBerthStatus,
  getBerthTimelineSegments,
  getBestAvailableClusters,
  getFreeSpans,
  isBerthAvailable,
  matchesBerthFilter,
  type BerthDetail,
  type BerthFilter,
  type BerthStatus,
  type CabinGroup,
  type CoachCompositionResponse,
  type SeatRowGroup,
  type SleeperBay,
} from "@/lib/chart-vacancy/coachLayout";
import { cn } from "@/lib/utils";

type CoachBlueprintMapProps = {
  data: CoachCompositionResponse;
  classCode?: string;
  stationMap: Record<string, string>;
  bookUrl: string;
  highlightBerthNo: number | null;
};

type ViewMode = "map" | "list";

const STATUS_META: Record<
  BerthStatus,
  {
    label: string;
    tile: string;
    bar: string;
    banner: string;
    dot: string;
  }
> = {
  vacant: {
    label: "Free for full journey",
    tile: "border-emerald-400 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 hover:border-emerald-500",
    bar: "bg-emerald-500",
    banner: "bg-emerald-50 border-emerald-200 text-emerald-950",
    dot: "bg-emerald-500",
  },
  partial: {
    label: "Free for part journey",
    tile: "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 hover:border-amber-500",
    bar: "bg-gradient-to-r from-amber-500 via-amber-400 to-slate-300",
    banner: "bg-amber-50 border-amber-200 text-amber-950",
    dot: "bg-amber-500",
  },
  occupied: {
    label: "Occupied",
    tile: "border-slate-200 bg-slate-100/90 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600",
    bar: "bg-slate-300",
    banner: "bg-slate-50 border-slate-200 text-slate-800",
    dot: "bg-slate-400",
  },
  disabled: {
    label: "Not available",
    tile: "border-slate-200/60 bg-slate-50 text-slate-300 cursor-not-allowed",
    bar: "bg-slate-200",
    banner: "bg-slate-50 border-slate-200 text-slate-500",
    dot: "bg-slate-300",
  },
};

function formatStation(code: string, stationMap: Record<string, string>) {
  const name = stationMap[code];
  return name ? `${code} (${name})` : code;
}

// ---------------------------------------------------------------------------
// BerthTile — tactile single berth / seat button inside the coach graphic
// ---------------------------------------------------------------------------

function BerthTile({
  berth,
  isSeating,
  isSelected,
  isHighlighted,
  isDimmed,
  orientation = "top",
  onSelect,
  buttonRef,
}: {
  berth: BerthDetail;
  isSeating: boolean;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  orientation?: "top" | "bottom" | "side";
  onSelect: (berthNo: number) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  const status = getBerthStatus(berth);
  const meta = getBerthCodeMeta(berth.berthCode, isSeating);
  const style = STATUS_META[status];
  const freeSpans = getFreeSpans(berth);

  const ariaStatus =
    status === "vacant"
      ? "Free whole journey"
      : status === "partial" && freeSpans.length > 0
        ? `Free ${freeSpans.map(([a, z]) => `${a} to ${z}`).join(", ")}`
        : style.label;

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={status === "disabled"}
      onClick={() => onSelect(berth.berthNo)}
      aria-pressed={isSelected}
      aria-label={`Berth ${berth.berthNo}, ${meta.label}, ${ariaStatus}`}
      className={cn(
        "group relative flex min-h-[54px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border px-1.5 py-1.5 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40",
        style.tile,
        isSelected &&
          "z-10 scale-[1.03] border-blue-600 shadow-md ring-2 ring-blue-600 ring-offset-1",
        isHighlighted &&
          !isSelected &&
          "border-blue-500 ring-2 ring-blue-400/70 ring-offset-1",
        isDimmed && !isSelected && !isHighlighted && "opacity-25",
      )}
    >
      {/* Bunk / seat edge accent bar */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute",
          orientation === "side"
            ? "inset-y-1.5 right-0.5 w-1 rounded-full"
            : orientation === "bottom"
              ? "inset-x-2 bottom-0.5 h-1 rounded-full"
              : "inset-x-2 top-0.5 h-1 rounded-full",
          style.bar,
        )}
      />

      {/* Searched berth pin */}
      {isHighlighted && (
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white"
        />
      )}

      <span className="text-[15px] font-extrabold tabular-nums leading-tight">
        {berth.berthNo}
      </span>
      <span
        className={cn(
          "mt-0.5 rounded px-1 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide",
          status === "vacant"
            ? "bg-emerald-200/70 text-emerald-900"
            : status === "partial"
              ? "bg-amber-200/80 text-amber-900"
              : "bg-slate-200/70 text-slate-500",
        )}
      >
        {meta.shortLabel}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// SleeperBayRow — one physical compartment bay in SL / 3A / 3E / 2A
// ---------------------------------------------------------------------------

function SleeperBayCard({
  bay,
  tierCount,
  selectedBerthNo,
  highlightBerthNo,
  filter,
  onSelect,
  registerRef,
}: {
  bay: SleeperBay;
  tierCount: 2 | 3;
  selectedBerthNo: number | null;
  highlightBerthNo: number | null;
  filter: BerthFilter;
  onSelect: (berthNo: number) => void;
  registerRef: (berthNo: number, el: HTMLButtonElement | null) => void;
}) {
  const openCount = bay.all.filter((b) =>
    isBerthAvailable(getBerthStatus(b)),
  ).length;
  const gridCols = tierCount === 3 ? "grid-cols-3" : "grid-cols-2";

  return (
    <div className="relative flex items-stretch gap-2 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-sm sm:gap-2.5 sm:p-2.5">
      {/* Left coach window */}
      <div
        className="w-1 shrink-0 self-stretch rounded-full bg-sky-200/90"
        aria-hidden="true"
      />

      {/* Main side (two facing rows) */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className={cn("grid gap-1.5", gridCols)}>
          {bay.mainTop.map((berth) => (
            <BerthTile
              key={berth.berthNo}
              berth={berth}
              isSeating={false}
              orientation="top"
              isSelected={selectedBerthNo === berth.berthNo}
              isHighlighted={highlightBerthNo === berth.berthNo}
              isDimmed={!matchesBerthFilter(berth, filter, false)}
              onSelect={onSelect}
              buttonRef={(el) => registerRef(berth.berthNo, el)}
            />
          ))}
        </div>

        {bay.mainBottom.length > 0 && (
          <>
            <div
              className="border-t border-dashed border-slate-200"
              aria-hidden="true"
            />
            <div className={cn("grid gap-1.5", gridCols)}>
              {bay.mainBottom.map((berth) => (
                <BerthTile
                  key={berth.berthNo}
                  berth={berth}
                  isSeating={false}
                  orientation="bottom"
                  isSelected={selectedBerthNo === berth.berthNo}
                  isHighlighted={highlightBerthNo === berth.berthNo}
                  isDimmed={!matchesBerthFilter(berth, filter, false)}
                  onSelect={onSelect}
                  buttonRef={(el) => registerRef(berth.berthNo, el)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Center aisle */}
      <div className="flex w-9 shrink-0 flex-col items-center justify-center gap-1 border-x border-dashed border-slate-200/90 bg-slate-50/70 px-1 py-1 sm:w-11">
        <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
          B{bay.bayIndex}
        </span>
        {openCount > 0 && (
          <span className="text-center text-[9px] font-bold leading-tight text-emerald-700 sm:text-[10px]">
            {openCount} open
          </span>
        )}
      </div>

      {/* Side berths (SL / SM / SU) */}
      <div className="flex w-[62px] shrink-0 flex-col justify-between gap-1.5 sm:w-[74px]">
        {bay.side.length > 0 ? (
          bay.side.map((berth) => (
            <BerthTile
              key={berth.berthNo}
              berth={berth}
              isSeating={false}
              orientation="side"
              isSelected={selectedBerthNo === berth.berthNo}
              isHighlighted={highlightBerthNo === berth.berthNo}
              isDimmed={!matchesBerthFilter(berth, filter, false)}
              onSelect={onSelect}
              buttonRef={(el) => registerRef(berth.berthNo, el)}
            />
          ))
        ) : (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-[10px] font-medium text-slate-400">
            End
          </div>
        )}
      </div>

      {/* Right coach window */}
      <div
        className="w-1 shrink-0 self-stretch rounded-full bg-sky-200/90"
        aria-hidden="true"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// CabinCard — 1A First Class cabin (4 berths) or coupe (2 berths)
// ---------------------------------------------------------------------------

function CabinCard({
  cabin,
  selectedBerthNo,
  highlightBerthNo,
  filter,
  onSelect,
  registerRef,
}: {
  cabin: CabinGroup;
  selectedBerthNo: number | null;
  highlightBerthNo: number | null;
  filter: BerthFilter;
  onSelect: (berthNo: number) => void;
  registerRef: (berthNo: number, el: HTMLButtonElement | null) => void;
}) {
  const openCount = cabin.berths.filter((b) =>
    isBerthAvailable(getBerthStatus(b)),
  ).length;

  return (
    <div className="flex items-stretch gap-2 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-sm">
      <div
        className="w-1 shrink-0 self-stretch rounded-full bg-sky-200/90"
        aria-hidden="true"
      />
      <div className="flex-1">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">
            {cabin.label}
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold",
              openCount > 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-400",
            )}
          >
            {openCount > 0 ? `${openCount} open` : "Full"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {cabin.berths.map((berth) => (
            <BerthTile
              key={berth.berthNo}
              berth={berth}
              isSeating={false}
              orientation="top"
              isSelected={selectedBerthNo === berth.berthNo}
              isHighlighted={highlightBerthNo === berth.berthNo}
              isDimmed={!matchesBerthFilter(berth, filter, false)}
              onSelect={onSelect}
              buttonRef={(el) => registerRef(berth.berthNo, el)}
            />
          ))}
        </div>
      </div>

      {/* Sliding door + side corridor */}
      <div className="flex w-10 shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-slate-300 bg-slate-50/70 px-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Door
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SeatingRowCard — Chair Car (CC / EC / 2S)
// ---------------------------------------------------------------------------

function SeatingRowCard({
  row,
  leftCount,
  rightCount,
  selectedBerthNo,
  highlightBerthNo,
  filter,
  onSelect,
  registerRef,
}: {
  row: SeatRowGroup;
  leftCount: number;
  rightCount: number;
  selectedBerthNo: number | null;
  highlightBerthNo: number | null;
  filter: BerthFilter;
  onSelect: (berthNo: number) => void;
  registerRef: (berthNo: number, el: HTMLButtonElement | null) => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2 py-2 shadow-sm">
      <div
        className="w-1 shrink-0 self-stretch rounded-full bg-sky-200/90"
        aria-hidden="true"
      />
      <div
        className={cn(
          "grid flex-1 gap-1.5",
          leftCount === 3 ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {row.left.map((berth) => (
          <BerthTile
            key={berth.berthNo}
            berth={berth}
            isSeating
            orientation="bottom"
            isSelected={selectedBerthNo === berth.berthNo}
            isHighlighted={highlightBerthNo === berth.berthNo}
            isDimmed={!matchesBerthFilter(berth, filter, true)}
            onSelect={onSelect}
            buttonRef={(el) => registerRef(berth.berthNo, el)}
          />
        ))}
      </div>

      <div className="flex w-8 shrink-0 items-center justify-center">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
          R{row.rowIndex}
        </span>
      </div>

      <div
        className={cn(
          "grid flex-1 gap-1.5",
          rightCount === 3 ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {row.right.map((berth) => (
          <BerthTile
            key={berth.berthNo}
            berth={berth}
            isSeating
            orientation="bottom"
            isSelected={selectedBerthNo === berth.berthNo}
            isHighlighted={highlightBerthNo === berth.berthNo}
            isDimmed={!matchesBerthFilter(berth, filter, true)}
            onSelect={onSelect}
            buttonRef={(el) => registerRef(berth.berthNo, el)}
          />
        ))}
      </div>
      <div
        className="w-1 shrink-0 self-stretch rounded-full bg-sky-200/90"
        aria-hidden="true"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// BerthInspectorPanel — sticky route-segment tracker & booking CTA
// ---------------------------------------------------------------------------

function BerthInspectorPanel({
  berth,
  coachName,
  classCode,
  groupLabel,
  isSeating,
  stationMap,
  bookUrl,
  openBerthNos,
  onSelectBerth,
}: {
  berth: BerthDetail | null;
  coachName: string;
  classCode?: string;
  groupLabel?: string;
  isSeating: boolean;
  stationMap: Record<string, string>;
  bookUrl: string;
  openBerthNos: number[];
  onSelectBerth: (berthNo: number) => void;
}) {
  if (!berth) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">
        Select any berth on the train map to inspect its route segments.
      </div>
    );
  }

  const status = getBerthStatus(berth);
  const style = STATUS_META[status];
  const meta = getBerthCodeMeta(berth.berthCode, isSeating);
  const segments = getBerthTimelineSegments(berth);
  const available = isBerthAvailable(status);

  const openIndex = openBerthNos.indexOf(berth.berthNo);
  const canStepOpen = openBerthNos.length > 1;
  const handleStep = (delta: -1 | 1) => {
    if (openBerthNos.length === 0) return;
    if (openIndex === -1) {
      onSelectBerth(openBerthNos[0]);
      return;
    }
    const nextIdx =
      (openIndex + delta + openBerthNos.length) % openBerthNos.length;
    onSelectBerth(openBerthNos[nextIdx]);
  };

  return (
    <div className="space-y-3 lg:sticky lg:top-20">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Berth header */}
        <div className={cn("border-b px-4 py-3.5", style.banner)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border bg-white shadow-sm",
                  status === "vacant"
                    ? "border-emerald-300 text-emerald-800"
                    : status === "partial"
                      ? "border-amber-300 text-amber-900"
                      : "border-slate-200 text-slate-600",
                )}
              >
                <span className="text-[9px] font-bold uppercase leading-none text-slate-400">
                  {isSeating ? "Seat" : "Berth"}
                </span>
                <span className="text-lg font-black tabular-nums leading-tight">
                  {berth.berthNo}
                </span>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-900">
                    {meta.label}
                  </span>
                  {groupLabel && (
                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/80">
                      {groupLabel}
                    </span>
                  )}
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span
                    className={cn("h-2 w-2 rounded-full", style.dot)}
                    aria-hidden="true"
                  />
                  <span>{style.label}</span>
                </div>
              </div>
            </div>

            <span className="rounded-md bg-white/90 px-2 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
              {coachName}
              {classCode ? ` · ${classCode}` : ""}
            </span>
          </div>
        </div>

        {/* Route segment tracker */}
        <div className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Route availability
            </span>
            {segments.length > 0 && (
              <span className="text-[11px] font-medium text-slate-400">
                {segments[0].from} → {segments[segments.length - 1].to}
              </span>
            )}
          </div>

          {/* Visual multi-segment route bar */}
          {segments.length > 0 && (
            <div
              className="mb-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 p-0.5"
              aria-hidden="true"
            >
              {segments.map((seg, idx) => (
                <div
                  key={`${seg.from}-${seg.to}-${idx}`}
                  className={cn(
                    "h-full flex-1 first:rounded-l-full last:rounded-r-full",
                    idx > 0 && "ml-0.5",
                    seg.occupied ? "bg-slate-300" : "bg-emerald-500",
                  )}
                />
              ))}
            </div>
          )}

          {/* Detailed station-to-station timeline */}
          <div className="space-y-2">
            {segments.length === 0 ? (
              <p className="text-xs text-slate-500">
                No station split details reported for this berth.
              </p>
            ) : (
              segments.map((seg, idx) => (
                <div
                  key={`${seg.from}-${seg.to}-${idx}`}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs",
                    seg.occupied
                      ? "border-slate-200 bg-slate-50 text-slate-600"
                      : "border-emerald-200 bg-emerald-50/70 text-emerald-950",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 font-bold uppercase tracking-wide",
                        seg.occupied ? "text-slate-500" : "text-emerald-700",
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          seg.occupied ? "bg-slate-400" : "bg-emerald-500",
                        )}
                      />
                      {seg.occupied ? "Occupied" : "Available"}
                    </span>
                    {seg.quotas.length > 0 && (
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200/70">
                        {seg.quotas.join(", ")}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-start gap-1.5 font-medium leading-snug">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span>
                      {formatStation(seg.from, stationMap)}{" "}
                      <span className="font-bold opacity-60">→</span>{" "}
                      {formatStation(seg.to, stationMap)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Booking CTA */}
          {available ? (
            <div className="mt-4">
              <a
                href={bookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/30"
              >
                <span>Book this seat</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-1.5 text-center text-[11px] text-slate-500">
                Opens IRCTC current availability for {coachName}
              </p>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-xs text-slate-600">
              This berth is booked for the checked journey.
              {openBerthNos.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectBerth(openBerthNos[0])}
                  className="ml-1.5 font-bold text-blue-600 underline hover:text-blue-700"
                >
                  Jump to open berth #{openBerthNos[0]}
                </button>
              )}
            </div>
          )}

          {/* Open seat stepper */}
          {canStepOpen && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Prev open
              </button>
              <span className="text-[11px] font-semibold tabular-nums text-slate-500">
                {openIndex >= 0
                  ? `${openIndex + 1} / ${openBerthNos.length} open`
                  : `${openBerthNos.length} open`}
              </span>
              <button
                type="button"
                onClick={() => handleStep(1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Next open
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Compact legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400 bg-emerald-100" />
          Full free
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-100" />
          Part free
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-slate-200" />
          Occupied
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CompactListView — secondary scannable list grouped by full vs part journey
// ---------------------------------------------------------------------------

function CompactListView({
  berths,
  berthGroupLabel,
  isSeating,
  stationMap,
  bookUrl,
  filter,
  onInspectOnMap,
}: {
  berths: BerthDetail[];
  berthGroupLabel: Record<number, string>;
  isSeating: boolean;
  stationMap: Record<string, string>;
  bookUrl: string;
  filter: BerthFilter;
  onInspectOnMap: (berthNo: number) => void;
}) {
  const { fullList, partList } = useMemo(() => {
    const full: BerthDetail[] = [];
    const part: BerthDetail[] = [];
    for (const b of berths) {
      if (!matchesBerthFilter(b, filter, isSeating)) continue;
      const status = getBerthStatus(b);
      if (status === "vacant") full.push(b);
      else if (status === "partial") part.push(b);
    }
    full.sort((a, b) => a.berthNo - b.berthNo);
    part.sort((a, b) => a.berthNo - b.berthNo);
    return { fullList: full, partList: part };
  }, [berths, filter, isSeating]);

  if (fullList.length === 0 && partList.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        No available berths match the selected filter.
      </div>
    );
  }

  const renderGroup = (
    title: string,
    items: BerthDetail[],
    tone: "vacant" | "partial",
  ) => {
    if (items.length === 0) return null;
    const isGreen = tone === "vacant";
    return (
      <div>
        <div className="mb-2 flex items-center gap-2">
          <span
            className={cn(
              "h-2.5 w-2.5 rounded-full",
              isGreen ? "bg-emerald-500" : "bg-amber-500",
            )}
          />
          <h3 className="text-sm font-bold text-slate-900">
            {title} ({items.length})
          </h3>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((berth) => {
            const spans = getFreeSpans(berth);
            const meta = getBerthCodeMeta(berth.berthCode, isSeating);
            const bay = berthGroupLabel[berth.berthNo];
            return (
              <div
                key={berth.berthNo}
                className={cn(
                  "flex items-center justify-between gap-2.5 rounded-xl border p-3 transition-colors",
                  isGreen
                    ? "border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
                    : "border-amber-200/80 bg-white hover:bg-amber-50/40",
                )}
              >
                <button
                  type="button"
                  onClick={() => onInspectOnMap(berth.berthNo)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg font-extrabold tabular-nums",
                      isGreen
                        ? "bg-emerald-200/70 text-emerald-900"
                        : "bg-amber-100 text-amber-900",
                    )}
                  >
                    <span className="text-sm leading-none">
                      {berth.berthNo}
                    </span>
                    <span className="mt-0.5 text-[9px] font-bold uppercase opacity-75">
                      {meta.shortLabel}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
                      <span>{meta.label}</span>
                      {bay && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {bay}
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-0.5 truncate text-xs text-slate-600"
                      title={
                        spans
                          .map(
                            ([a, z]) =>
                              `${formatStation(a, stationMap)} → ${formatStation(z, stationMap)}`,
                          )
                          .join(" · ") || undefined
                      }
                    >
                      {spans.map(([a, z]) => `${a} → ${z}`).join(" · ") ||
                        `${berth.from} → ${berth.to}`}
                    </div>
                  </div>
                </button>

                <a
                  href={bookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-blue-700"
                >
                  Book
                </a>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {renderGroup("Free for whole journey", fullList, "vacant")}
      {renderGroup("Free for part of the route", partList, "partial")}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main CoachBlueprintMap component
// ---------------------------------------------------------------------------

export function CoachBlueprintMap({
  data,
  classCode,
  stationMap,
  bookUrl,
  highlightBerthNo,
}: CoachBlueprintMapProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [filter, setFilter] = useState<BerthFilter>("all");

  const layout = useMemo(
    () => buildCoachLayout(data.bdd, classCode),
    [data.bdd, classCode],
  );
  const isSeating = layout.kind === "seating";
  const clusters = useMemo(() => getBestAvailableClusters(layout, 4), [layout]);

  const berthByNo = useMemo(() => {
    const map = new Map<number, BerthDetail>();
    for (const b of data.bdd) map.set(b.berthNo, b);
    return map;
  }, [data.bdd]);

  const openBerthNos = useMemo(
    () =>
      data.bdd
        .filter((b) => isBerthAvailable(getBerthStatus(b)))
        .sort((a, b) => a.berthNo - b.berthNo)
        .map((b) => b.berthNo),
    [data.bdd],
  );

  const defaultSelectedNo = useMemo(() => {
    if (highlightBerthNo !== null && berthByNo.has(highlightBerthNo)) {
      return highlightBerthNo;
    }
    const firstVacant = data.bdd
      .filter((b) => getBerthStatus(b) === "vacant")
      .sort((a, b) => a.berthNo - b.berthNo)[0];
    if (firstVacant) return firstVacant.berthNo;
    if (openBerthNos.length > 0) return openBerthNos[0];
    return data.bdd[0]?.berthNo ?? null;
  }, [berthByNo, data.bdd, highlightBerthNo, openBerthNos]);

  const [userPick, setUserPick] = useState<{
    berthNo: number;
    forHighlight: number | null;
  } | null>(null);
  const berthRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const registerRef = (berthNo: number, el: HTMLButtonElement | null) => {
    if (el) berthRefs.current.set(berthNo, el);
    else berthRefs.current.delete(berthNo);
  };

  const selectedBerthNo =
    userPick &&
    userPick.forHighlight === highlightBerthNo &&
    berthByNo.has(userPick.berthNo)
      ? userPick.berthNo
      : defaultSelectedNo;

  const selectBerth = (berthNo: number) => {
    setUserPick({ berthNo, forHighlight: highlightBerthNo });
  };

  // Smoothly scroll highlighted berth into view when user searches a specific berth
  useEffect(() => {
    if (highlightBerthNo === null || !berthByNo.has(highlightBerthNo)) return;
    berthRefs.current
      .get(highlightBerthNo)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightBerthNo, berthByNo]);

  const selectedBerth =
    selectedBerthNo !== null ? (berthByNo.get(selectedBerthNo) ?? null) : null;

  const handleJumpToBerth = (berthNo: number) => {
    selectBerth(berthNo);
    setViewMode("map");
    requestAnimationFrame(() => {
      berthRefs.current
        .get(berthNo)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const { summary } = layout;

  const filterChips: { id: BerthFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: summary.total },
    { id: "available", label: "Available", count: summary.available },
    ...(summary.vacant > 0
      ? [
          {
            id: "vacant" as const,
            label: "Full journey",
            count: summary.vacant,
          },
        ]
      : []),
    ...(!isSeating && summary.lowerAvailable > 0
      ? [
          {
            id: "lower" as const,
            label: "Lower berths",
            count: summary.lowerAvailable,
          },
        ]
      : []),
    ...(isSeating && summary.windowAvailable > 0
      ? [
          {
            id: "window" as const,
            label: "Window seats",
            count: summary.windowAvailable,
          },
        ]
      : []),
  ];

  const activeFilter: BerthFilter = filterChips.some(
    (chip) => chip.id === filter,
  )
    ? filter
    : "all";

  return (
    <div className="space-y-4">
      {/* Coach full notice (non-blocking — map stays inspectable below) */}
      {summary.available === 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <TrainFront className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">This coach is full for your journey</p>
            <p className="mt-0.5 text-xs text-rose-700">
              No vacant or part-journey berths are open in {data.coachName}. Try
              another coach from the train rake above.
            </p>
          </div>
        </div>
      )}

      {/* Summary metrics + Map / List toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {summary.vacant > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {summary.vacant} full journey
            </span>
          )}
          {summary.partial > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              {summary.partial} part journey
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {summary.occupied} occupied
          </span>
        </div>

        {/* View switcher */}
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          role="tablist"
          aria-label="Seat layout view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "map"}
            onClick={() => setViewMode("map")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition-all",
              viewMode === "map"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Train Map
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition-all",
              viewMode === "list"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
        </div>
      </div>

      {/* Filter chips + Group bay shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-slate-100 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(chip.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900",
                )}
              >
                <span>{chip.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-500",
                  )}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick bay clusters for groups/families */}
        {clusters.length > 0 && viewMode === "map" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              Together:
            </span>
            {clusters.map((cluster) => (
              <button
                key={cluster.label}
                type="button"
                onClick={() => handleJumpToBerth(cluster.berthNos[0])}
                className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 transition-colors hover:bg-blue-100"
              >
                {cluster.label} ({cluster.availableCount})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main content: Train Coach Graphic OR Compact List */}
      {viewMode === "list" ? (
        <CompactListView
          berths={data.bdd}
          berthGroupLabel={layout.berthGroupLabel}
          isSeating={isSeating}
          stationMap={stationMap}
          bookUrl={bookUrl}
          filter={activeFilter}
          onInspectOnMap={handleJumpToBerth}
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Left: Authentic Train Coach Silhouette */}
          <div className="overflow-hidden rounded-[28px] border-2 border-slate-300 bg-gradient-to-b from-slate-100 via-slate-50 to-slate-100 shadow-inner">
            {/* Front vestibule & doors */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-200/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] text-slate-500">
                Door
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <TrainFront className="h-3.5 w-3.5 text-blue-600" />
                Engine Side · {data.coachName}
              </span>
              <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] text-slate-500">
                Door
              </span>
            </div>

            {/* Column legend inside coach */}
            {layout.kind === "sleeper" && (
              <div className="flex items-center gap-2 px-4 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span className="flex-1 text-center">
                  Main Berths (
                  {layout.tierCount === 3 ? "LB · MB · UB" : "LB · UB"})
                </span>
                <span className="w-9 text-center sm:w-11">Aisle</span>
                <span className="w-[66px] text-center sm:w-[78px]">Side</span>
              </div>
            )}

            {layout.kind === "seating" && (
              <div className="flex items-center gap-2 px-4 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span className="flex-1 text-center">Window · Left Seats</span>
                <span className="w-8 text-center">Aisle</span>
                <span className="flex-1 text-center">Right Seats · Window</span>
              </div>
            )}

            {/* Coach compartments / bays / rows */}
            <div className="space-y-2.5 p-3 sm:p-4">
              {layout.kind === "sleeper" &&
                layout.bays.map((bay) => (
                  <SleeperBayCard
                    key={bay.bayIndex}
                    bay={bay}
                    tierCount={layout.tierCount}
                    selectedBerthNo={selectedBerthNo}
                    highlightBerthNo={highlightBerthNo}
                    filter={activeFilter}
                    onSelect={selectBerth}
                    registerRef={registerRef}
                  />
                ))}

              {layout.kind === "cabin" &&
                layout.cabins.map((cabin) => (
                  <CabinCard
                    key={cabin.id}
                    cabin={cabin}
                    selectedBerthNo={selectedBerthNo}
                    highlightBerthNo={highlightBerthNo}
                    filter={activeFilter}
                    onSelect={selectBerth}
                    registerRef={registerRef}
                  />
                ))}

              {layout.kind === "seating" &&
                layout.rows.map((row) => (
                  <SeatingRowCard
                    key={row.rowIndex}
                    row={row}
                    leftCount={layout.leftCount}
                    rightCount={layout.rightCount}
                    selectedBerthNo={selectedBerthNo}
                    highlightBerthNo={highlightBerthNo}
                    filter={activeFilter}
                    onSelect={selectBerth}
                    registerRef={registerRef}
                  />
                ))}
            </div>

            {/* Rear vestibule */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-200/70 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <span className="rounded bg-white/80 px-2 py-0.5">Door</span>
              <span>Rear Vestibule · Washroom</span>
              <span className="rounded bg-white/80 px-2 py-0.5">Door</span>
            </div>
          </div>

          {/* Right: Sticky Seat Inspector & Route Tracker */}
          <BerthInspectorPanel
            berth={selectedBerth}
            coachName={data.coachName}
            classCode={classCode}
            groupLabel={
              selectedBerth
                ? layout.berthGroupLabel[selectedBerth.berthNo]
                : undefined
            }
            isSeating={isSeating}
            stationMap={stationMap}
            bookUrl={bookUrl}
            openBerthNos={openBerthNos}
            onSelectBerth={handleJumpToBerth}
          />
        </div>
      )}

      {/* Mobile sticky quick-bar for the tapped berth while scrolling the coach map */}
      {viewMode === "map" && selectedBerth && (
        <MobileSelectedBerthBar
          berth={selectedBerth}
          groupLabel={layout.berthGroupLabel[selectedBerth.berthNo]}
          isSeating={isSeating}
          bookUrl={bookUrl}
        />
      )}
    </div>
  );
}

function MobileSelectedBerthBar({
  berth,
  groupLabel,
  isSeating,
  bookUrl,
}: {
  berth: BerthDetail;
  groupLabel?: string;
  isSeating: boolean;
  bookUrl: string;
}) {
  const status = getBerthStatus(berth);
  const available = isBerthAvailable(status);
  const meta = getBerthCodeMeta(berth.berthCode, isSeating);
  const spans = getFreeSpans(berth);
  const bookedSpans = getBerthTimelineSegments(berth)
    .filter((seg) => seg.occupied)
    .map((seg) => `${seg.from} → ${seg.to}`);
  const availableRoute =
    spans.length > 0
      ? spans.map(([a, z]) => `${a} → ${z}`).join(" · ")
      : berth.from && berth.to
        ? `${berth.from} → ${berth.to}`
        : null;
  const bookedRoute = bookedSpans.join(" · ");
  const statusLabel =
    status === "vacant"
      ? "Available"
      : status === "partial"
        ? "Part available"
        : status === "occupied"
          ? "Booked"
          : "Not available";

  return (
    <div
      className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur lg:hidden"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={cn(
              "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-black tabular-nums",
              status === "vacant"
                ? "bg-emerald-100 text-emerald-900"
                : status === "partial"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-slate-100 text-slate-600",
            )}
          >
            {berth.berthNo}
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "text-xs font-extrabold uppercase tracking-wide",
                status === "vacant"
                  ? "text-emerald-700"
                  : status === "partial"
                    ? "text-amber-800"
                    : "text-slate-600",
              )}
            >
              {statusLabel}
            </p>
            <p className="text-xs font-bold text-slate-900">
              {meta.label}
              {groupLabel ? ` · ${groupLabel}` : ""}
            </p>
            {status === "partial" ? (
              <div className="mt-0.5 space-y-0.5 text-[11px] font-medium leading-snug">
                <p className="text-emerald-700">
                  Available{availableRoute ? ` ${availableRoute}` : ""}
                </p>
                {bookedRoute && (
                  <p className="text-slate-500">Booked {bookedRoute}</p>
                )}
              </div>
            ) : (
              <p className="mt-0.5 text-[11px] font-medium leading-snug text-slate-600">
                {status === "occupied"
                  ? bookedRoute || availableRoute || "This journey is booked"
                  : availableRoute || statusLabel}
              </p>
            )}
          </div>
        </div>

        {available && (
          <a
            href={bookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-700"
          >
            Book
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
