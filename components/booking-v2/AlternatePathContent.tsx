"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import moment from "moment";
import { apiClient } from "@/lib/api";
import {
  trackAnalyticsEvent,
  trackAlertRequested,
} from "@/lib/analytics/track";
import { cn } from "@/lib/utils";
import {
  alternatePathItemSpan,
  alternatePathItemTrainNumber,
  buildAlternatePathDisplayItems,
  groupConnectingTrainTickets,
  type AlternatePathDisplayItem,
} from "@/lib/bookingV2AlternatePathsDisplay";
import {
  getLegClassOptions,
  hasClassFare,
  hasAtLeastOneAcLeg,
} from "@/lib/splitBookingSelection";
import { countConfirmedAlternateLegs } from "@/lib/trainSearchV2Sort";
import { irctcBookingRedirect } from "@/lib/irctcBookingRedirect";
import type { StationChartMetaItem } from "@/lib/trainCompositionStationsMeta";
import { isValidEmail } from "@/lib/validation";
import { useContactFields } from "@/lib/contact";
import { useChartAlertPayments } from "@/lib/hooks/useChartAlertPayments";
import { useSplitBookingFeatureFlag } from "@/lib/hooks/useSplitBookingFeatureFlag";
import {
  createFreeChartAlert,
  getChartAlertErrorMessage,
  startChartAlertPayment,
  type ChartAlertPaymentLink,
} from "@/lib/chart-alert-payments";
import { useChartAlertPrice } from "@/lib/hooks/useChartAlertPrice";
import {
  ChartAlertPaymentModal,
  type ChartAlertPaymentModalJourney,
} from "@/components/payments/ChartAlertPaymentModal";
import { ChartAlertTrustFooter } from "@/components/payments/ChartAlertTrustFooter";
import { ChartAlertCallConsentFields } from "@/components/payments/ChartAlertCallConsentFields";
import {
  chartAlertCallSignupFields,
  chartAlertMobileConsentError,
} from "@/lib/chart-alert-call-consent";
import { useChartAlertSeatsFoundCallsEnabled } from "@/lib/hooks/useChartAlertSeatsFoundCallsEnabled";
import {
  ArrowRight,
  BellRing,
  Clock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { NextReleaseBottomSheet } from "./NextReleaseBottomSheet";
import {
  SplitTicketBookingFlow,
  type SplitTicketBookingFlowProps,
} from "./SplitTicketBookingFlow";
import type {
  AlternateLeg,
  AlternatePathProgressEvent,
  AlternatePathsResponse,
} from "./alternatePathsTypes";
import {
  chartMomentHasPassedIst,
  collapsedAlternatePathTimingSummary,
  connectionLayoverMinutes,
  formatChartMomentIst,
  formatDurationMinutes,
  getStationDisplayName,
  isLegAlertSet,
  markLegAlertSet,
  parseChartDateTimeIst,
} from "./alternatePathHelpers";

/** Converts a raw progress event into a human-readable status line and icon. */
function describeProgressEvent(
  ev: AlternatePathProgressEvent,
  journeyFrom: string,
  journeyTo: string,
): {
  icon: string;
  text: string;
  kind: "neutral" | "success" | "warn" | "done";
} {
  switch (ev.type) {
    case "schedule_ok":
      return {
        icon: "🗺️",
        text: `Route map loaded${ev.trainName ? ` for ${ev.trainName}` : ""} — ${ev.stopCount} stations`,
        kind: "neutral",
      };
    case "schedule_fail":
      return {
        icon: "⚠️",
        text: "Could not load train schedule",
        kind: "warn",
      };
    case "route_ok":
      return {
        icon: "📍",
        text: `Scanning ${ev.stopCount} stops between ${ev.from} and ${ev.to}`,
        kind: "neutral",
      };
    case "route_fail":
      return {
        icon: "⚠️",
        text: `${ev.from} → ${ev.to} not found on this train's route`,
        kind: "warn",
      };
    case "hop_confirmed":
      return {
        icon: "✅",
        text: `Found ${ev.travelClass} ticket${ev.fare != null ? ` (₹${ev.fare})` : ""} — ${ev.from} → ${ev.to}`,
        kind: "success",
      };
    case "hop_unavailable":
      return {
        icon: "🔍",
        text: `Exploring options from ${ev.from} → ${ev.to}…`,
        kind: "neutral",
      };
    case "train_departed":
      return {
        icon: "⏰",
        text: `Train has already departed from ${ev.from}`,
        kind: "warn",
      };
    case "probing_hop":
      return {
        icon: "🔍",
        text: `Checking availability from ${ev.from} → ${ev.to}…`,
        kind: "neutral",
      };
    case "done":
      if (ev.isComplete) {
        return {
          icon: "🎉",
          text: `Full journey covered in ${ev.legCount} segment${ev.legCount !== 1 ? "s" : ""}${ev.totalFare != null ? ` — ₹${ev.totalFare} total` : ""}`,
          kind: "done",
        };
      }
      return {
        icon: ev.legCount > 0 ? "🔶" : "😔",
        text:
          ev.legCount > 0
            ? `Found ${ev.legCount} confirmed segment${ev.legCount !== 1 ? "s" : ""}. Checking remaining ${journeyFrom} → ${journeyTo} stretch…`
            : `No confirmed tickets found for ${journeyFrom} → ${journeyTo}`,
        kind: ev.legCount > 0 ? "warn" : "warn",
      };
  }
}

function AlternatePathProgressFeed({
  events,
  from,
  to,
}: {
  events: AlternatePathProgressEvent[];
  from: string;
  to: string;
}) {
  const progress = useMemo(() => {
    const hasDone = events.some((e) => e.type === "done");
    if (hasDone) return 100;

    let p = 0;
    for (const ev of events) {
      if (ev.type === "schedule_ok") p += 15;
      else if (ev.type === "route_ok") p += 15;
      else if (ev.type === "hop_unavailable" || ev.type === "hop_confirmed") {
        p += (94 - p) * 0.25;
      }
    }
    // Cap at 99% until done
    return Math.min(99, Math.floor(p));
  }, [events]);
  const displayEvents = useMemo(() => {
    // Show only a single, high-level status line while loading. The +/-3-station
    // offset retries re-emit per-hop ("found route") events on every attempt, so
    // accumulating them made the same routes appear many times in the UI. Surface
    // just the latest route-level step here; the final set of tickets is rendered
    // from the result once the search completes.
    const HIDE = new Set([
      "schedule_ok",
      "done",
      "hop_confirmed",
      "hop_unavailable",
    ]);
    const visible = events.filter((ev) => !HIDE.has(ev.type));
    const last = visible[visible.length - 1];
    return last ? [last] : [];
  }, [events]);

  return (
    <div
      className="py-4"
      role="status"
      aria-live="polite"
      aria-label="Search progress"
    >
      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600 ${progress === 100 ? "border-t-emerald-500 opacity-0 transition-opacity" : ""}`}
              aria-hidden
            />
            <p className="text-sm font-semibold text-gray-700">
              {progress === 100
                ? "Search complete!"
                : "Searching for the best seats…"}
            </p>
          </div>
          <span className="text-xs font-bold tabular-nums text-gray-500">
            {progress}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${progress === 100 ? "bg-emerald-500" : "bg-blue-600"}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
      {displayEvents.length > 0 && (
        <ol className="space-y-1.5 pl-1" aria-label="Steps completed">
          {displayEvents.map((ev, i) => {
            const { icon, text, kind } = describeProgressEvent(ev, from, to);
            return (
              <li
                key={i}
                className={cn(
                  "flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-sm",
                  kind === "success" && "bg-emerald-50 text-emerald-900",
                  kind === "warn" && "bg-amber-50 text-amber-900",
                  kind === "done" && "bg-blue-50 font-semibold text-blue-900",
                  kind === "neutral" && "text-gray-600",
                )}
              >
                <span
                  aria-hidden
                  className="mt-0.5 shrink-0 text-base leading-none"
                >
                  {icon}
                </span>
                <span>{text}</span>
              </li>
            );
          })}
        </ol>
      )}
      {displayEvents.length === 0 && (
        <p className="text-xs text-gray-400">Contacting rail systems…</p>
      )}
      <span className="sr-only">Finding best available seats, please wait</span>
    </div>
  );
}

function CompactLegChartCta({
  trainNumber,
  trainName,
  journeyDate,
  legFrom,
  legTo,
  classCode,
  stationNameMap,
  trainStartDate,
  flush = false,
}: {
  trainNumber: string;
  trainName?: string | null;
  journeyDate: string;
  legFrom: string;
  legTo: string;
  classCode: string;
  stationNameMap?: Record<string, string>;
  trainStartDate?: string | null;
  /** Tighter padding inside nested mobile cards; no side pad on desktop embeds. */
  flush?: boolean;
}) {
  const shellPad = flush
    ? "px-2.5 py-2.5 sm:px-0 sm:py-3"
    : "px-3 py-2.5 sm:px-4 sm:py-3";
  const [open, setOpen] = useState(false);
  const { email, setEmail, mobile, setMobile, persistContact } =
    useContactFields();
  const [phoneCallConsent, setPhoneCallConsent] = useState(false);
  const callsEnabled = useChartAlertSeatsFoundCallsEnabled(email);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [alreadySet, setAlreadySet] = useState(false);
  const { isFreeAlerts, getButtonLabel } = useChartAlertPayments();
  const [payment, setPayment] = useState<{
    link: ChartAlertPaymentLink;
    ref: string;
    journey: ChartAlertPaymentModalJourney;
  } | null>(null);
  const [chartTimeLabel, setChartTimeLabel] = useState<string | null>(null);
  const [chartTimeLoading, setChartTimeLoading] = useState(false);
  const [chartIsPrepared, setChartIsPrepared] = useState<boolean | null>(null);
  const [activeChartSource, setActiveChartSource] = useState<
    "one" | "two" | null
  >(null);
  const [meta, setMeta] = useState<StationChartMetaItem | null>(null);
  const [showNextReleaseSheet, setShowNextReleaseSheet] = useState(false);
  const alertPrice = useChartAlertPrice(classCode);

  useEffect(() => {
    if (isLegAlertSet(trainNumber, legFrom, legTo, journeyDate)) {
      setAlreadySet(true);
      setDone(true);
    }
  }, [trainNumber, legFrom, legTo, journeyDate]);

  // Fetch chart preparation time
  useEffect(() => {
    let cancel = false;
    setChartTimeLoading(true);

    apiClient
      .post<{ stations: StationChartMetaItem[] }>(
        "/api/train-composition/stations-meta",
        {
          trainNumber: trainNumber.trim(),
          journeyDate: journeyDate.trim(),
          sourceStation: legFrom.trim().toUpperCase(),
          refreshFromIrctc: false,
        },
        { timeout: 120_000 },
      )
      .then((r) => {
        if (cancel) return;
        const mObj = r.data?.stations?.[0];
        setMeta(mObj ?? null);
        const c1Time = mObj?.chartOneTime?.trim();
        const c1Offset = mObj?.chartOneDayOffset ?? 0;
        const c2Time = mObj?.chartTwoTime?.trim();
        const c2Offset =
          mObj?.chartTwoDayOffset !== null &&
          mObj?.chartTwoDayOffset !== undefined
            ? mObj.chartTwoDayOffset
            : mObj?.chartTwoIsNextDay
              ? 1
              : 0;

        if (journeyDate) {
          const ymd = (trainStartDate || journeyDate).trim().slice(0, 10);
          let targetM: moment.Moment | null = null;
          let isPrep = false;

          if (c1Time) {
            const m1 = parseChartDateTimeIst(ymd, c1Time, c1Offset);
            if (m1) {
              const isPrep1 = chartMomentHasPassedIst(m1);
              let m2: moment.Moment | null = null;
              let isPrep2 = false;

              if (c2Time) {
                m2 = parseChartDateTimeIst(ymd, c2Time, c2Offset);
                if (m2) {
                  isPrep2 = chartMomentHasPassedIst(m2);
                }
              }

              if (isPrep1 && m2 && isPrep2) {
                targetM = m2;
                isPrep = true;
                setActiveChartSource("two");
              } else if (isPrep1) {
                targetM = m1;
                isPrep = true;
                setActiveChartSource("one");
              } else {
                targetM = m1;
                isPrep = false;
                setActiveChartSource("one");
              }
            }
          }

          if (targetM) {
            setChartTimeLabel(formatChartMomentIst(targetM));
            setChartIsPrepared(isPrep);
          }
        }
      })
      .catch(() => {
        if (cancel) return;
        trackAnalyticsEvent({
          name: "chart_time_load_failed_booking_popup",
          properties: { trainNumber, legFrom, journeyDate },
        });
      })
      .finally(() => {
        if (!cancel) {
          setChartTimeLoading(false);
        }
      });
    return () => {
      cancel = true;
    };
  }, [trainNumber, journeyDate, legFrom, trainStartDate]);

  const handlePaid = useCallback(
    (journeyPaid: ChartAlertPaymentModalJourney) => {
      markLegAlertSet(
        journeyPaid.trainNumber,
        journeyPaid.fromStationCode,
        journeyPaid.toStationCode,
        journeyPaid.journeyDate,
      );
      setDone(true);
      setAlreadySet(true);
      setOpen(false);
      setPayment(null);
    },
    [],
  );

  const subscribe = useCallback(async () => {
    const em = email.trim() || undefined;
    const mob = mobile.trim() || undefined;
    if (!em) {
      setError("Please enter your email address.");
      return;
    }
    if (!isValidEmail(em)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (callsEnabled) {
      const mobileError = chartAlertMobileConsentError({
        mobile: mob ?? "",
        phoneCallConsent,
      });
      if (mobileError) {
        setError(mobileError);
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      persistContact();
      const journey: ChartAlertPaymentModalJourney = {
        trainNumber: trainNumber.trim(),
        trainName: trainName?.trim() || undefined,
        fromStationCode: legFrom.trim().toUpperCase(),
        toStationCode: legTo.trim().toUpperCase(),
        journeyDate: journeyDate.trim().slice(0, 10),
        classCode: classCode.trim().toUpperCase(),
      };
      const pinnedChartArgs = meta?.chartOneTime?.trim()
        ? {
            chartTimeLocal: meta.chartOneTime.trim(),
            ...(meta.chartOneDayOffset !== null &&
            meta.chartOneDayOffset !== undefined
              ? { chartOneDayOffset: meta.chartOneDayOffset }
              : {}),
            ...(meta.chartTwoTime?.trim()
              ? { chartTwoTimeLocal: meta.chartTwoTime.trim() }
              : {}),
            ...(meta.chartTwoDayOffset !== null &&
            meta.chartTwoDayOffset !== undefined
              ? { chartTwoDayOffset: meta.chartTwoDayOffset }
              : {}),
          }
        : {};
      if (isFreeAlerts) {
        await createFreeChartAlert({
          ...journey,
          trainStartDate: trainStartDate ?? undefined,
          stationCodesToMonitor: [legFrom.trim().toUpperCase()],
          email: em,
          ...chartAlertCallSignupFields(
            callsEnabled,
            mob ?? "",
            phoneCallConsent,
          ),
          ...pinnedChartArgs,
        });
        handlePaid(journey);
        trackAlertRequested({
          success: true,
          source: "gap_leg_modal",
          trainNumber: journey.trainNumber,
          trainName: journey.trainName,
          fromCode: journey.fromStationCode,
          toCode: journey.toStationCode,
          journeyDate: journey.journeyDate,
          classCode: journey.classCode,
          email: em,
          mobile: mob,
        });
        return;
      }
      const link = await startChartAlertPayment(
        {
          ...journey,
          trainStartDate: trainStartDate ?? undefined,
          stationCodesToMonitor: [legFrom.trim().toUpperCase()],
          email: em,
          ...chartAlertCallSignupFields(
            callsEnabled,
            mob ?? "",
            phoneCallConsent,
          ),
          ...pinnedChartArgs,
        },
        "search_panel",
        alertPrice,
      );
      setPayment({ link, ref: link.ref, journey });
    } catch (err: unknown) {
      const msg = getChartAlertErrorMessage(err, "Failed to set alert.");
      setError(msg);
      trackAlertRequested({
        success: false,
        source: "gap_leg_modal",
        trainNumber: trainNumber.trim(),
        trainName: trainName?.trim() || undefined,
        fromCode: legFrom.trim().toUpperCase(),
        toCode: legTo.trim().toUpperCase(),
        journeyDate: journeyDate.trim(),
        classCode: classCode.trim().toUpperCase(),
        email: em,
        mobile: mob,
        error: msg,
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    email,
    mobile,
    trainNumber,
    trainName,
    legFrom,
    legTo,
    journeyDate,
    classCode,
    trainStartDate,
    meta,
    isFreeAlerts,
    persistContact,
    handlePaid,
    phoneCallConsent,
    callsEnabled,
  ]);

  const statusHeader = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex shrink-0 items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
        Not Available
      </span>
      <span className="text-xs font-medium text-slate-500">
        Buy ticket from TTE in train
      </span>
    </div>
  );

  if (done || alreadySet) {
    return (
      <div className={cn("flex flex-col gap-2.5", shellPad)}>
        {statusHeader}
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 sm:px-3 sm:py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
              ✓
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-snug text-emerald-900 sm:text-sm">
                Alert active for this leg
              </p>
              {chartTimeLabel && (
                <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                  Will notify at {chartTimeLabel}
                </p>
              )}
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-100/90 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
            ✓ Alert set
          </span>
        </div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className={cn("flex flex-col gap-2.5", shellPad)}>
        {statusHeader}
        <div className="flex flex-col gap-2.5 rounded-lg border border-blue-100 bg-blue-50/60 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-3 sm:py-2.5">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100/80 text-blue-600 sm:mt-0">
              <BellRing className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              {chartTimeLoading ? (
                <div className="flex animate-pulse items-center gap-2 text-xs font-medium italic text-slate-500">
                  <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                  <span>Loading chart time...</span>
                </div>
              ) : chartTimeLabel ? (
                <div>
                  <p className="text-xs font-semibold leading-snug text-slate-900 sm:text-sm">
                    {chartIsPrepared ? (
                      <span className="font-bold text-rose-700">
                        Chart for {legFrom} was released at {chartTimeLabel}
                      </span>
                    ) : (
                      <>
                        New tickets open at{" "}
                        <span className="font-bold text-blue-700">
                          {chartTimeLabel}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {chartIsPrepared
                      ? "Vacant berths were released during chart prep"
                      : "Get notified as soon as charts are prepared"}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                    Get notified when chart prepares
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    We&apos;ll alert you when chart preparation releases seats
                  </p>
                </div>
              )}
            </div>
          </div>

          {showNextReleaseSheet && meta?.chartNextRemoteStation && (
            <NextReleaseBottomSheet
              trainNumber={trainNumber}
              journeyDate={journeyDate}
              stationCode={meta.chartNextRemoteStation}
              onClose={() => setShowNextReleaseSheet(false)}
            />
          )}

          {!chartIsPrepared && (
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setError(null);
                trackAnalyticsEvent({
                  name: "chart_alert_opened",
                  properties: {
                    source: "search_panel",
                    train_number: trainNumber.trim(),
                    station_code: legFrom.trim().toUpperCase(),
                  },
                });
              }}
              className="inline-flex w-full shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.98] sm:w-auto sm:px-4 sm:py-2"
            >
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              Get Ticket Alert
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={cn("flex flex-col gap-2.5", shellPad)}>
        {statusHeader}
        <div className="w-full rounded-lg border border-blue-200 bg-blue-50/70 p-3 sm:p-3.5">
          <div className="mb-2.5 flex items-start gap-2">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <p className="text-xs font-semibold leading-snug text-blue-950">
              {chartTimeLoading ? (
                <span className="inline-flex items-center gap-1.5 italic text-blue-600/80">
                  <span className="h-2 w-2 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                  Loading chart time...
                </span>
              ) : chartTimeLabel ? (
                `Get notified when chart prepares at ${chartTimeLabel} on ${getStationDisplayName(legFrom, stationNameMap)} → ${getStationDisplayName(legTo, stationNameMap)} route`
              ) : (
                `Get notified when chart prepares on ${getStationDisplayName(legFrom, stationNameMap)} → ${getStationDisplayName(legTo, stationNameMap)} route`
              )}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:gap-1.5">
            <input
              type="email"
              required
              className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-xs placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Email address (required)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="mt-2">
            <ChartAlertCallConsentFields
              idPrefix={`gap-leg-${legFrom}-${legTo}`}
              enabled={callsEnabled}
              mobile={mobile}
              onMobileChange={setMobile}
              phoneCallConsent={phoneCallConsent}
              onPhoneCallConsentChange={setPhoneCallConsent}
              chartTimeLocal={meta?.chartOneTime}
            />
          </div>
          <div className="mt-2.5 flex items-center">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void subscribe()}
              className="flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 sm:w-auto"
            >
              {getButtonLabel({
                loading: submitting,
                price: alertPrice,
                verb: "set",
              })}
            </button>
          </div>
          {error && (
            <p className="mt-2 text-xs font-medium text-red-700">{error}</p>
          )}
          <div className="mt-2.5">
            <ChartAlertTrustFooter />
          </div>
        </div>
      </div>
      {payment && (
        <ChartAlertPaymentModal
          open
          onClose={() => setPayment(null)}
          payment={payment.link}
          paymentRef={payment.ref}
          journey={payment.journey}
          source="search_panel"
          onPaid={handlePaid}
        />
      )}
    </>
  );
}

function countStationsBetween(
  route: string[] | undefined,
  fromStationCode: string,
  toStationCode: string,
): number | null {
  if (!route?.length) return null;
  const from = fromStationCode.trim().toUpperCase();
  const to = toStationCode.trim().toUpperCase();
  const fromIndex = route.findIndex((code) => code.toUpperCase() === from);
  const toIndex = route.findIndex((code) => code.toUpperCase() === to);
  if (fromIndex < 0 || toIndex <= fromIndex) return null;
  const between = toIndex - fromIndex - 1;
  return between > 0 ? between : null;
}

function segmentTrainName(
  item: AlternatePathDisplayItem<AlternateLeg>,
): string | null {
  const leg = item.kind === "single" ? item.leg : item.legs[0];
  return leg?.trainName?.trim() || null;
}

function SegmentTiming({
  timing,
  parenDuration = false,
}: {
  timing: ReturnType<typeof collapsedAlternatePathTimingSummary>;
  /** When true, duration uses `(10h 58m)` style; otherwise `· 10h 58m`. */
  parenDuration?: boolean;
}) {
  if (!timing) return null;
  const { timePart, durationLabel } = timing;
  const duration = durationLabel
    ? parenDuration
      ? `${timePart ? " " : ""}(${durationLabel})`
      : `${timePart ? " · " : ""}${durationLabel}`
    : null;
  return (
    <span className="text-[11px] tabular-nums text-slate-500 sm:text-xs">
      {timePart}
      {duration ? <span className="text-slate-400">{duration}</span> : null}
    </span>
  );
}

function JourneyStepMarker({
  index,
  confirmed = false,
  isLast,
}: {
  index: number;
  confirmed?: boolean;
  isLast: boolean;
}) {
  return (
    <div className="flex w-6 shrink-0 flex-col items-center sm:w-9">
      <span
        className={cn(
          "relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold tabular-nums text-white shadow-sm sm:h-8 sm:w-8 sm:text-xs",
          confirmed ? "bg-emerald-600" : "bg-slate-700",
        )}
      >
        {index}
      </span>
      {!isLast && (
        <div
          className={cn(
            "w-0.5 flex-1",
            confirmed ? "bg-emerald-500/70" : "bg-slate-200",
          )}
        />
      )}
    </div>
  );
}

/** Hollow-node dashed rail for same-train ticket hops inside a connecting group. */
function SubSegmentRail({ isLast }: { isLast: boolean }) {
  return (
    <div className="flex w-3 shrink-0 flex-col items-center pt-1.5">
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-slate-300 bg-white"
        aria-hidden
      />
      {!isLast && (
        <div className="my-1 w-px flex-1 border-l border-dashed border-slate-300" />
      )}
    </div>
  );
}

function ConnectionLayoverBanner({
  minutes,
  stationCode,
  stationNameMap,
}: {
  minutes: number;
  stationCode: string;
  stationNameMap?: Record<string, string>;
}) {
  return (
    <div className="mb-4 flex justify-center pl-8 pr-1 sm:ml-9 sm:justify-start sm:px-0">
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 sm:py-1 sm:text-xs">
        <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden />
        <span className="min-w-0 break-words">
          Layover: {formatDurationMinutes(minutes)} at{" "}
          {getStationDisplayName(stationCode, stationNameMap)}
        </span>
      </span>
    </div>
  );
}

function JourneySegmentCard({
  item,
  label,
  altResult,
  altTrainName,
  altAvlClasses,
  journeyDate,
  fromCode,
  toCode,
  showTrainBadge,
  showEarlierHint,
  showFurtherHint,
  showRouteHeader = true,
  embedded,
  canStartBooking,
  onOpenSchedule,
  source,
}: {
  item: AlternatePathDisplayItem<AlternateLeg>;
  label?: string | null;
  altResult: AlternatePathsResponse;
  altTrainName: string | null;
  altAvlClasses: string[] | undefined;
  journeyDate: string | null;
  fromCode?: string;
  toCode?: string;
  showTrainBadge: boolean;
  showEarlierHint: boolean;
  showFurtherHint: boolean;
  showRouteHeader?: boolean;
  embedded: boolean;
  canStartBooking: boolean;
  onOpenSchedule: (trainNumber: string, from: string, to: string) => void;
  source?: string;
}) {
  const isSingle = item.kind === "single";
  const leg = isSingle ? item.leg : null;
  const isConfirmed = leg?.segmentKind === "confirmed";
  const primaryLeg = item.kind === "single" ? item.leg : item.legs[0];
  const span = alternatePathItemSpan(item);
  const trainNumber = alternatePathItemTrainNumber(item) || null;
  const trainName = segmentTrainName(item);
  const stationsBetween = countStationsBetween(
    altResult.stationCodesOnRoute,
    span.from,
    span.to,
  );
  const timing = collapsedAlternatePathTimingSummary(
    item.kind === "single" ? [item.leg] : item.legs,
  );
  const classOptions = isConfirmed && leg ? getLegClassOptions(leg) : [];
  const earlierHint =
    Boolean(leg) &&
    showEarlierHint &&
    Boolean(fromCode) &&
    leg!.from.toUpperCase() !== fromCode!.toUpperCase();
  const furtherHint =
    Boolean(leg) &&
    showFurtherHint &&
    Boolean(toCode) &&
    leg!.to.toUpperCase() !== toCode!.toUpperCase();

  const boardingHints =
    earlierHint || furtherHint ? (
      <div className="flex flex-wrap gap-1.5">
        {earlierHint ? (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 sm:text-[11px]">
            Book from earlier station: {leg!.from}
          </span>
        ) : null}
        {furtherHint ? (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 sm:text-[11px]">
            Book to further station: {leg!.to}
          </span>
        ) : null}
      </div>
    ) : null;

  const routeLabel = (
    <span className="text-xs font-bold leading-snug text-slate-900 sm:text-sm">
      {getStationDisplayName(span.from, altResult.stationNameMap)} →{" "}
      {getStationDisplayName(span.to, altResult.stationNameMap)}
    </span>
  );
  const padX = embedded ? "px-2.5 sm:px-0" : "px-3 sm:px-4";

  return (
    <div
      className={cn(
        "min-w-0 overflow-hidden",
        embedded
          ? "w-full rounded-lg border border-slate-200 bg-white sm:rounded-none sm:border-0"
          : isConfirmed
            ? "mb-3 flex-1 rounded-xl border border-emerald-200 bg-white shadow-sm"
            : "mb-3 flex-1 rounded-xl border border-slate-200 bg-white shadow-sm",
      )}
    >
      {showRouteHeader && (
        <div
          className={cn(
            "space-y-1.5 py-2.5",
            padX,
            embedded
              ? "bg-white"
              : isConfirmed
                ? "border-b border-emerald-100 bg-emerald-50/60"
                : "border-b border-slate-100 bg-slate-50/50",
          )}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {label ? (
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white sm:text-[11px]",
                  isConfirmed ? "bg-emerald-600" : "bg-slate-500",
                )}
              >
                {label}
              </span>
            ) : null}
            {showTrainBadge && trainNumber && (
              <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                Train {trainNumber}
                {trainName ? ` · ${trainName}` : ""}
              </span>
            )}
            {stationsBetween != null && (
              <button
                type="button"
                onClick={() => {
                  onOpenSchedule(
                    trainNumber || altResult.trainNumber,
                    span.from,
                    span.to,
                  );
                }}
                className="text-[10px] font-bold uppercase tracking-wider text-blue-600/80 transition-colors hover:text-blue-800"
              >
                {stationsBetween}{" "}
                {stationsBetween === 1 ? "Station" : "Stations"}
              </button>
            )}
            {routeLabel}
          </div>
          <SegmentTiming timing={timing} />
          {boardingHints}
        </div>
      )}
      {!showRouteHeader && boardingHints ? (
        <div className={cn("pb-1 pt-2.5", padX)}>{boardingHints}</div>
      ) : null}
      {leg && isConfirmed && classOptions.length > 0 && (
        <div className="min-w-0 divide-y divide-slate-100">
          {classOptions.map((opt) => {
            const optHref = irctcBookingRedirect({
              from: leg.from,
              to: leg.to,
              trainNo: trainNumber || altResult.trainNumber,
              classCode: opt.travelClass,
            });
            return (
              <div
                key={opt.travelClass}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-x-2 gap-y-2 py-2.5",
                  padX,
                )}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-fit shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                    {opt.travelClass}
                  </span>
                  <span className="text-xs font-bold text-emerald-700 sm:text-sm">
                    {opt.availabilityDisplayName ??
                      opt.railDataStatus ??
                      "Available"}
                  </span>
                  {hasClassFare(opt) && (
                    <span className="text-xs font-bold tabular-nums text-slate-900 sm:text-sm">
                      ₹{Number(opt.fare).toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
                {canStartBooking ? (
                  <span className="shrink-0 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    Available
                  </span>
                ) : (
                  <a
                    href={optHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackAnalyticsEvent({
                        name: "alternate_paths_irctc_clicked",
                        properties: {
                          train_number: altResult.trainNumber,
                          from_code: leg.from,
                          to_code: leg.to,
                          class_code: opt.travelClass,
                          trainStartDate: altResult.trainStartDate ?? undefined,
                          ...(source ? { source } : {}),
                        },
                      })
                    }
                    className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.98] sm:px-4"
                  >
                    Book Now
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!isConfirmed && (
        <CompactLegChartCta
          trainNumber={trainNumber || altResult.trainNumber}
          trainName={trainName ?? altTrainName}
          journeyDate={primaryLeg?.boardingDate || journeyDate || ""}
          legFrom={span.from}
          legTo={span.to}
          classCode={primaryLeg?.travelClass ?? altAvlClasses?.[0] ?? "SL"}
          stationNameMap={altResult.stationNameMap}
          trainStartDate={trainNumber ? undefined : altResult.trainStartDate}
          flush={embedded}
        />
      )}
    </div>
  );
}

export interface AlternatePathContentProps {
  // Alt-path state (from useAlternatePaths)
  altForTrain: string | null;
  altTrainName: string | null;
  altAvlClasses: string[] | undefined;
  altLoading: boolean;
  altResult: AlternatePathsResponse | null;
  altError: string | null;
  altProgress: AlternatePathProgressEvent[];

  // Display inputs
  journeyDate: string | null;
  /** Journey origin code (user's search "from" / PNR boarding station). */
  fromCode?: string;
  /** Journey destination code (user's search "to" / PNR reservation-upto). */
  toCode?: string;

  // Admin + share
  isAdminUser: boolean;
  shareBusy?: boolean;
  onShare?: () => void;
  /** Admin callback to refresh tickets for this train (bypasses cache, calls APIs, updates cache). */
  onRefresh?: () => Promise<void> | void;
  /** Whether a refresh is currently in-flight. */
  isRefreshing?: boolean;
  /** Ref attached to the scrollable capture container for screenshot sharing. */
  captureRef?: React.Ref<HTMLDivElement>;

  /** Closes/clears the displayed result. */
  onClose: () => void;
  /** Opens the train-schedule modal highlighting a leg span. */
  onOpenSchedule: (trainNumber: string, from: string, to: string) => void;

  /** When true, disables the "There are no full seats available in this journey" banner (e.g. for Train Search V2). */
  hideSearchAllTrainsBanner?: boolean;

  /** Optional analytics source tag (e.g. "skyscanner_search_experiment"). */
  source?: string;
}

/**
 * The alternate-paths result body (progress feed, fare summary, booking CTA, and
 * the journey-legs list). Shared by the homepage Route/PNR tabs and the
 * standalone `/pnr-status` page via `SearchPnrPanel`.
 */
export function AlternatePathContent({
  altForTrain,
  altTrainName,
  altAvlClasses,
  altLoading,
  altResult,
  altError,
  altProgress,
  journeyDate,
  fromCode,
  toCode,
  isAdminUser,
  shareBusy,
  onShare,
  onRefresh,
  isRefreshing,
  captureRef,
  onClose,
  onOpenSchedule,
  hideSearchAllTrainsBanner = false,
  source,
}: AlternatePathContentProps) {
  const isSplitBookingEnabled = useSplitBookingFeatureFlag();
  const [bookingRequest, setBookingRequest] = useState<Omit<
    SplitTicketBookingFlowProps,
    "onClose"
  > | null>(null);

  /** Flat list of display items: each is a single leg card or a collapsed "no tickets" span. */
  const alternatePathDisplayItems = useMemo(
    () =>
      altResult?.legs.length
        ? buildAlternatePathDisplayItems(altResult.legs)
        : [],
    [altResult],
  );

  /** Same-train segments grouped into one ticket when the journey changes trains. */
  const connectingTrainTickets = useMemo(
    () => groupConnectingTrainTickets(alternatePathDisplayItems),
    [alternatePathDisplayItems],
  );

  /** Bookable legs only — realtime filler hops are not tickets. */
  const confirmedLegCount = useMemo(
    () => countConfirmedAlternateLegs(altResult?.legs, altResult?.legCount),
    [altResult],
  );

  /** Has at least 1 confirmed AC leg. */
  const hasAcLeg = useMemo(
    () => hasAtLeastOneAcLeg(altResult?.legs),
    [altResult?.legs],
  );

  /** Booking is enabled only if enabled in PostHog flag AND has at least 1 AC leg. */
  const canStartBooking =
    isSplitBookingEnabled && confirmedLegCount >= 1 && hasAcLeg;

  const journeyDateLabel = journeyDate
    ? moment(journeyDate, "YYYY-MM-DD").format("D MMM YYYY")
    : null;

  /** Connecting journeys: "Name1 → Name2 (num1 → num2)". Else single-train title. */
  const bestSeatsHeading = useMemo(() => {
    if (connectingTrainTickets?.length) {
      const names = connectingTrainTickets.map((group) => {
        const lead = group.segments[0];
        return (
          (lead ? segmentTrainName(lead.item) : null) ||
          `Train ${group.trainNumber}`
        );
      });
      return `${names.join(" → ")} (${connectingTrainTickets
        .map((group) => group.trainNumber)
        .join(" → ")})`;
    }
    const name = (altTrainName?.trim() || "Train").replace(/\s*➔\s*/g, " → ");
    const number = altForTrain?.trim();
    return number ? `${name} (${number.replace(/\s*\/\s*/g, " → ")})` : name;
  }, [altForTrain, altTrainName, connectingTrainTickets]);

  const renderSegment = (
    item: AlternatePathDisplayItem<AlternateLeg>,
    options: {
      label?: string | null;
      showTrainBadge: boolean;
      embedded: boolean;
      showRouteHeader?: boolean;
      showEarlierHint: boolean;
      showFurtherHint: boolean;
    },
  ) => {
    if (!altResult) return null;
    return (
      <JourneySegmentCard
        item={item}
        altResult={altResult}
        altTrainName={altTrainName}
        altAvlClasses={altAvlClasses}
        journeyDate={journeyDate}
        fromCode={fromCode}
        toCode={toCode}
        canStartBooking={canStartBooking}
        onOpenSchedule={onOpenSchedule}
        source={source}
        {...options}
      />
    );
  };

  // One-click "search all other trains" for the same route/date — shown once the
  // search is done and this train can't fully confirm the journey (no complete
  // path, or an error). Navigates to the homepage route search (which auto-runs
  // from the from/to/date query params), so it works from the Route tab, the PNR
  // tab, and the standalone /pnr-status page alike.
  const searchAllTrainsHref =
    fromCode && toCode
      ? `/?from=${encodeURIComponent(fromCode)}&to=${encodeURIComponent(toCode)}${
          journeyDate
            ? `&date=${encodeURIComponent(journeyDate.slice(0, 10))}`
            : ""
        }`
      : null;
  const showSearchAllTrains =
    !hideSearchAllTrainsBanner &&
    !altLoading &&
    Boolean(searchAllTrainsHref) &&
    (Boolean(altError) || (Boolean(altResult) && !altResult?.isComplete));

  const renderHeaderActions = (layout: "mobile" | "desktop") => (
    <>
      {onShare && (
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-sm font-semibold text-teal-600 hover:bg-teal-50 disabled:opacity-50"
          aria-label="Share journey as image (opens share sheet — choose WhatsApp)"
          disabled={shareBusy || altLoading || !altResult}
          onClick={() => onShare()}
        >
          {shareBusy ? "Sharing…" : "Share"}
        </button>
      )}
      {isAdminUser && onRefresh && (
        <button
          type="button"
          className="inline-flex touch-manipulation items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-600 active:scale-95 disabled:opacity-50"
          aria-label="Refresh tickets from APIs (bypass cache)"
          title="Admin: Bypass cache & fetch live tickets from APIs"
          disabled={altLoading || isRefreshing}
          onClick={() => void onRefresh()}
        >
          <RefreshCw
            className={cn(
              "h-3.5 w-3.5 text-slate-500",
              (altLoading || isRefreshing) && "animate-spin text-blue-600",
            )}
          />
          <span>{altLoading || isRefreshing ? "Refreshing…" : "Refresh"}</span>
        </button>
      )}
      <button
        type="button"
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700",
          layout === "mobile" && "ml-auto",
        )}
        onClick={onClose}
        aria-label="Close"
      >
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </button>
    </>
  );

  return (
    <div
      ref={captureRef}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="mb-3 sm:mb-4">
          {/* Mobile: Share/Refresh left, close right — title uses full width below */}
          <div
            className="mb-2.5 flex items-center gap-1 sm:hidden"
            data-screenshot-exclude=""
          >
            {renderHeaderActions("mobile")}
          </div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold leading-snug text-slate-900 sm:text-lg">
                {altLoading ? "Finding best seats on" : "Best seats on"}{" "}
                {bestSeatsHeading}
              </h3>
              {journeyDateLabel && (
                <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">
                  Journey date: {journeyDateLabel}
                </p>
              )}
            </div>
            <div
              className="hidden shrink-0 items-center gap-1.5 sm:flex"
              data-screenshot-exclude=""
            >
              {renderHeaderActions("desktop")}
            </div>
          </div>
        </div>
        {showSearchAllTrains && searchAllTrainsHref && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <span className="text-sm font-semibold text-slate-900">
              There are no full seats available in this journey
            </span>
            <a
              href={searchAllTrainsHref}
              rel="nofollow"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-bold text-white transition hover:bg-slate-700"
            >
              Find in other trains
              <span aria-hidden="true">→</span>
            </a>
          </div>
        )}
        {altLoading && (
          <AlternatePathProgressFeed
            events={altProgress}
            from={fromCode ?? ""}
            to={toCode ?? ""}
          />
        )}
        {altError && <p className="text-sm text-red-700">{altError}</p>}
        {altResult && (
          <div className="space-y-3 text-sm">
            {/* Live Train Banner */}
            {(() => {
              const originTime =
                altResult.trainOriginDepartureTime && journeyDate
                  ? moment(
                      `${journeyDate} ${altResult.trainOriginDepartureTime}`,
                      "YYYY-MM-DD HH:mm",
                    )
                  : null;
              if (originTime?.isValid() && moment().isAfter(originTime)) {
                return (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Live Train in running status
                    </span>
                    {altResult.trainOriginCode && (
                      <span className="text-[10px] opacity-75">
                        (Started from {altResult.trainOriginCode} at{" "}
                        {altResult.trainOriginDepartureTime} IST)
                      </span>
                    )}
                  </div>
                );
              }
              return null;
            })()}

            {!altResult.isComplete &&
              !altResult.legs.some(
                (l) => l.segmentKind === "check_realtime",
              ) && (
                <p className="rounded-md bg-gray-100 px-3 py-2 text-gray-800">
                  Could not build a full path to your destination with the
                  current search.
                </p>
              )}

            {/* Admin-only: never render debug traces for customers */}
            {isAdminUser === true &&
              Array.isArray(altResult.debugLog) &&
              altResult.debugLog.length > 0 && (
                <details className="rounded-md border border-gray-200 bg-gray-50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-gray-800">
                    Step-by-step debug trace ({altResult.debugLog.length} lines)
                  </summary>
                  <ol className="mt-2 max-h-64 list-decimal overflow-y-auto pl-5 font-mono text-xs text-gray-700">
                    {altResult.debugLog.map((line, i) => (
                      <li key={i} className="whitespace-pre-wrap py-0.5">
                        {line}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs text-gray-500">
                    Same lines are logged on the API server as{" "}
                    <code className="rounded bg-gray-200 px-1">
                      [alternate-paths …]
                    </code>
                    .
                  </p>
                </details>
              )}

            {/* ── JOURNEY LEGS ── */}
            <ol
              className="relative list-none pl-0"
              role="list"
              aria-label="Journey segments"
            >
              {connectingTrainTickets
                ? connectingTrainTickets.map((group, groupIndex, groups) => {
                    const flatStart = groups
                      .slice(0, groupIndex)
                      .reduce(
                        (count, current) => count + current.segments.length,
                        0,
                      );
                    const lead = group.segments[0];
                    if (!lead) return null;
                    const trainName = segmentTrainName(lead.item);
                    const confirmed = group.segments.some(
                      (segment) =>
                        segment.item.kind === "single" &&
                        segment.item.leg.segmentKind === "confirmed",
                    );
                    const multiTicket = group.segments.length > 1;
                    const legs = group.segments.flatMap((segment) =>
                      segment.item.kind === "single"
                        ? [segment.item.leg]
                        : segment.item.legs,
                    );
                    const timing = collapsedAlternatePathTimingSummary(legs);
                    const nextGroup = groups[groupIndex + 1];
                    const nextLegs = nextGroup?.segments.flatMap((segment) =>
                      segment.item.kind === "single"
                        ? [segment.item.leg]
                        : segment.item.legs,
                    );
                    const arrivingLeg = legs[legs.length - 1];
                    const departingLeg = nextLegs?.[0];
                    const layoverMins =
                      arrivingLeg && departingLeg
                        ? connectionLayoverMinutes(arrivingLeg, departingLeg)
                        : null;
                    const layoverStation = (
                      departingLeg?.from ||
                      arrivingLeg?.to ||
                      group.to
                    ).trim();

                    return (
                      <li
                        key={`${group.trainNumber}-${group.from}-${group.to}`}
                        className="relative list-none"
                      >
                        <div className="relative flex gap-2 sm:gap-3">
                          <JourneyStepMarker
                            index={groupIndex + 1}
                            confirmed={confirmed}
                            isLast={groupIndex === groups.length - 1}
                          />
                          <div className="mb-3 min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div className="space-y-1.5 border-b border-slate-100 px-2.5 py-2.5 sm:px-4 sm:py-3">
                              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
                                <h4 className="min-w-0 text-[13px] font-extrabold leading-snug text-slate-900 sm:text-base">
                                  {trainName || `Train ${group.trainNumber}`}
                                  {trainName ? (
                                    <span className="font-bold text-slate-600">
                                      {" "}
                                      ({group.trainNumber})
                                    </span>
                                  ) : null}
                                </h4>
                                {multiTicket ? (
                                  <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 sm:px-2.5 sm:py-1 sm:text-[11px]">
                                    {group.segments.length} tickets on this
                                    train
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex flex-col gap-0.5">
                                <span className="text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                                  {getStationDisplayName(
                                    group.from,
                                    altResult.stationNameMap,
                                  )}{" "}
                                  →{" "}
                                  {getStationDisplayName(
                                    group.to,
                                    altResult.stationNameMap,
                                  )}
                                </span>
                                <SegmentTiming timing={timing} parenDuration />
                              </div>
                            </div>
                            <ol
                              className={cn(
                                "list-none",
                                multiTicket
                                  ? "space-y-2 px-2.5 py-2 sm:space-y-0 sm:px-4 sm:py-1"
                                  : "px-0",
                              )}
                            >
                              {group.segments.map((segment, segmentIndex) => {
                                const flatIndex = flatStart + segmentIndex;
                                const isLastSegment =
                                  segmentIndex === group.segments.length - 1;
                                return (
                                  <li
                                    key={segment.key}
                                    className={cn(
                                      "relative",
                                      multiTicket && "flex gap-2 sm:gap-2.5",
                                      multiTicket &&
                                        !isLastSegment &&
                                        "sm:border-b sm:border-dashed sm:border-slate-100",
                                    )}
                                  >
                                    {multiTicket ? (
                                      <SubSegmentRail isLast={isLastSegment} />
                                    ) : null}
                                    <div className="min-w-0 flex-1 sm:py-1">
                                      {renderSegment(segment.item, {
                                        label: null,
                                        showTrainBadge: false,
                                        showRouteHeader: multiTicket,
                                        embedded: true,
                                        showEarlierHint: flatIndex === 0,
                                        showFurtherHint:
                                          flatIndex ===
                                          alternatePathDisplayItems.length - 1,
                                      })}
                                    </div>
                                  </li>
                                );
                              })}
                            </ol>
                          </div>
                        </div>
                        {nextGroup && layoverMins != null && layoverStation && (
                          <ConnectionLayoverBanner
                            minutes={layoverMins}
                            stationCode={layoverStation}
                            stationNameMap={altResult.stationNameMap}
                          />
                        )}
                        {nextGroup &&
                          (layoverMins == null || !layoverStation) && (
                            <div className="mb-4 flex justify-center pl-8 pr-1 sm:ml-9 sm:justify-start sm:px-0">
                              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 sm:py-1 sm:text-xs">
                                <Clock
                                  className="h-3.5 w-3.5 shrink-0 text-amber-600"
                                  aria-hidden
                                />
                                <span className="min-w-0 break-words">
                                  Change trains at{" "}
                                  {getStationDisplayName(
                                    layoverStation || nextGroup.from,
                                    altResult.stationNameMap,
                                  )}
                                </span>
                              </span>
                            </div>
                          )}
                      </li>
                    );
                  })
                : alternatePathDisplayItems.map((item, i) => {
                    const confirmed =
                      item.kind === "single" &&
                      item.leg.segmentKind === "confirmed";
                    return (
                      <li
                        key={`${item.kind}-${i}`}
                        className="relative flex gap-2 sm:gap-3"
                      >
                        <JourneyStepMarker
                          index={i + 1}
                          confirmed={confirmed}
                          isLast={i === alternatePathDisplayItems.length - 1}
                        />
                        {renderSegment(item, {
                          label: `Leg ${i + 1} of ${alternatePathDisplayItems.length}`,
                          showTrainBadge: true,
                          embedded: false,
                          showEarlierHint: i === 0,
                          showFurtherHint:
                            i === alternatePathDisplayItems.length - 1,
                        })}
                      </li>
                    );
                  })}
            </ol>
          </div>
        )}
      </div>

      {/* Total fare and booking for journeys with available legs. */}
      {Boolean(altResult) &&
        (canStartBooking || altResult!.totalFare != null) &&
        confirmedLegCount >= 1 && (
          <div className="z-20 shrink-0 border-t border-slate-200 bg-white px-3 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                  Total ticket fare
                </span>
                <span className="mt-0.5 block truncate text-lg font-black tabular-nums text-slate-900 sm:text-2xl">
                  {altResult!.totalFare === null
                    ? "Select classes at booking"
                    : `From ₹${altResult!.totalFare.toLocaleString("en-IN")}`}
                </span>
              </div>

              {canStartBooking && (
                <button
                  type="button"
                  onClick={() => {
                    if (!altResult) return;
                    trackAnalyticsEvent({
                      name: "split_booking_book_now_clicked",
                      properties: {
                        train_number: altResult.trainNumber,
                        train_name: altTrainName || undefined,
                        journey_date: journeyDate || "",
                        total_fare: altResult.totalFare ?? 0,
                        leg_count: confirmedLegCount,
                      },
                    });
                    setBookingRequest({
                      trainNumber: altResult.trainNumber,
                      trainName: altTrainName || undefined,
                      journeyDate: journeyDate || "",
                      legs: altResult.legs,
                      stationNameMap: altResult.stationNameMap,
                    });
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.99] sm:px-6 sm:py-3"
                >
                  <span>
                    {connectingTrainTickets &&
                    connectingTrainTickets.length >= 2
                      ? "Book Both Legs"
                      : "Book Now"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-2 text-center text-[11px] font-medium text-slate-500 sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Live seat availability from IRCTC</span>
            </div>
          </div>
        )}

      {canStartBooking && bookingRequest && (
        <SplitTicketBookingFlow
          {...bookingRequest}
          onClose={() => setBookingRequest(null)}
        />
      )}
    </div>
  );
}
