"use client";

import { useId } from "react";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { MuzoboxPaymentFrame } from "@/components/payments/MuzoboxPaymentFrame";
import { cn } from "@/lib/utils";

export function CreditCheckoutFrame({
  titleId,
  title,
  closeLabel,
  payUrl,
  onClose,
  onPaymentComplete,
}: {
  titleId: string;
  title: string;
  closeLabel: string;
  payUrl: string;
  onClose: () => void;
  onPaymentComplete: () => void;
}) {
  return (
    <div className="relative">
      <h2 id={titleId} className="sr-only">
        {title}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="absolute right-2 top-2 z-10 rounded-full bg-white/90 px-2.5 py-1 text-sm font-medium text-slate-600 shadow-sm hover:bg-white hover:text-slate-800"
      >
        ✕
      </button>
      <MuzoboxPaymentFrame
        payUrl={payUrl}
        onPaymentComplete={onPaymentComplete}
        fillPopup
      />
    </div>
  );
}

export function CreditPaymentReceivedNotice({
  contactLabel,
  onOpenSignIn,
}: {
  contactLabel: string;
  onOpenSignIn: () => void;
}) {
  return (
    <div className="mt-5 space-y-3">
      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
        Payment received. These credits are on the account for{" "}
        <span className="font-semibold">{contactLabel}</span>. Sign in with that
        mobile or email to use them on any device.
      </p>
      <button
        type="button"
        onClick={onOpenSignIn}
        className="flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Sign in with mobile or email
      </button>
      <CreditSignInHelp className="text-center" />
    </div>
  );
}

export function CreditCheckoutContactFields({
  mobile,
  email,
  onMobileChange,
  onEmailChange,
  authenticated,
  hasSavedContact,
  hasError,
  missingContact,
  errorId,
  focusTone = "blue",
}: {
  mobile: string;
  email: string;
  onMobileChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  authenticated: boolean;
  hasSavedContact: boolean;
  hasError: boolean;
  missingContact: boolean;
  errorId: string;
  focusTone?: "blue" | "emerald";
}) {
  const mobileId = useId();
  const emailId = useId();
  const inputClass = cn(
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2",
    focusTone === "emerald"
      ? "focus:border-emerald-500 focus:ring-emerald-200"
      : "focus:border-blue-500 focus:ring-blue-200",
  );

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label
          htmlFor={mobileId}
          className="block text-xs font-medium text-slate-700"
        >
          Mobile number
          {authenticated || hasSavedContact ? " (optional)" : ""}
        </label>
        <input
          id={mobileId}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={mobile}
          onChange={(e) => onMobileChange(e.target.value)}
          placeholder="9876543210"
          aria-invalid={hasError && missingContact}
          aria-describedby={hasError ? errorId : undefined}
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor={emailId}
          className="block text-xs font-medium text-slate-700"
        >
          Receipt email{hasSavedContact ? " (optional)" : ""}
        </label>
        <input
          id={emailId}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="you@example.com"
          aria-invalid={hasError && missingContact}
          aria-describedby={hasError ? errorId : undefined}
          className={inputClass}
        />
      </div>
    </div>
  );
}
