"use client";

import { useId, useState } from "react";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";
import moment from "moment";
import {
  ArrowRight,
  Calendar,
  Clock,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { useSplitBookingAvailability } from "@/lib/hooks/useSplitBookingAvailability";
import {
  buildSplitBookingSelection,
  getLegClassOptions,
  getSelectedLegClass,
  hasClassFare,
  SKIP_LEG,
  type LegClassSelections,
} from "@/lib/splitBookingSelection";
import { isAcClass } from "@/lib/trainClasses";
import type { AlternateLeg } from "./alternatePathsTypes";
import { formatTimeAmPm, getStationDisplayName } from "./alternatePathHelpers";
import {
  SplitTicketBookingModal,
  type SplitTicketBookingModalProps,
} from "./SplitTicketBookingModal";

export interface SplitTicketBookingFlowProps {
  trainNumber: string;
  trainName?: string;
  journeyDate: string;
  legs: AlternateLeg[];
  stationNameMap?: Record<string, string>;
  onClose: () => void;
}

function formatLegBoardingDate(dateStr?: string | null): string {
  if (!dateStr?.trim()) return "";
  const cleaned = dateStr.trim().slice(0, 10);
  const m = moment(cleaned, ["YYYY-MM-DD", "YYYY-M-D", "DD-MM-YYYY"], true);
  if (m.isValid()) return m.format("Do MMMM YYYY");
  const fallback = moment(dateStr);
  return fallback.isValid() ? fallback.format("Do MMMM YYYY") : dateStr;
}

/** Class choices are made after Book Now, before collecting passenger details. */
export function SplitTicketBookingFlow({
  trainNumber,
  trainName,
  journeyDate,
  legs,
  stationNameMap,
  onClose,
}: SplitTicketBookingFlowProps) {
  const groupId = useId();
  useLockBodyScroll(true);
  const [choices, setChoices] = useState<LegClassSelections>({});
  const [details, setDetails] = useState<Omit<
    SplitTicketBookingModalProps,
    "open" | "onClose"
  > | null>(null);
  const confirmedLegs = legs.filter((leg) => leg.segmentKind === "confirmed");
  const isSingleLeg = confirmedLegs.length === 1;
  const hasMultipleClasses = legs.some(
    (leg) => getLegClassOptions(leg).length > 1,
  );
  const availability = useSplitBookingAvailability({
    trainNumber,
    journeyDate,
    legs,
    enabled: hasMultipleClasses && !details,
  });
  const selection = buildSplitBookingSelection(availability.legs, choices);
  const isSkipped = (index: number) => choices[index] === SKIP_LEG;
  const refreshing = [...availability.refreshingLegs].some(
    (index) => !isSkipped(index),
  );
  const hasSelectedAcLeg = selection.legs.some((leg) =>
    isAcClass(leg.travelClass),
  );
  const canContinue =
    !refreshing &&
    selection.totalFare !== null &&
    selection.legs.length >= 1 &&
    hasSelectedAcLeg;
  const toBookingDetails = (): Omit<
    SplitTicketBookingModalProps,
    "open" | "onClose"
  > | null => {
    if (!canContinue || selection.totalFare === null) return null;
    const selectedLegs = selection.legs;
    return {
      trainNumber,
      trainName,
      journeyDate: selectedLegs[0].boardingDate || journeyDate,
      fromStationCode: selectedLegs[0].from,
      toStationCode: selectedLegs[selectedLegs.length - 1].to,
      travelClass: selectedLegs[0].travelClass,
      totalFare: selection.totalFare,
      legs: selectedLegs,
    };
  };
  const bookingDetails =
    details ?? (!hasMultipleClasses ? toBookingDetails() : null);

  if (bookingDetails) {
    return (
      <SplitTicketBookingModal {...bookingDetails} open onClose={onClose} />
    );
  }

  return (
    <div
      className="backdrop-blur-xs fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${groupId}-title`}
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className="flex h-[92dvh] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:h-auto sm:max-h-[85vh] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/80 p-4 sm:px-6">
          <div>
            <h3
              id={`${groupId}-title`}
              className="text-lg font-bold text-slate-900"
            >
              Choose classes for your tickets
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {trainName || "Train"} ({trainNumber}) ·{" "}
              {formatLegBoardingDate(journeyDate) || journeyDate}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close class selection"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setDetails(toBookingDetails());
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 touch-pan-y space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {!isSingleLeg && (
              <p className="text-sm text-slate-600">
                Select classes for the tickets you wish to book. You can skip
                any leg — at least 1 ticket is required.
              </p>
            )}
            {legs.some((leg) => leg.segmentKind !== "confirmed") && (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                Only the available tickets below are included. Unavailable
                journey segments are not reserved.
              </p>
            )}
            {availability.legs.map((leg, index) => {
              if (leg.segmentKind !== "confirmed") return null;
              const options = getLegClassOptions(leg);
              const legSkipped = isSkipped(index);
              const selectedOption = legSkipped
                ? null
                : getSelectedLegClass(leg, choices[index]);
              const formattedDate = formatLegBoardingDate(
                leg.boardingDate || journeyDate,
              );
              const formattedTime = formatTimeAmPm(leg.departureTime);
              return (
                <fieldset
                  key={index}
                  className={cn(
                    "min-w-0 rounded-xl border p-3 transition-colors sm:p-4",
                    legSkipped
                      ? "border-dashed border-slate-300 bg-slate-50/60"
                      : "border-slate-200 bg-white",
                  )}
                >
                  <legend className="max-w-full px-1 text-sm font-bold text-slate-900">
                    Leg {index + 1}:{" "}
                    {leg.trainNumber && (
                      <span className="mr-1.5 inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-xs font-bold text-blue-700">
                        Train {leg.trainNumber}
                      </span>
                    )}
                    {getStationDisplayName(leg.from, stationNameMap)} →{" "}
                    {getStationDisplayName(leg.to, stationNameMap)}
                    {legSkipped && (
                      <span className="ml-2 inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        Skipped
                      </span>
                    )}
                  </legend>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <div className="shadow-2xs inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/90 px-2.5 py-1 text-xs text-blue-900">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      <span className="font-semibold text-blue-800">
                        Boarding:
                      </span>
                      <span className="font-bold text-blue-950">
                        {formattedDate}
                      </span>
                      {formattedTime && (
                        <>
                          <span className="text-blue-300">•</span>
                          <Clock className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                          <span className="font-bold text-blue-950">
                            {formattedTime}
                          </span>
                        </>
                      )}
                    </div>
                    {availability.refreshingLegs.has(index) && (
                      <span
                        role="status"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-500"
                      >
                        <Loader2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                        />
                        Refreshing seat count
                      </span>
                    )}
                    {availability.failedLegs.has(index) && (
                      <span className="text-xs text-amber-700">
                        Couldn’t refresh seat count; showing last known
                        availability.{" "}
                        <button
                          type="button"
                          onClick={availability.retry}
                          className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          Retry
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {options.map((option) => {
                      const selected =
                        !legSkipped &&
                        selectedOption?.travelClass === option.travelClass;
                      const priced = hasClassFare(option);
                      const available = option.isConfirmed !== false;
                      return (
                        <label
                          key={option.travelClass}
                          className={cn(
                            "flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm",
                            !priced || !available
                              ? "cursor-not-allowed border-slate-200 text-slate-400"
                              : selected
                                ? "cursor-pointer border-blue-600 bg-blue-50 text-slate-900"
                                : "cursor-pointer border-slate-200 text-slate-700 hover:border-blue-400 hover:bg-slate-50",
                          )}
                        >
                          <input
                            type="radio"
                            name={`${groupId}-leg-${index}`}
                            aria-label={`Leg ${index + 1}: ${option.travelClass}, ${priced ? `₹${option.fare}` : "fare unavailable"}`}
                            checked={selected}
                            disabled={!priced || !available}
                            onChange={() => {
                              trackAnalyticsEvent({
                                name: "split_booking_class_selected",
                                properties: {
                                  train_number: trainNumber,
                                  leg_index: index,
                                  from_code: leg.from,
                                  to_code: leg.to,
                                  travel_class: option.travelClass,
                                  fare: option.fare ?? null,
                                },
                              });
                              setChoices((current) => ({
                                ...current,
                                [index]: option.travelClass,
                              }));
                            }}
                            className="h-4 w-4 shrink-0 text-blue-600 accent-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-bold">
                              {option.travelClass}
                            </span>
                            <span
                              className={cn(
                                "ml-2 text-xs",
                                available
                                  ? "text-emerald-700"
                                  : "text-amber-700",
                              )}
                            >
                              {option.availabilityDisplayName ||
                                option.railDataStatus ||
                                "Available"}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {priced
                              ? `₹${option.fare.toLocaleString("en-IN")}`
                              : "Fare unavailable"}
                          </span>
                        </label>
                      );
                    })}
                    {!isSingleLeg && (
                      <label
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm",
                          legSkipped
                            ? "border-slate-400 bg-slate-100/80 font-medium text-slate-700"
                            : "border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50",
                        )}
                      >
                        <input
                          type="radio"
                          name={`${groupId}-leg-${index}`}
                          aria-label={`Leg ${index + 1}: Skip this leg`}
                          checked={legSkipped}
                          onChange={() => {
                            trackAnalyticsEvent({
                              name: "split_booking_leg_skipped",
                              properties: {
                                train_number: trainNumber,
                                leg_index: index,
                                from_code: leg.from,
                                to_code: leg.to,
                              },
                            });
                            setChoices((current) => ({
                              ...current,
                              [index]: SKIP_LEG,
                            }));
                          }}
                          className="h-4 w-4 shrink-0 text-slate-500 accent-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-500"
                        />
                        <span className="min-w-0 flex-1">
                          Skip this ticket (do not book this leg)
                        </span>
                      </label>
                    )}
                  </div>
                </fieldset>
              );
            })}
          </div>
          <div className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div
              role="status"
              aria-label="Selected ticket fare"
              className="text-sm text-slate-600"
            >
              {refreshing ? (
                "Refreshing seat count for selected tickets…"
              ) : selection.legs.length === 0 ? (
                "Select at least 1 ticket to continue."
              ) : selection.totalFare === null ? (
                "Choose a priced class for selected tickets to continue."
              ) : !hasSelectedAcLeg ? (
                <span className="font-semibold text-amber-700">
                  Online booking requires at least 1 AC ticket. Please select an
                  AC class or book on IRCTC.
                </span>
              ) : (
                <>
                  Ticket fare ({selection.legs.length}{" "}
                  {selection.legs.length === 1 ? "ticket" : "tickets"}):{" "}
                  <strong className="text-lg tabular-nums text-slate-900">
                    ₹{selection.totalFare.toLocaleString("en-IN")}
                  </strong>
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={!canContinue}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue to passenger details <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Trust Strip */}
        <div className="shrink-0 border-t border-slate-100 bg-slate-50/90 px-3.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-2.5">
          <div className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-slate-600">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Live seat availability from IRCTC</span>
          </div>
        </div>
      </div>
    </div>
  );
}
