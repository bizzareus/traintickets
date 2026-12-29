"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import {
  fetchChartAlertPaymentStatus,
  isMobilePaymentDevice,
  isUsableUpiIntent,
  launchUpiIntentWithFallback,
  type ChartAlertPaymentLink,
} from "@/lib/chart-alert-payments";
import {
  trackAlertRequested,
  trackAnalyticsEvent,
} from "@/lib/analytics/track";
import { ChartAlertDiscountPrice } from "@/components/payments/ChartAlertDiscountPrice";
import { MuzoboxPaymentFrame } from "@/components/payments/MuzoboxPaymentFrame";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";

export interface ChartAlertPaymentModalJourney {
  trainNumber: string;
  trainName?: string;
  fromStationCode: string;
  toStationCode: string;
  journeyDate: string;
  classCode: string;
}

interface ChartAlertPaymentModalProps {
  open: boolean;
  onClose: () => void;
  payment: ChartAlertPaymentLink;
  paymentRef: string;
  journey: ChartAlertPaymentModalJourney;
  source: "page" | "row" | "search_panel";
  onPaid?: (journey: ChartAlertPaymentModalJourney) => void;
}

type ModalStatus = "paying" | "paid" | "failed";

const POLL_INTERVAL_MS = 3000;

/**
 * Embeds Muzobox checkout (or a direct Razorpay QR). Backend polling verifies
 * the payment and queues the alert on first paid sighting.
 */
