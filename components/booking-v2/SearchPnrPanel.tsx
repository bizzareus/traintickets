"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { fillTemplate } from "@/lib/home/fill-template";
import type { HomePnrFormCopy } from "@/lib/home/home-landing-types";
import { enLanding } from "@/lib/home/landing/en";
import moment from "moment";
import { apiClient } from "@/lib/api";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { EntireJourneyAlertCTA } from "@/components/booking-v2/EntireJourneyAlertCTA";
import { StationChartingStatus } from "@/components/booking-v2/StationChartingStatus";
import { AlternatePathContent } from "@/components/booking-v2/AlternatePathContent";
import { formatPassengerStatusDisplay } from "@/components/booking-v2/alternatePathHelpers";
import { PartyPopperConfetti } from "@/components/booking-v2/PartyPopperConfetti";
import { TrainScheduleBottomSheet } from "@/components/booking-v2/TrainScheduleBottomSheet";
import { useAlternatePaths } from "@/components/booking-v2/useAlternatePaths";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";
import { SearchCreditsPaywall } from "@/components/search-credits/SearchCreditsPaywall";
import { useSearchCredits } from "@/components/search-credits/useSearchCredits";
import { isAdminUser as checkIsAdminUser } from "@/lib/admin";
import {
  consumePendingCreditResume,
  peekPendingCreditResume,
} from "@/lib/search-credits";
import {
  ChartAlertPaymentModal,
  type ChartAlertPaymentModalJourney,
} from "@/components/payments/ChartAlertPaymentModal";
import { ChartAlertSuccessBox } from "@/components/payments/ChartAlertSuccessBox";
import type { ChartAlertPaymentLink } from "@/lib/chart-alert-payments";
import type {
  PnrPassengerStatus,
  PnrStatusResponse,
  TrainListItem,
} from "@/components/booking-v2/alternatePathsTypes";

interface SearchPnrPanelProps {
  className?: string;
  initialPnr?: string;
  copy?: HomePnrFormCopy;
}

/**
 * Self-contained "Search PNR" experience: PNR input + lookup, the live PNR
 * status card, confirmation prediction, and the shared alternate-paths engine
 * rendered inline below the result. Used by both the homepage PNR tab and the
 * standalone `/pnr-status` page.
 */
