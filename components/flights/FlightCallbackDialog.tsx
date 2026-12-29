"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { getApiErrorMessage } from "@/lib/api";
import {
  flightOfferAnalyticsProperties,
  submitFlightLead,
  type FlightLeadQuote,
} from "@/lib/flights";
import type { HomeFlightCopy } from "@/lib/home/home-landing-types";
import { isValidIndianMobile } from "@/lib/validation";

type FlightCallbackDialogProps = {
  open: boolean;
  onClose: () => void;
  quote: FlightLeadQuote;
  copy: HomeFlightCopy;
};

export function FlightCallbackDialog({
  open,
  onClose,
  quote,
  copy,
}: FlightCallbackDialogProps) {
  const titleId = useId();
  const mobileId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore */
        }
      }
      return;
    }
    if (dialog.open) dialog.close();
  }, [open]);

  const handleClose = useCallback(() => {
    setBusy(false);
    setError(null);
    setMobile("");
    setDone(false);
    onClose();
  }, [onClose]);

  const submit = useCallback(async () => {
    if (!isValidIndianMobile(mobile)) {
      setError(copy.mobileInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    const properties = flightOfferAnalyticsProperties(quote);
    try {
      await submitFlightLead(mobile.trim(), quote);
      trackAnalyticsEvent({
        name: "flight_callback_requested",
        properties: { ...properties, success: true },
      });
      setDone(true);
    } catch (err) {
      trackAnalyticsEvent({
        name: "flight_callback_requested",
        properties: { ...properties, success: false },
      });
      setError(getApiErrorMessage(err, copy.submitFailed));
    } finally {
      setBusy(false);
    }
  }, [copy.mobileInvalid, copy.submitFailed, mobile, quote]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="backdrop:backdrop-blur-xs m-auto max-h-[92dvh] w-[min(100vw-1.5rem,24rem)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50"
    >
      {!open ? null : (
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (done) handleClose();
            else void submit();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                {copy.callbackEyebrow}
              </p>
              <h2
                id={titleId}
                className="mt-1 text-lg font-bold text-slate-900"
              >
                {done ? copy.successTitle : copy.callbackTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label={copy.close}
              className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {done ? copy.successBody : copy.callbackBody}
          </p>
          {!done && (
            <>
              <p className="mt-2 text-xs font-medium text-slate-500">
                {quote.originAirportIata} → {quote.destinationAirportIata} ·{" "}
                {quote.travelDate} · {quote.airline}{" "}
                {quote.flightNumbers.join(", ")} · ₹{quote.quotedFare}
              </p>
              <div className="mt-4">
                <label
                  htmlFor={mobileId}
                  className="block text-xs font-medium text-slate-700"
                >
                  {copy.mobileLabel}
                </label>
                <input
                  id={mobileId}
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder={copy.mobilePlaceholder}
                  aria-describedby={error ? errorId : undefined}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:font-normal placeholder:text-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
              </div>
              {error && (
                <p
                  id={errorId}
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {error}
                </p>
              )}
            </>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {done ? copy.close : busy ? copy.submitting : copy.submit}
          </button>
        </form>
      )}
    </dialog>
  );
}
