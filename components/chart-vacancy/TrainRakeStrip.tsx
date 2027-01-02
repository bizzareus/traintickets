"use client";

import { useMemo } from "react";
import {
  sortCoachesByPosition,
  type CoachOption,
} from "@/lib/chart-vacancy/coachLayout";
import { cn } from "@/lib/utils";

type TrainRakeStripProps = {
  coaches: CoachOption[];
  selectedCoachName: string | null;
  loadingCoachName?: string | null;
  onSelectCoach: (coach: CoachOption) => void;
};

export function TrainRakeStrip({
  coaches,
  selectedCoachName,
  loadingCoachName,
  onSelectCoach,
}: TrainRakeStripProps) {
  const ordered = useMemo(() => sortCoachesByPosition(coaches), [coaches]);
  const totalVacant = useMemo(
    () => ordered.reduce((sum, c) => sum + Math.max(0, c.vacantBerths ?? 0), 0),
    [ordered],
  );

  if (ordered.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Train Rake
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs text-slate-500">
            Click any coach to view its berth map
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
            totalVacant > 0
              ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
              : "bg-slate-100 text-slate-600",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              totalVacant > 0 ? "bg-emerald-500" : "bg-slate-400",
            )}
          />
          {totalVacant > 0
            ? `${totalVacant} vacant across ${ordered.length} coaches`
            : `${ordered.length} coaches`}
        </span>
      </div>

      {/* Scrollable miniature train silhouette */}
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex min-w-full flex-col">
          <div className="flex items-end">
            {/* Engine / Locomotive */}
            <div
              className="relative flex h-[62px] w-[54px] shrink-0 flex-col items-center justify-between rounded-l-[20px] rounded-r-md border border-slate-800 bg-gradient-to-br from-slate-700 to-slate-900 px-1.5 py-2 text-white shadow-sm"
              aria-hidden="true"
            >
              <div className="flex w-full items-center gap-1">
                <span className="h-2.5 w-3.5 rounded-br-sm rounded-tl-md bg-sky-300/80" />
                <span className="h-1 flex-1 rounded-full bg-amber-400/90" />
              </div>
              <span className="text-[10px] font-black tracking-widest text-slate-200">
                ENG
              </span>
              <div className="flex w-full justify-around">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              </div>
            </div>

            {ordered.map((coach) => {
              const isSelected = coach.coachName === selectedCoachName;
              const isLoading = coach.coachName === loadingCoachName;
              const hasVacant = coach.vacantBerths > 0;

              return (
                <div key={coach.coachName} className="flex items-center">
                  {/* Coupler */}
                  <div
                    className="h-1.5 w-2 shrink-0 bg-slate-300"
                    aria-hidden="true"
                  />

                  {/* Coach carriage */}
                  <button
                    type="button"
                    onClick={() => onSelectCoach(coach)}
                    aria-pressed={isSelected}
                    className={cn(
                      "group relative flex h-[62px] min-w-[74px] shrink-0 flex-col items-center justify-between rounded-lg border px-2 py-1.5 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40",
                      isSelected
                        ? "border-blue-600 bg-slate-900 text-white shadow-md ring-2 ring-blue-500/25"
                        : hasVacant
                          ? "border-emerald-300 bg-emerald-50/70 text-slate-900 hover:border-emerald-400 hover:bg-emerald-50"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100",
                    )}
                  >
                    {/* Tiny carriage windows */}
                    <div
                      className="flex w-full justify-center gap-1"
                      aria-hidden="true"
                    >
                      {[0, 1, 2].map((idx) => (
                        <span
                          key={idx}
                          className={cn(
                            "h-1 w-2.5 rounded-full",
                            isSelected
                              ? "bg-sky-300/80"
                              : hasVacant
                                ? "bg-emerald-300/80"
                                : "bg-slate-300/80",
                          )}
                        />
                      ))}
                    </div>

                    {/* Coach name + class */}
                    <div className="flex items-baseline gap-1">
                      <span className="text-sm font-extrabold leading-none tracking-tight">
                        {coach.coachName}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase",
                          isSelected ? "text-blue-300" : "text-slate-500",
                        )}
                      >
                        {coach.classCode}
                      </span>
                    </div>

                    {/* Vacancy badge */}
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                        isLoading
                          ? "bg-blue-500/20 text-blue-200"
                          : isSelected
                            ? hasVacant
                              ? "bg-emerald-500/25 text-emerald-200"
                              : "bg-slate-700 text-slate-300"
                            : hasVacant
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-200/80 text-slate-500",
                      )}
                    >
                      {isLoading
                        ? "Loading…"
                        : hasVacant
                          ? `${coach.vacantBerths} open`
                          : "Full"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Rail track */}
          <div
            className="mt-1.5 h-1 w-full rounded-full bg-gradient-to-r from-slate-400 via-slate-300 to-slate-200"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}