export function SearchPnrPanel({
  className,
  initialPnr,
  copy = enLanding.pnrForm,
}: SearchPnrPanelProps) {
  const pathname = usePathname();
  const [pnr, setPnr] = useState(initialPnr ?? "");
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrError, setPnrError] = useState<string | null>(null);
  const [pnrData, setPnrData] = useState<PnrStatusResponse["data"] | null>(
    null,
  );
  const [journeyDate, setJourneyDate] = useState<string | null>(null);
  const [pnrForCta, setPnrForCta] = useState<string>("");
  const [isLiveChartPrepared, setIsLiveChartPrepared] = useState(false);
  const isAdminUser = useSyncExternalStore(
    () => () => {},
    checkIsAdminUser,
    () => false,
  );
  const [chartAlertOpen, setChartAlertOpen] = useState(false);
  useLockBodyScroll(chartAlertOpen);
  const [showCelebration, setShowCelebration] = useState(false);
  const [payment, setPayment] = useState<{
    link: ChartAlertPaymentLink;
    ref: string;
    journey: ChartAlertPaymentModalJourney;
  } | null>(null);
  const [subscribedAlertJourney, setSubscribedAlertJourney] =
    useState<ChartAlertPaymentModalJourney | null>(null);
  const chartAlertShownForPnr = useRef<string | null>(null);

  // Schedule modal (opened from within AlternatePathContent leg cards)
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTrainNumber, setScheduleTrainNumber] = useState("");
  const [scheduleHighlightFrom, setScheduleHighlightFrom] = useState("");
  const [scheduleHighlightTo, setScheduleHighlightTo] = useState("");

  const alt = useAlternatePaths();
  const creditsPaywall = useSearchCredits();
  const { openPaywall: openCreditsPaywall } = creditsPaywall;
  const autoPnrStartedRef = useRef(false);

  const originChartTime = useMemo(() => {
    if (!pnrData?.DepartureTime || !pnrData?.Doj)
      return "4 hours before departure";
    try {
      const parsed = moment(
        `${pnrData.Doj} ${pnrData.DepartureTime}`,
        "DD-MM-YYYY HH:mm",
      );
      if (!parsed.isValid()) return "4 hours before departure";

      parsed.subtract(4, "hours");
      return parsed.format("ddd, MMM D [at] h:mm A");
    } catch {
      return "4 hours before departure";
    }
  }, [pnrData]);

  const isChartLikelyPrepared = useMemo(() => {
    if (!pnrData?.DepartureTime || !pnrData?.Doj) return false;
    try {
      const parsed = moment(
        `${pnrData.Doj} ${pnrData.DepartureTime}`,
        "DD-MM-YYYY HH:mm",
      );
      if (!parsed.isValid()) return false;

      parsed.subtract(4, "hours");
      return moment().isAfter(parsed);
    } catch {
      return false;
    }
  }, [pnrData]);

  const effectiveChartPrepared = isLiveChartPrepared || isChartLikelyPrepared;

  /** PNR Doj is DD-MM-YYYY; the journey/alert APIs expect YYYY-MM-DD. */
  const journeyDateYmd = useMemo(() => {
    const parts = (pnrData?.Doj ?? "").split("-");
    if (parts.length !== 3) return "";
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }, [pnrData]);

  /** True when any passenger is still waitlisted/RAC (not confirmed). */
  const hasWaitlisted = useMemo(() => {
    const passengers = pnrData?.PassengerStatus;
    if (!passengers?.length) return false;
    return passengers.some((p) => !formatPassengerStatusDisplay(p).isConfirmed);
  }, [pnrData]);

  // Proactively prompt waitlisted users (once per PNR) to subscribe to chart
  // alerts — the chart isn't prepared yet, so quota seats are still to be
  // released and we can notify them when new seats open up for booking.
  useEffect(() => {
    if (
      pnrData &&
      hasWaitlisted &&
      !effectiveChartPrepared &&
      chartAlertShownForPnr.current !== pnrData.Pnr
    ) {
      chartAlertShownForPnr.current = pnrData.Pnr;
      setChartAlertOpen(true);
    }
  }, [pnrData, hasWaitlisted, effectiveChartPrepared]);

  const handlePnrSearch = useCallback(
    async (overridePnr?: string) => {
      const trimmed = (overridePnr ?? pnr).trim();
      if (!trimmed || trimmed.length !== 10 || !/^\d+$/.test(trimmed)) {
        setPnrError(copy.invalid);
        setPnrForCta("");
        return;
      }
      setPnrLoading(true);
      setPnrError(null);
      setPnrData(null);
      setPnrForCta("");
      setChartAlertOpen(false);
      setShowCelebration(false);
      setPayment(null);
      setSubscribedAlertJourney(null);
      alt.reset();

      try {
        const response = await apiClient.get<PnrStatusResponse>(
          `/api/booking-v2/pnr/${trimmed}`,
        );
        const res = response.data;
        if (!res.status || !res.data) {
          const customMsg = copy.serverIssue;
          setPnrError(customMsg);
          setPnrForCta(trimmed);
          trackAnalyticsEvent({
            name: "search_pnr_status_checked",
            properties: {
              success: false,
              error: res.message || "No data",
              pnr_number: trimmed,
            },
          });
          return;
        }

        const data = res.data;
        setPnrData(data);
        trackAnalyticsEvent({
          name: "search_pnr_status_checked",
          properties: { success: true, pnr_number: trimmed },
        });

        // Check if all passengers in PassengerStatus array have confirmed status ("CNF")
        const isAllConfirmed =
          Array.isArray(data.PassengerStatus) &&
          data.PassengerStatus.length > 0 &&
          data.PassengerStatus.every(
            (p) => formatPassengerStatusDisplay(p).isConfirmed,
          );

        if (isAllConfirmed) {
          setShowCelebration(true);
        }

        // Parse and sync journey date
        let parsedDate = journeyDate;
        if (data.Doj) {
          const parts = data.Doj.split("-");
          if (parts.length === 3) {
            const ymd = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
            setJourneyDate(ymd);
            parsedDate = ymd;
          }
        }

        // Construct Mock TrainListItem
        const mockTrain: TrainListItem = {
          trainNumber: data.TrainNo,
          trainName: data.TrainName || "Train",
          departureTime: data.DepartureTime || "",
          arrivalTime: data.ArrivalTime || "",
          fromStnCode: data.From,
          toStnCode: data.To,
          avlClasses: undefined,
          trainStartDate: data.Doj
            ? (() => {
                const parts = data.Doj.split("-");
                return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
              })()
            : undefined,
        };

        // Check if the PNR already has a confirmed ticket
        const hasConfirmedTicket =
          Array.isArray(data.PassengerStatus) &&
          data.PassengerStatus.some(
            (p) => formatPassengerStatusDisplay(p).isConfirmed,
          );

        // Call Alternate Seats finder only if there is no confirmed ticket
        if (parsedDate && !hasConfirmedTicket) {
          void alt.findAlternates(mockTrain, undefined, parsedDate);
        }
      } catch (err: unknown) {
        const customMsg = copy.serverIssue;
        let origMsg = copy.fetchFailed;
        if (err && typeof err === "object" && "response" in err) {
          const ax = err as { response?: { data?: { message?: string } } };
          if (ax.response?.data?.message) {
            origMsg = ax.response.data.message;
          }
        } else if (err instanceof Error) {
          origMsg = err.message;
        }
        setPnrError(customMsg);
        setPnrForCta(trimmed);
        trackAnalyticsEvent({
          name: "search_pnr_status_checked",
          properties: { success: false, error: origMsg, pnr_number: trimmed },
        });
      } finally {
        setPnrLoading(false);
      }
    },
    [pnr, alt, journeyDate, copy],
  );

  useEffect(() => {
    if (!alt.needsPayment) return;
    openCreditsPaywall(alt.needsPayment, {
      source: "pnr_alt",
      resume: pnrData
        ? {
            kind: "pnr_alt",
            pnr: pnrData.Pnr,
            trainNumber: pnrData.TrainNo,
            from: pnrData.From,
            to: pnrData.To,
            date: journeyDateYmd,
          }
        : undefined,
    });
  }, [alt.needsPayment, openCreditsPaywall, pnrData, journeyDateYmd]);

  useEffect(() => {
    if (autoPnrStartedRef.current) return;
    const pending = peekPendingCreditResume();
    const urlPnr =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("pnr")
        : null;
    const targetPnr =
      (pending?.kind === "pnr_alt" ? pending.pnr : null) ??
      initialPnr ??
      urlPnr ??
      "";
    if (!/^\d{10}$/.test(targetPnr)) return;
    autoPnrStartedRef.current = true;
    if (pending?.kind === "pnr_alt") consumePendingCreditResume();
    const timer = setTimeout(() => {
      setPnr(targetPnr);
      void handlePnrSearch(targetPnr);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialPnr, handlePnrSearch]);

  const pnrReturnTo =
    pnr.trim().length === 10
      ? pathname === "/"
        ? `/?tab=pnr&pnr=${encodeURIComponent(pnr.trim())}`
        : `${pathname || "/pnr-status"}?pnr=${encodeURIComponent(pnr.trim())}`
      : pathname || "/pnr-status";

  return (
    <form
      {...({
        toolname: "check_pnr_status",
        tooldescription:
          "Check live 10-digit Indian Railways PNR status, seat allotment, and waiting list confirmation probability.",
      } as Record<string, unknown>)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pnrLoading && pnr.length === 10) void handlePnrSearch();
      }}
      className={className}
    >
      <div className="flex flex-col overflow-visible rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:gap-4 sm:p-3">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="pnrInput"
            className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0 text-blue-600 sm:h-4 sm:w-4"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z"
              />
            </svg>
            {copy.label}
          </label>
          <input
            type="text"
            id="pnrInput"
            name="pnr"
            {...({
              toolparamdescription:
                "10-digit PNR number printed on Indian Railways ticket",
            } as Record<string, unknown>)}
            inputMode="numeric"
            autoComplete="off"
            aria-label={copy.label}
            value={pnr}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              if (val.length <= 10) setPnr(val);
            }}
            placeholder={copy.placeholder}
            className="w-full border-0 p-0 text-base font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-0 sm:text-lg"
          />
        </div>
        <div className="mt-3 flex items-stretch sm:mt-0">
          <button
            type="submit"
            disabled={pnrLoading || pnr.length !== 10}
            className="inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-6 py-3.5 text-center text-sm font-bold uppercase tracking-wide text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/35 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:text-base"
          >
            {pnrLoading ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                {copy.checking}
              </span>
            ) : (
              copy.submit
            )}
          </button>
        </div>
      </div>

      {pnrError && (
        <div
          className="animate-fade-in mt-6 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-sm"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <svg
              className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path d="M10 .5a9.5 9.5 0 1 0 9.5 9.5A9.51 9.51 0 0 0 10 .5ZM10 15a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-4a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v5Z" />
            </svg>
            <span>{pnrError}</span>
          </div>
          {pnrForCta && (
            <div className="pl-8">
              <a
                href={`https://www.confirmtkt.com/pnr-status/${pnrForCta}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-all duration-200 hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/25"
              >
                {copy.confirmTkt}
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </a>
            </div>
          )}
        </div>
      )}

      {/* PNR Details Card */}
      {pnrData && (
        <div className="animate-fade-in mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="rounded bg-blue-600 px-2 py-0.5 text-xs font-black uppercase tracking-wider">
                PNR
              </span>
              <span className="font-mono text-sm font-bold tracking-wider">
                {pnrData.Pnr}
              </span>
            </div>
            <div className="text-xs font-semibold text-slate-300">
              {copy.quota}:{" "}
              <span className="font-bold text-white">{pnrData.Quota}</span> |
              {copy.classLabel}:{" "}
              <span className="font-bold text-white">{pnrData.Class}</span>
            </div>
          </div>
          {subscribedAlertJourney ? (
            <div className="border-b border-emerald-100 bg-emerald-50 p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 sm:text-sm">
                <svg
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span>
                  {fillTemplate(copy.chartAlertActive, {
                    train: subscribedAlertJourney.trainNumber,
                    time: originChartTime,
                  })}
                </span>
              </div>
            </div>
          ) : (
            !effectiveChartPrepared &&
            hasWaitlisted && (
              <div className="border-b border-blue-100 bg-blue-50 p-3">
                <button
                  type="button"
                  onClick={() => setChartAlertOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-bold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                  {fillTemplate(copy.chartAlert, { time: originChartTime })}
                </button>
              </div>
            )
          )}
          <div className="p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-4 border-b border-slate-100 pb-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                  <span className="font-extrabold text-blue-600">
                    {pnrData.TrainNo}
                  </span>
                  <span>{pnrData.TrainName}</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {copy.departingOn}{" "}
                  <span className="font-semibold text-slate-700">
                    {pnrData.Doj}
                  </span>
                  {hasWaitlisted && (
                    <StationChartingStatus
                      trainNumber={pnrData.TrainNo}
                      journeyDate={pnrData.Doj}
                      stationCode={pnrData.From}
                      enabled={hasWaitlisted}
                      onStatusFetched={setIsLiveChartPrepared}
                    />
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm font-medium">
                <div className="text-right">
                  <span className="block font-black tracking-wide text-slate-900">
                    {pnrData.From}
                  </span>
                  <span className="text-xs text-slate-500">
                    {pnrData.BoardingStationName ||
                      pnrData.SourceName ||
                      copy.origin}
                  </span>
                </div>
                <div className="flex min-w-[64px] flex-col items-center justify-center">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                    {copy.direct}
                  </span>
                  <div className="relative my-1 h-0.5 w-full bg-slate-200">
                    <div className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-blue-600"></div>
                  </div>
                  {pnrData.Duration && (
                    <span className="text-[10px] text-slate-500">
                      {pnrData.Duration}
                    </span>
                  )}
                </div>
                <div>
                  <span className="block font-black tracking-wide text-slate-900">
                    {pnrData.To}
                  </span>
                  <span className="text-xs text-slate-500">
                    {pnrData.ReservationUptoName ||
                      pnrData.DestinationName ||
                      copy.destination}
                  </span>
                </div>
              </div>
            </div>

            {pnrData.PassengerStatus && pnrData.PassengerStatus.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  {copy.passengers}
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {pnrData.PassengerStatus.map(
                    (passenger: PnrPassengerStatus) => {
                      const { bookingDisplay, currentDisplay, isConfirmed } =
                        formatPassengerStatusDisplay(passenger);
                      return (
                        <div
                          key={passenger.Number}
                          className={`shadow-2xs flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs transition-colors sm:flex-row sm:items-center ${
                            isConfirmed
                              ? "border-emerald-200 bg-emerald-50/50"
                              : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <span className="shrink-0 font-bold text-slate-700">
                            {fillTemplate(copy.passenger, {
                              n: passenger.Number,
                            })}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {bookingDisplay && (
                              <span className="shadow-2xs rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700">
                                {bookingDisplay}
                              </span>
                            )}
                            <span
                              className={`shadow-2xs rounded-md px-2.5 py-1 font-bold ${
                                isConfirmed
                                  ? "border border-emerald-300 bg-emerald-100 text-emerald-800"
                                  : "border border-amber-300 bg-amber-100 text-amber-900"
                              }`}
                            >
                              {currentDisplay}
                            </span>
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            )}

            {/* Alternate tickets (full width) */}
            {(alt.altResult ||
              alt.altError ||
              (alt.altLoading && alt.altForTrain)) && (
              <div className="mt-6 border-t border-slate-100 pt-6">
                <div className="relative flex max-h-[80dvh] min-h-0 flex-col overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm sm:max-h-[600px]">
                  <AlternatePathContent
                    altForTrain={alt.altForTrain}
                    altTrainName={alt.altTrainName}
                    altAvlClasses={alt.altAvlClasses}
                    altLoading={alt.altLoading}
                    altResult={alt.altResult}
                    altError={alt.altError}
                    altProgress={alt.altProgress}
                    journeyDate={journeyDate}
                    fromCode={pnrData?.From}
                    toCode={pnrData?.To}
                    isAdminUser={isAdminUser}
                    onRefresh={alt.refresh}
                    isRefreshing={alt.altLoading}
                    onClose={alt.reset}
                    onOpenSchedule={(trainNumber, from, to) => {
                      setScheduleTrainNumber(trainNumber);
                      setScheduleHighlightFrom(from);
                      setScheduleHighlightTo(to);
                      setScheduleModalOpen(true);
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Chart-alert subscribe popup for waitlisted PNRs */}
      {chartAlertOpen && pnrData && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6"
          role="presentation"
          onClick={() => setChartAlertOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full touch-pan-y overflow-y-auto overscroll-contain bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chartAlertTitle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                </span>
                <h3
                  id="chartAlertTitle"
                  className="text-base font-bold text-slate-900"
                >
                  Get notified when seats open up
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChartAlertOpen(false)}
                aria-label="Close"
                className="-mr-1 -mt-1 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {subscribedAlertJourney ? (
              <div className="mt-4">
                <ChartAlertSuccessBox
                  journey={subscribedAlertJourney}
                  compact
                />
              </div>
            ) : (
              <>
                <p className="mb-4 text-sm leading-relaxed text-slate-600">
                  Your ticket is still on the waiting list. When the reservation
                  chart is prepared (around{" "}
                  <span className="font-semibold text-slate-800">
                    {originChartTime}
                  </span>
                  ), Indian Railways releases unused quota seats for booking.
                  Subscribe to chart alerts and we&apos;ll notify you the moment
                  new seats become available, so you can book a confirmed
                  ticket.
                </p>

                <EntireJourneyAlertCTA
                  trainNumber={pnrData.TrainNo}
                  trainName={pnrData.TrainName}
                  trainStartDate={journeyDateYmd}
                  journeyDate={journeyDateYmd}
                  classCode={pnrData.Class || "SL"}
                  defaultOrigin={pnrData.From}
                  defaultDestination={pnrData.To}
                  originChartTime={originChartTime}
                  initialExpanded={true}
                  onPaymentCreated={(p) => {
                    setChartAlertOpen(false);
                    setPayment(p);
                  }}
                  onSuccess={(journey) => {
                    setSubscribedAlertJourney(journey);
                    setChartAlertOpen(false);
                  }}
                />
              </>
            )}
          </div>
        </div>
      )}

      {payment && (
        <ChartAlertPaymentModal
          open={Boolean(payment)}
          onClose={() => setPayment(null)}
          payment={payment.link}
          paymentRef={payment.ref}
          journey={payment.journey}
          source="search_panel"
          onPaid={(paidJourney) => {
            setSubscribedAlertJourney(paidJourney);
            setPayment(null);
          }}
        />
      )}

      <TrainScheduleBottomSheet
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        trainNumber={scheduleTrainNumber}
        highlightFrom={scheduleHighlightFrom}
        highlightTo={scheduleHighlightTo}
      />

      {showCelebration && (
        <PartyPopperConfetti
          durationMs={2000}
          onComplete={() => setShowCelebration(false)}
        />
      )}

      <SearchCreditsPaywall
        open={creditsPaywall.paywallOpen}
        balance={creditsPaywall.balance}
        exhaustion={creditsPaywall.exhaustion}
        pendingResume={creditsPaywall.pendingResume}
        source="pnr_alt"
        returnToOverride={pnrReturnTo}
        onClose={() => {
          creditsPaywall.closePaywall();
          alt.clearPayment();
        }}
        onUnlocked={() => {
          creditsPaywall.handleUnlocked();
          alt.clearPayment();
          void alt.retryLast();
        }}
      />
    </form>
  );
}
