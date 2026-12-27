"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Info,
  Loader2,
  Mail,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { trackTatkalAlertRequested } from "@/lib/analytics/track";
import { isValidIndianMobile, isValidEmail } from "@/lib/validation";
import { getStoredContact, saveStoredContact } from "@/lib/contact";
import {
  calculateTatkalWindow,
  formatReadableDateIST,
  formatYmdIST,
  getISTNow,
  type ClassCategory,
} from "@/lib/tatkalPlanner";

const fieldClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-sm outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100";

const COUNTDOWN_PLACEHOLDER = {
  text: "--:--:--",
  live: false,
  past: false,
} as const;

function subscribeToClock(onStoreChange: () => void) {
  const id = window.setInterval(onStoreChange, 1000);
  return () => window.clearInterval(id);
}

function useLiveNowMs(): number | null {
  return useSyncExternalStore(
    subscribeToClock,
    () => Date.now(),
    () => null,
  );
}

function formatCountdown(msUntilOpening: number): {
  text: string;
  live: boolean;
  past: boolean;
} {
  if (msUntilOpening <= 0 && msUntilOpening >= -3_600_000) {
    return { text: "Open now", live: true, past: false };
  }
  if (msUntilOpening < -3_600_000) {
    return { text: "Window closed", live: false, past: true };
  }
  const totalSeconds = Math.floor(msUntilOpening / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(
    2,
    "0",
  );
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return {
    text: `${hours}:${minutes}:${seconds}`,
    live: false,
    past: false,
  };
}

export default function TatkalPlannerClient() {
  const [journeyDate, setJourneyDate] = useState(() => {
    const now = getISTNow();
    return formatYmdIST(new Date(now.getTime() + 24 * 3600000));
  });
  const [classCategory, setClassCategory] = useState<ClassCategory>("AC");
  const [originOffsetDays, setOriginOffsetDays] = useState(0);
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [emailInput, setEmailInput] = useState(() => getStoredContact().email);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeSuccess, setSubscribeSuccess] = useState(false);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);
  const nowMs = useLiveNowMs();

  const windowResult = useMemo(
    () =>
      journeyDate
        ? calculateTatkalWindow(journeyDate, classCategory, originOffsetDays)
        : null,
    [journeyDate, classCategory, originOffsetDays],
  );

  const countdown = useMemo(() => {
    if (!windowResult || nowMs === null) return COUNTDOWN_PLACEHOLDER;
    const target = new Date(windowResult.tatkalOpeningTimeIST).getTime();
    return formatCountdown(target - nowMs);
  }, [windowResult, nowMs]);

  const handleSubscribeAlert = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!windowResult) return;
    const email = emailInput.trim();
    const mobile = getStoredContact().mobile.trim();
    if (!email || !isValidEmail(email)) {
      setSubscribeError("Please enter a valid email address.");
      return;
    }
    if (mobile && !isValidIndianMobile(mobile)) {
      setSubscribeError(
        "Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).",
      );
      return;
    }
    setSubscribing(true);
    setSubscribeError(null);
    try {
      await apiClient.post("/api/availability/tatkal-alert", {
        email: email || undefined,
        mobile: mobile || undefined,
        category: classCategory,
        journeyDate,
        tatkalDate: windowResult.tatkalBookingDateStr,
        tatkalTime: windowResult.tatkalOpeningTimeFormatted,
        originOffsetDays,
      });
      setSubscribeSuccess(true);
      saveStoredContact({ email, mobile });
      trackTatkalAlertRequested({
        success: true,
        category: classCategory,
        source: "tatkal_planner_inline",
        journeyDate,
        tatkalDate: windowResult.tatkalBookingDateStr,
        tatkalTime: windowResult.tatkalOpeningTimeFormatted,
        email: email || undefined,
        mobile: mobile || undefined,
        originOffsetDays,
      });
    } catch (error: unknown) {
      const response = error as { response?: { data?: { message?: string } } };
      const message =
        response.response?.data?.message ||
        "Could not set the reminder. Please try again.";
      setSubscribeError(message);
      trackTatkalAlertRequested({
        success: false,
        category: classCategory,
        source: "tatkal_planner_inline",
        journeyDate,
        tatkalDate: windowResult.tatkalBookingDateStr,
        tatkalTime: windowResult.tatkalOpeningTimeFormatted,
        email: email || undefined,
        mobile: mobile || undefined,
        originOffsetDays,
        error: message,
      });
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <section
      aria-label="Tatkal booking date calculator"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="grid gap-5 md:grid-cols-3">
        <div>
          <label
            id="journey-date-label"
            htmlFor="journey-date"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Journey date
          </label>
          <div className="relative">
            <input
              id="journey-date"
              type="date"
              aria-labelledby="journey-date-label"
              value={journeyDate}
              onChange={(event) => setJourneyDate(event.target.value)}
              className={`${fieldClassName} pr-11`}
            />
            <CalendarDays className="pointer-events-none absolute right-4 top-5 h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            The day you board the train.
          </p>
        </div>

        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Train class
          </span>
          <div
            className="mt-2 grid grid-cols-2 gap-2"
            role="group"
            aria-label="Train class"
          >
            {(["AC", "NON_AC"] as const).map((category) => {
              const selected = classCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setClassCategory(category)}
                  className={`rounded-xl border px-3 py-3 text-left text-sm font-semibold transition active:scale-[0.97] ${
                    selected
                      ? "border-blue-700 bg-blue-700 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-white"
                  }`}
                >
                  {category === "AC" ? "AC" : "Sleeper / 2S"}
                  <span
                    className={`mt-1 block whitespace-nowrap text-xs font-medium ${
                      selected ? "text-blue-100" : "text-slate-500"
                    }`}
                  >
                    {category === "AC" ? "Opens 10 AM" : "Opens 11 AM"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="origin-offset"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Train starts earlier?
          </label>
          <select
            id="origin-offset"
            value={originOffsetDays}
            onChange={(event) =>
              setOriginOffsetDays(Number(event.target.value))
            }
            className={fieldClassName}
          >
            <option value={0}>No — starts on journey date</option>
            <option value={1}>Yes — starts 1 day earlier</option>
            <option value={2}>Yes — starts 2 days earlier</option>
          </select>
          <p className="mt-1.5 flex items-start gap-1 text-xs text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Use the train&apos;s originating station, not just where you board.
          </p>
        </div>
      </div>

      {windowResult && (
        <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Tatkal opens
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {formatReadableDateIST(windowResult.tatkalBookingDateStr)}
              </p>
              <p className="mt-1 text-base font-semibold text-slate-800">
                at {windowResult.tatkalOpeningTimeFormatted}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:min-w-40 sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {countdown.live || countdown.past ? "Status" : "Time left"}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                  countdown.live
                    ? "text-emerald-700"
                    : countdown.past
                      ? "text-slate-500"
                      : "text-amber-700"
                }`}
              >
                {countdown.text}
              </p>
            </div>
          </div>

          <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
            <p className="flex items-start gap-2">
              <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Log in by{" "}
                <strong className="font-semibold text-slate-900">
                  {windowResult.recommendedLoginTime}
                </strong>
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Train leaves origin on{" "}
                <strong className="font-semibold text-slate-900">
                  {formatReadableDateIST(windowResult.originDepartureDateStr)}
                </strong>
              </span>
            </p>
          </div>

          <p
            className={`rounded-xl px-4 py-3 text-sm font-medium ${
              countdown.live
                ? "bg-emerald-50 text-emerald-800"
                : countdown.past
                  ? "bg-slate-100 text-slate-600"
                  : "bg-blue-50 text-blue-900"
            }`}
          >
            {countdown.live
              ? "Booking is open now — complete your booking on IRCTC."
              : countdown.past
                ? "This booking window has closed. Pick a later journey date."
                : `Master List is locked from ${windowResult.masterListFreezeStart} to ${windowResult.masterListFreezeEnd}. Save passenger details before then.`}
          </p>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            {subscribeSuccess ? (
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Reminder set. We&apos;ll email you 15 minutes before opening.
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-white p-2 text-slate-600 shadow-sm">
                      <BellRing className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Free reminder
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600">
                        Get an email 15 minutes before Tatkal opens.
                      </p>
                    </div>
                  </div>
                  {!showAlertForm && (
                    <button
                      type="button"
                      onClick={() => setShowAlertForm(true)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-100 active:scale-[0.97]"
                    >
                      Set reminder
                    </button>
                  )}
                </div>

                {showAlertForm && (
                  <form
                    onSubmit={handleSubscribeAlert}
                    className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]"
                  >
                    <label
                      id="alert-email-label"
                      className="sr-only"
                      htmlFor="alert-email"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <input
                        id="alert-email"
                        type="email"
                        aria-labelledby="alert-email-label"
                        value={emailInput}
                        onChange={(event) => setEmailInput(event.target.value)}
                        placeholder="Email address"
                        className={`${fieldClassName} mt-0 pr-10`}
                      />
                      <Mail className="pointer-events-none absolute right-3 top-4 h-4 w-4 text-slate-400" />
                    </div>
                    <button
                      type="submit"
                      disabled={subscribing}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 active:scale-[0.97] disabled:opacity-60"
                    >
                      {subscribing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Saving
                        </>
                      ) : (
                        "Save reminder"
                      )}
                    </button>
                    {subscribeError && (
                      <p className="text-xs font-medium text-rose-600 sm:col-span-2">
                        {subscribeError}
                      </p>
                    )}
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
