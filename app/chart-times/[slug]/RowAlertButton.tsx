"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, CheckCircle2, X } from "lucide-react";
import { apiClient } from "@/lib/api";
import {
  trackAnalyticsEvent,
  trackAlertRequested,
} from "@/lib/analytics/track";
import { isValidEmail } from "@/lib/validation";
import { useContactFields } from "@/lib/contact";
import { useChartAlertPayments } from "@/lib/hooks/useChartAlertPayments";
import {
  boardingYmdForStation,
  trainStartYmdForBoarding,
} from "@/lib/chartTimeDisplay";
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
import { ChartAlertSuccessBox } from "@/components/payments/ChartAlertSuccessBox";
import { ChartAlertSaleStrip } from "@/components/payments/ChartAlertDiscountPrice";
import { ChartAlertTrustFooter } from "@/components/payments/ChartAlertTrustFooter";
import { ChartAlertCallConsentFields } from "@/components/payments/ChartAlertCallConsentFields";
import { ChartAlertSampleEmail } from "@/components/payments/ChartAlertSampleEmail";
import {
  chartAlertCallSignupFields,
  chartAlertMobileConsentError,
} from "@/lib/chart-alert-call-consent";
import { useChartAlertSeatsFoundCallsEnabled } from "@/lib/hooks/useChartAlertSeatsFoundCallsEnabled";

const FALLBACK_CLASSES = ["SL", "3E", "3A", "2A", "1A", "CC", "2S"] as const;

const CLASS_LABELS: Record<string, string> = {
  ANY: "ANY (Any Available Class)",
  "1A": "1A (AC First Class)",
  "2A": "2A (AC 2 Tier)",
  "3A": "3A (AC 3 Tier)",
  "3E": "3E (AC 3 Economy)",
  SL: "SL (Sleeper)",
  CC: "CC (AC Chair Car)",
  EC: "EC (Exec Chair Car)",
  EA: "EA (Exec Anubhuti)",
  "2S": "2S (Second Sitting)",
  FC: "FC (First Class)",
};

type StationOption = { stationCode: string; stationName: string };

function ymdPlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Per-station "Seat Alert" button. Opens a dialog that asks for the destination
 * station, travel class, journey date, and contact details — with the boarding
 * station pre-selected from the table row. Subscribes via the journey
 * monitoring engine so the user is notified at this station's chart-preparation time.
 */