export function ChartAlertPaymentModal({
  open,
  onClose,
  payment,
  paymentRef,
  journey,
  source,
  onPaid,
}: ChartAlertPaymentModalProps) {
  const [prevRef, setPrevRef] = useState(paymentRef);
  const [status, setStatus] = useState<ModalStatus>("paying");
  const [intentState, setIntentState] = useState<{
    ref: string;
    phase: "launching" | "opened" | "fallback";
  }>({ ref: paymentRef, phase: "launching" });
  const trackedRef = useRef(false);
  const failedTrackedRef = useRef(false);
  const launchedRef = useRef<string | null>(null);

  if (paymentRef !== prevRef) {
    setPrevRef(paymentRef);
    setStatus("paying");
  }

  const canAutoLaunchUpi =
    Boolean(payment.payUrl) &&
    isUsableUpiIntent(payment.upiIntent) &&
    isMobilePaymentDevice();
  const intentPhase =
    intentState.ref === paymentRef ? intentState.phase : "launching";
  const showUpiIntentFlow = canAutoLaunchUpi && intentPhase !== "fallback";

  const check = useCallback(async () => {
    if (!paymentRef) return;
    try {
      const res = await fetchChartAlertPaymentStatus(paymentRef);
      if (res.status === "paid" && res.journeyCreated) {
        setStatus("paid");
        if (!trackedRef.current) {
          trackedRef.current = true;
          onPaid?.(journey);
          trackAlertRequested({
            success: true,
            source: "chart_alert_payment",
            trainNumber: journey.trainNumber,
            trainName: journey.trainName,
            fromCode: journey.fromStationCode,
            toCode: journey.toStationCode,
            journeyDate: journey.journeyDate,
            classCode: journey.classCode,
          });
          const paidAmount = payment.amount;
          trackAnalyticsEvent({
            name: "chart_alert_payment_complete",
            properties: {
              revenue: paidAmount,
              amount: paidAmount,
              currency: res.currency ?? "INR",
              product: "Chart Alert",
              train_number: journey.trainNumber,
              train_name: journey.trainName,
              from_code: journey.fromStationCode,
              to_code: journey.toStationCode,
              journey_date: journey.journeyDate,
              class_code: journey.classCode,
              source,
              payment_ref: paymentRef,
            },
          });
        }
      } else if (res.status === "failed") {
        setStatus("failed");
        if (!failedTrackedRef.current) {
          failedTrackedRef.current = true;
          trackAnalyticsEvent({
            name: "chart_alert_payment_failed",
            properties: { place: "modal", train_number: journey.trainNumber },
          });
        }
      }
      // paid-but-not-queued and pending both keep polling; the next check
      // retries fulfilment server-side.
    } catch {
      // Transient — keep polling; the user can close and retry.
    }
  }, [paymentRef, journey, onPaid]);

  useEffect(() => {
    if (!open) return;
    trackedRef.current = false;
    failedTrackedRef.current = false;
    trackAnalyticsEvent({
      name: "chart_alert_payment_modal_opened",
      properties: { source, train_number: journey.trainNumber },
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(() => void check(), POLL_INTERVAL_MS);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [open, paymentRef, check, source, journey.trainNumber]);

  useEffect(() => {
    if (!open) {
      launchedRef.current = null;
      return;
    }
    if (
      status !== "paying" ||
      !canAutoLaunchUpi ||
      !payment.upiIntent ||
      intentPhase !== "launching"
    ) {
      return;
    }
    const shouldNavigate = launchedRef.current !== paymentRef;
    launchedRef.current = paymentRef;
    return launchUpiIntentWithFallback(payment.upiIntent, {
      shouldNavigate,
      onOpened: () => setIntentState({ ref: paymentRef, phase: "opened" }),
      onFallback: () => setIntentState({ ref: paymentRef, phase: "fallback" }),
    });
  }, [
    open,
    status,
    canAutoLaunchUpi,
    payment.upiIntent,
    paymentRef,
    intentPhase,
  ]);

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const appButtons = [
    payment.gpayIntent
      ? { label: "Google Pay", href: payment.gpayIntent }
      : null,
    payment.phonepeIntent
      ? { label: "PhonePe", href: payment.phonepeIntent }
      : null,
    payment.upiIntent ? { label: "UPI App", href: payment.upiIntent } : null,
    payment.payUrl ? { label: "Pay on Web", href: payment.payUrl } : null,
  ].filter((b): b is { label: string; href: string } => b !== null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Complete payment"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-y-auto overscroll-contain rounded-t-2xl bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <BellRing className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold leading-tight text-slate-900">
                {status === "paid"
                  ? "Alert subscribed!"
                  : "Complete your payment"}
              </h3>
              <p className="text-xs font-medium text-slate-500">
                {journey.trainNumber}
                {journey.trainName ? ` · ${journey.trainName}` : ""} ·{" "}
                {journey.fromStationCode} · {journey.journeyDate.slice(0, 10)}
              </p>
              {status === "paying" && (
                <ChartAlertDiscountPrice
                  price={payment.amount}
                  className="mt-1 text-xs"
                />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {status === "paid" ? (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
            <p className="mt-3 text-sm text-slate-600">
              We&apos;ll notify you from email (notification@lastberth.com) when
              the chart for{" "}
              <strong className="text-slate-800">
                {journey.trainName ?? journey.trainNumber} (
                {journey.trainNumber})
              </strong>{" "}
              is prepared on{" "}
              <strong className="text-slate-800">
                {journey.journeyDate.slice(0, 10)}
              </strong>
              .
            </p>
            <p className="mt-2 text-xs text-slate-500">
              A confirmation has been sent to your email.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              Done
            </button>
          </div>
        ) : status === "failed" ? (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <XCircle className="h-12 w-12 text-red-500" />
            <p className="mt-3 text-sm text-slate-600">
              Your payment did not go through and no alert was created. Please
              close and try again.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              Close
            </button>
          </div>
        ) : showUpiIntentFlow ? (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
            <p className="mt-4 text-sm font-semibold text-slate-900">
              {intentPhase === "opened"
                ? "Waiting for UPI payment confirmation…"
                : "Opening your UPI app…"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Complete the ₹{payment.amount} payment in your UPI app, then
              return here.
            </p>
            <div className="mt-5 flex w-full flex-col gap-2">
              <a
                href={payment.upiIntent}
                className="inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700"
              >
                {intentPhase === "opened"
                  ? "Open UPI app again"
                  : "Open UPI app"}
              </a>
              <button
                type="button"
                onClick={() =>
                  setIntentState({ ref: paymentRef, phase: "fallback" })
                }
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Use checkout instead
              </button>
            </div>
          </div>
        ) : payment.payUrl ? (
          <div className="w-full">
            <MuzoboxPaymentFrame
              payUrl={payment.payUrl}
              onPaymentComplete={check}
            />
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pay ₹{payment.amount} with any UPI app
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={payment.qrImageUrl}
                alt={`UPI QR code to pay ₹${payment.amount}`}
                className="mt-3 h-52 w-52 rounded-xl border border-slate-200 bg-white p-2"
              />
              <p className="mt-2 text-center text-xs text-slate-500">
                Scan the QR, or pay directly from your phone:
              </p>
              <div className="mt-3 grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
                {appButtons.map((b) => (
                  <a
                    key={b.label}
                    href={b.href}
                    className="inline-flex items-center justify-center rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 transition hover:bg-blue-100"
                  >
                    {b.label}
                  </a>
                ))}
              </div>
              {appButtons.length === 0 && (
                <p className="mt-3 text-center text-xs text-slate-500">
                  Open your UPI app and scan the QR above to pay.
                </p>
              )}
              <p className="mt-3 hidden text-center text-xs text-slate-400 sm:block">
                On desktop? Scan the QR with your phone&apos;s camera or any UPI
                app.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 border-t border-slate-100 px-5 py-3">
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                Waiting for payment confirmation…
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
