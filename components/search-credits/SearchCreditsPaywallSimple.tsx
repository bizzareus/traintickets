"use client";

import Link from "next/link";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { PAYWALL_REFUND_GUARANTEE } from "@/lib/search-credits-paywall";

type SearchCreditsPaywallSimpleProps = {
  titleId: string;
  mobileId: string;
  emailId: string;
  errorId: string;
  title: string;
  subtitle: string;
  refreshNote: string;
  packPrice: number;
  packCredits: number;
  bonusCredits: number;
  showGuarantee: boolean;
  authenticated: boolean;
  showMobile: boolean;
  showEmail: boolean;
  mobile: string;
  email: string;
  error: string | null;
  paying: boolean;
  paidBalance: number;
  showContinue: boolean;
  onClose: () => void;
  onMobileChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onRevealEmail: () => void;
  onPay: () => void;
  onSignIn: () => void;
  onContinue: () => void;
};

/** Compact paywall used by the simple and guarantee experiment arms. */
export function SearchCreditsPaywallSimple({
  titleId,
  mobileId,
  emailId,
  errorId,
  title,
  subtitle,
  refreshNote,
  packPrice,
  packCredits,
  bonusCredits,
  showGuarantee,
  authenticated,
  showMobile,
  showEmail,
  mobile,
  email,
  error,
  paying,
  paidBalance,
  showContinue,
  onClose,
  onMobileChange,
  onEmailChange,
  onRevealEmail,
  onPay,
  onSignIn,
  onContinue,
}: SearchCreditsPaywallSimpleProps) {
  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="text-lg font-bold text-slate-900">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close payment modal"
          className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          ✕
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      {refreshNote ? (
        <p className="mt-1 text-sm text-slate-600">{refreshNote}</p>
      ) : null}

      <div className="mt-4">
        <p className="text-2xl font-bold text-slate-900">₹{packPrice}</p>
        <p className="text-sm text-slate-600">
          {packCredits} searches
          {bonusCredits > 0 ? ` · ${bonusCredits} bonus` : ""}
          {" · "}1 credit = 1 search · unused credits never expire
        </p>
      </div>

      {showGuarantee ? (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">
          {PAYWALL_REFUND_GUARANTEE}{" "}
          <Link href="/refund?type=credits" className="underline">
            Request a refund
          </Link>
        </p>
      ) : null}

      {showContinue ? (
        <button
          type="button"
          onClick={onContinue}
          className="mt-4 w-full rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
        >
          Continue with existing {paidBalance} credits
        </button>
      ) : null}

      {showMobile ? (
        <div className="mt-4">
          <label
            htmlFor={mobileId}
            className="block text-xs font-medium text-slate-700"
          >
            Mobile number
          </label>
          <input
            id={mobileId}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={mobile}
            onChange={(e) => onMobileChange(e.target.value)}
            placeholder="9876543210"
            aria-invalid={Boolean(error) && !mobile.trim()}
            aria-describedby={error ? errorId : undefined}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
      ) : null}

      {showEmail ? (
        <div className="mt-3">
          <label
            htmlFor={emailId}
            className="block text-xs font-medium text-slate-700"
          >
            Receipt email (optional)
          </label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={onRevealEmail}
          className="mt-3 text-xs font-medium text-slate-500 underline hover:text-slate-700"
        >
          Add a receipt email
        </button>
      )}

      <button
        type="button"
        onClick={onPay}
        disabled={paying}
        className="mt-4 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {paying ? "Starting checkout…" : `Pay ₹${packPrice}`}
      </button>

      {error ? (
        <p
          id={errorId}
          role="alert"
          aria-live="polite"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
        {!authenticated ? (
          <button
            type="button"
            onClick={onSignIn}
            className="font-medium underline hover:text-slate-700"
          >
            Already paid? Sign in
          </button>
        ) : (
          <CreditSignInHelp />
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