export default function RowAlertButton({
  trainNumber,
  trainName,
  stationCode,
  stationName,
  destinationStations,
  availableClasses: initialAvailableClasses,
  initialJourneyDate,
  stationDay,
  trainStartDate,
  chartTimeLocal,
  chartOneDayOffset,
  chartTwoTimeLocal,
  chartTwoDayOffset,
  trigger = "row",
  source = "chart_times_row",
  paymentSource = "row",
}: {
  trainNumber: string;
  trainName: string;
  stationCode: string;
  stationName: string;
  destinationStations?: StationOption[];
  availableClasses?: string[];
  /** Train-start date (`?date=`, Day-1 origin departure) for this table run. */
  initialJourneyDate?: string | null;
  /** Day count of this boarding station (1 = origin) — boarding = start + day - 1. */
  stationDay?: number | null;
  /** Explicit train-start date; defaults to `initialJourneyDate`. */
  trainStartDate?: string | null;
  /** Pinned chart times from the table row — scheduled + written to DB. */
  chartTimeLocal?: string | null;
  chartOneDayOffset?: number | null;
  chartTwoTimeLocal?: string | null;
  chartTwoDayOffset?: number | null;
  trigger?: "row" | "cta";
  source?: "chart_times_cta" | "chart_times_row";
  paymentSource?: "page" | "row";
}) {
  const [open, setOpen] = useState(false);
  const [showSampleEmail, setShowSampleEmail] = useState(false);
  const destinationOptions = useMemo(
    () => destinationStations || [],
    [destinationStations],
  );
  // Destination is mandatory — default to the last station on the route
  // (the full end-to-end journey) until the user picks one.
  const [toStationCode, setToStationCode] = useState("");

  // Default empty to the last downstream station; correct stale values.
  useEffect(() => {
    if (destinationOptions.length === 0) return;
    const isValid =
      toStationCode &&
      destinationOptions.some((s) => s.stationCode === toStationCode);
    if (!isValid) {
      setToStationCode(
        destinationOptions[destinationOptions.length - 1]?.stationCode ||
          destinationOptions[0]?.stationCode ||
          "",
      );
    }
  }, [destinationOptions, toStationCode]);

  const [classesList, setClassesList] = useState<string[]>(
    initialAvailableClasses && initialAvailableClasses.length > 0
      ? initialAvailableClasses
      : [],
  );

  // Fetch train-specific classes if opened and not provided at build time
  useEffect(() => {
    if (!open || classesList.length > 0) return;
    let active = true;
    apiClient
      .get<{ availableClasses?: string[] } | string[]>(
        `/api/trains/${encodeURIComponent(trainNumber)}/classes`,
      )
      .then((res) => {
        if (!active) return;
        const raw = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.availableClasses)
            ? res.data.availableClasses
            : [];
        const normalized = [
          ...new Set(
            raw.map((c) => String(c).trim().toUpperCase()).filter(Boolean),
          ),
        ];
        if (normalized.length > 0) {
          setClassesList(normalized);
        }
      })
      .catch(() => {
        // Degrades gracefully to fallback classes
      });
    return () => {
      active = false;
    };
  }, [open, trainNumber, classesList.length]);

  const activeClasses = useMemo(() => {
    const list = classesList.length > 0 ? classesList : FALLBACK_CLASSES;
    const withoutAny = list.filter((c) => c !== "ANY");
    return ["ANY", ...withoutAny];
  }, [classesList]);

  const [classCode, setClassCode] = useState<string>("ANY");
  const alertPrice = useChartAlertPrice(classCode);

  useEffect(() => {
    if (activeClasses.length > 0 && !activeClasses.includes(classCode)) {
      setClassCode("ANY");
    }
  }, [activeClasses, classCode]);

  const trainStartYmd = useMemo(() => {
    const v = (trainStartDate ?? initialJourneyDate ?? "").trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  }, [trainStartDate, initialJourneyDate]);

  const initialBoardingYmd = useMemo(() => {
    if (!trainStartYmd) return "";
    return boardingYmdForStation(trainStartYmd, stationDay) ?? trainStartYmd;
  }, [trainStartYmd, stationDay]);

  const [journeyDate, setJourneyDate] = useState(initialBoardingYmd || "");
  const { email, setEmail, mobile, setMobile, persistContact } =
    useContactFields();
  const [phoneCallConsent, setPhoneCallConsent] = useState(false);
  const callsEnabled = useChartAlertSeatsFoundCallsEnabled(email);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribedJourney, setSubscribedJourney] =
    useState<ChartAlertPaymentModalJourney | null>(null);
  const { isFreeAlerts, isAdmin, getButtonLabel } = useChartAlertPayments();
  const [payment, setPayment] = useState<{
    link: ChartAlertPaymentLink;
    ref: string;
    journey: ChartAlertPaymentModalJourney;
  } | null>(null);

  // Default the boarding date: same run's boarding day when the page supplied
  // a train-start date, else tomorrow. `journeyDate` is the boarding date.
  useEffect(() => {
    if (initialBoardingYmd) setJourneyDate(initialBoardingYmd);
    else if (!trainStartYmd) setJourneyDate(ymdPlusDays(1));
  }, [initialBoardingYmd, trainStartYmd]);

  // Close on Escape while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSampleEmail(false);
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const submit = async () => {
    const em = email.trim();
    const mob = mobile.trim();
    if (!em) {
      setError("Please enter your email address so we can reach you.");
      return;
    }
    if (!isValidEmail(em)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (callsEnabled) {
      const mobileError = chartAlertMobileConsentError({
        mobile: mob,
        phoneCallConsent,
      });
      if (mobileError) {
        setError(mobileError);
        return;
      }
    }
    if (!journeyDate.trim()) {
      setError("Please pick a journey date.");
      return;
    }
    if (!toStationCode) {
      setError("Please select a destination station.");
      return;
    }

    // Admins (localStorage admin flag) skip the payment popup and create
    // the alert directly; everyone else pays via the in-page iframe modal.
    // `journeyDate` state is the boarding date; `trainStartDate` pins the run.
    setLoading(true);
    setError(null);
    try {
      persistContact();
      const boardingYmd = journeyDate.trim().slice(0, 10);
      const resolvedTrainStart =
        trainStartYmdForBoarding(boardingYmd, stationDay) || undefined;
      const journey: ChartAlertPaymentModalJourney = {
        trainNumber: trainNumber.trim(),
        trainName: trainName?.trim() || undefined,
        fromStationCode: stationCode.trim().toUpperCase(),
        toStationCode: toStationCode.trim().toUpperCase(),
        journeyDate: boardingYmd,
        classCode: classCode.trim().toUpperCase(),
      };
      if (isFreeAlerts) {
        await createFreeChartAlert({
          ...journey,
          trainStartDate: resolvedTrainStart,
          stationCodesToMonitor: [stationCode.trim().toUpperCase()],
          email: em || undefined,
          ...chartAlertCallSignupFields(callsEnabled, mob, phoneCallConsent),
          chartTimeLocal: chartTimeLocal?.trim() || undefined,
          chartOneDayOffset:
            chartOneDayOffset === null || chartOneDayOffset === undefined
              ? undefined
              : chartOneDayOffset,
          chartTwoTimeLocal: chartTwoTimeLocal?.trim() || undefined,
          chartTwoDayOffset:
            chartTwoDayOffset === null || chartTwoDayOffset === undefined
              ? undefined
              : chartTwoDayOffset,
        });
        setOpen(false);
        setSubscribedJourney(journey);
        trackAlertRequested({
          success: true,
          source,
          trainNumber: journey.trainNumber,
          trainName: journey.trainName,
          fromCode: journey.fromStationCode,
          toCode: journey.toStationCode,
          journeyDate: journey.journeyDate,
          classCode: journey.classCode,
          email: em || undefined,
          mobile: mob || undefined,
        });
        return;
      }
      const link = await startChartAlertPayment(
        {
          ...journey,
          trainStartDate: resolvedTrainStart,
          stationCodesToMonitor: [stationCode.trim().toUpperCase()],
          email: em || undefined,
          ...chartAlertCallSignupFields(callsEnabled, mob, phoneCallConsent),
          chartTimeLocal: chartTimeLocal?.trim() || undefined,
          chartOneDayOffset:
            chartOneDayOffset === null || chartOneDayOffset === undefined
              ? undefined
              : chartOneDayOffset,
          chartTwoTimeLocal: chartTwoTimeLocal?.trim() || undefined,
          chartTwoDayOffset:
            chartTwoDayOffset === null || chartTwoDayOffset === undefined
              ? undefined
              : chartTwoDayOffset,
        },
        paymentSource,
        alertPrice,
      );
      setOpen(false);
      setPayment({ link, ref: link.ref, journey });
    } catch (err: unknown) {
      const errMsg = getChartAlertErrorMessage(
        err,
        "Couldn't set up the alert. Please try again.",
      );
      setError(errMsg);
      trackAnalyticsEvent({
        name: "chart_alert_payment_link_failed",
        properties: {
          source: paymentSource,
          train_number: trainNumber.trim(),
          error: errMsg.slice(0, 200),
        },
      });
      trackAlertRequested({
        success: false,
        source,
        trainNumber: trainNumber.trim(),
        trainName: trainName?.trim() || undefined,
        fromCode: stationCode.trim().toUpperCase(),
        toCode: toStationCode.trim().toUpperCase(),
        journeyDate: journeyDate.trim().slice(0, 10),
        classCode: classCode.trim().toUpperCase(),
        email: em || undefined,
        mobile: mob || undefined,
        error: errMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {subscribedJourney ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Alert set
        </span>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setShowSampleEmail(false);
            setError(null);
            trackAnalyticsEvent({
              name: "chart_alert_opened",
              properties: {
                source: paymentSource,
                train_number: trainNumber,
                station_code: stationCode,
                to_code: toStationCode,
              },
            });
          }}
          className={
            trigger === "cta"
              ? "shrink-0 rounded-md bg-blue-600 px-4 py-2.5 font-medium text-white transition hover:bg-blue-700"
              : "inline-flex touch-manipulation items-center gap-1 whitespace-nowrap rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
          }
        >
          {trigger === "row" && <BellRing className="h-3.5 w-3.5" />}
          Seat Alert
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => {
            setShowSampleEmail(false);
            setOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`h-dvh w-full overflow-y-auto bg-white p-5 shadow-xl sm:h-auto sm:max-h-[90vh] sm:rounded-xl ${showSampleEmail ? "sm:max-w-lg" : "sm:max-w-md"}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <BellRing className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold leading-tight text-slate-900">
                    Confirmed Seats from {stationName} ({stationCode})
                  </h3>
                  <p className="text-xs font-medium text-slate-500">
                    {trainNumber} · {trainName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSampleEmail(false);
                  setOpen(false);
                }}
                aria-label="Close"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-xs text-slate-600">
              When the chart is prepared at{" "}
              <span className="font-semibold text-slate-800">
                {stationName}
              </span>
              , we find vacant seats from {stationCode} &lt;&gt;{" "}
              {toStationCode || "…"} and notify you instantly.
            </p>
            {subscribedJourney ? (
              <ChartAlertSuccessBox journey={subscribedJourney} compact />
            ) : showSampleEmail ? (
              <div className="flex flex-col gap-3">
                <ChartAlertSampleEmail
                  trainNumber={trainNumber}
                  trainName={trainName}
                  fromStationCode={stationCode}
                  fromStationName={stationName}
                  toStationCode={toStationCode}
                  toStationName={
                    destinationOptions.find(
                      (s) => s.stationCode === toStationCode,
                    )?.stationName || toStationCode
                  }
                  destinationStations={destinationOptions}
                  journeyDate={journeyDate}
                  classCode={classCode}
                />
                <button
                  type="button"
                  onClick={() => setShowSampleEmail(false)}
                  className="text-sm font-medium text-slate-500 hover:text-slate-700"
                >
                  Back to alert
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
                className="flex flex-col gap-3"
              >
                {destinationOptions.length > 0 && (
                  <label className="text-xs font-semibold text-slate-700">
                    <span className="mb-1 block">Destination station *</span>
                    <select
                      value={toStationCode}
                      onChange={(e) => setToStationCode(e.target.value)}
                      required
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    >
                      <option value="" disabled>
                        Select destination
                      </option>
                      {destinationOptions.map((s) => (
                        <option key={s.stationCode} value={s.stationCode}>
                          {s.stationName} ({s.stationCode})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-slate-700">
                    <span className="mb-1 flex items-center justify-between gap-2">
                      Class
                    </span>
                    <select
                      value={classCode}
                      onChange={(e) => setClassCode(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    >
                      {activeClasses.map((c) => (
                        <option key={c} value={c}>
                          {CLASS_LABELS[c] || `${c} Class`}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    <span className="mb-1 block">Journey date</span>
                    <input
                      type="date"
                      value={journeyDate.slice(0, 10)}
                      min={ymdPlusDays(0)}
                      onChange={(e) => setJourneyDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                  </label>
                </div>

                <label className="text-xs font-semibold text-slate-700">
                  <span className="mb-1 block">Email address *</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                </label>

                <ChartAlertCallConsentFields
                  idPrefix={`chart-times-${trigger}-${stationCode}`}
                  enabled={callsEnabled}
                  mobile={mobile}
                  onMobileChange={setMobile}
                  phoneCallConsent={phoneCallConsent}
                  onPhoneCallConsentChange={setPhoneCallConsent}
                />

                {error && (
                  <p className="rounded-md bg-red-50 p-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading
                      ? getButtonLabel({
                          loading,
                          price: alertPrice,
                          verb: "set",
                          showPrice: false,
                        })
                      : "Seat Alert"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSampleEmail(true)}
                    className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-medium text-blue-700 transition hover:bg-blue-100"
                  >
                    Sample Email
                  </button>
                </div>
                {!isFreeAlerts && <ChartAlertSaleStrip price={alertPrice} />}
                {isAdmin && (
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Admin mode — no charge, the alert is created directly.
                  </p>
                )}
                <ChartAlertTrustFooter />
              </form>
            )}
          </div>
        </div>
      )}
      {payment && (
        <ChartAlertPaymentModal
          open
          onClose={() => setPayment(null)}
          payment={payment.link}
          paymentRef={payment.ref}
          journey={payment.journey}
          source={paymentSource}
          onPaid={(j) => {
            setSubscribedJourney(j);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
