"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { readPosthogFlagIdentity } from "@/lib/analytics/posthog-client";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { ContactSignInDialog } from "@/components/search-credits/ContactSignInDialog";
import { CreditBonusOffer } from "@/components/search-credits/CreditBonusOffer";
import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";
import { cn } from "@/lib/utils";
import {
  FREE_SEARCHES_PER_IP,
  createCreditPurchase,
  fetchPurchaseStatus,
  notifySearchCreditsUpdated,
  saveGuestCreditToken,
  saveLastReturnToUrl,
  savePendingCreditResume,
  verifyPurchase,
  type CreditBalance,
  type ExhaustionInfo,
  type PendingCreditResumeInput,
} from "@/lib/search-credits";

const CONTACT_INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

type Phase = "info" | "paying" | "verifying" | "done" | "account" | "error";

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120_000;

export type SearchCreditsPaywallProps = {
  open: boolean;
  balance: CreditBalance | null;
  exhaustion: ExhaustionInfo | null;
  pendingResume?: PendingCreditResumeInput | null;
  source?: string;
  returnToOverride?: string;
  onClose: () => void;
  onUnlocked: () => void;
};

/**
 * Native top-layer modal paywall shown when a visitor exhausts their
 * free searches for the current 24h window (HTTP 402) or manually tops up from their wallet.
 */
export function SearchCreditsPaywall({
  open,
  balance,
  exhaustion,
  pendingResume,
  source,
  returnToOverride,
  onClose,
  onUnlocked,
}: SearchCreditsPaywallProps) {
  const pathname = usePathname();
  const titleId = useId();
  const mobileId = useId();
  const emailId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const needsSignInRef = useRef(false);
  const trackedOpenRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("info");
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [purchaseRef, setPurchaseRef] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [mobileDraft, setMobileDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualChecking, setManualChecking] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [currentReturnTo, setCurrentReturnTo] = useState(
    returnToOverride ?? pathname ?? "/",
  );

  const email = emailDraft ?? balance?.user?.email ?? "";
  const mobile = mobileDraft ?? balance?.user?.phone ?? "";
  const creditOffer = useSearchCreditBonus();
  const packCredits = creditOffer.credits + creditOffer.bonus;
  const packPrice = creditOffer.price;

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const resetFormState = useCallback(() => {
    stopPolling();
    setPhase("info");
    setPayUrl(null);
    setPurchaseRef(null);
    setError(null);
    setManualChecking(false);
    setEmailDraft(null);
    setMobileDraft(null);
  }, [stopPolling]);

  const handleClose = useCallback(() => {
    resetFormState();
    onClose();
  }, [onClose, resetFormState]);

  // Sync open prop to native top-layer <dialog> without manual Esc/body locks.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      let active = true;
      void Promise.resolve().then(() => {
        if (!active || typeof window === "undefined") return;
        setCurrentReturnTo(
          returnToOverride ??
            `${window.location.pathname}${window.location.search}`,
        );
      });
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore if unmounted or test DOM stub lacks showModal */
        }
      }
      if (!trackedOpenRef.current) {
        trackedOpenRef.current = true;
        trackAnalyticsEvent({
          name: "search_credits_paywall_viewed",
          properties: {
            source,
            train_number:
              pendingResume && "trainNumber" in pendingResume
                ? pendingResume.trainNumber
                : undefined,
            free_used: balance?.freeUsed ?? FREE_SEARCHES_PER_IP,
            free_remaining:
              exhaustion?.freeRemaining ?? balance?.freeRemaining ?? 0,
            paid_balance: exhaustion?.paidBalance ?? balance?.paidBalance ?? 0,
            authenticated: balance?.authenticated ?? false,
            amount: creditOffer.price,
            credits: creditOffer.credits + creditOffer.bonus,
            pricing_variant: creditOffer.variant,
          },
        });
      }
      return () => {
        active = false;
      };
    }

    trackedOpenRef.current = false;
    if (dialog.open) {
      dialog.close();
    }
    const timer = setTimeout(() => resetFormState(), 0);
    return () => clearTimeout(timer);
  }, [
    open,
    returnToOverride,
    source,
    pendingResume,
    balance?.freeUsed,
    balance?.freeRemaining,
    balance?.paidBalance,
    balance?.authenticated,
    exhaustion?.freeRemaining,
    exhaustion?.paidBalance,
    creditOffer.price,
    creditOffer.credits,
    creditOffer.bonus,
    creditOffer.variant,
    resetFormState,
  ]);

  // Progressive enhancement fallback for Safari where <dialog closedby="any"> is unsupported.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const finishPaidPurchase = useCallback(() => {
    stopPolling();
    // Conversion/revenue are captured server-side on grant so webhook-only
    // payments still attribute to the browser PostHog person in experiments.
    notifySearchCreditsUpdated();
    if (needsSignInRef.current) {
      setPhase("account");
      return;
    }
    setPhase("done");
    onUnlocked();
  }, [onUnlocked, stopPolling]);

  const pollUntilPaid = useCallback(
    (ref: string) => {
      const startedAt = Date.now();
      stopPolling();
      pollTimer.current = setInterval(() => {
        if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
          stopPolling();
          setPhase("error");
          setError(
            "Timed out waiting for payment confirmation. Click verify below once payment completes.",
          );
          return;
        }
        void fetchPurchaseStatus(ref)
          .then((status) => {
            if (status.status === "PAID") {
              finishPaidPurchase();
            } else if (status.status === "FAILED") {
              stopPolling();
              setPhase("error");
              setError("Payment was not completed. Please try again.");
            }
          })
          .catch(() => {
            /* ignore transient poll error */
          });
      }, POLL_INTERVAL_MS);
    },
    [finishPaidPurchase, stopPolling],
  );

  const handleManualVerify = useCallback(async () => {
    if (!purchaseRef) return;
    setManualChecking(true);
    setError(null);
    try {
      const status = await verifyPurchase(purchaseRef);
      if (status.status === "PAID") {
        finishPaidPurchase();
      } else if (status.status === "FAILED") {
        stopPolling();
        setPhase("error");
        setError("Payment was not completed. Please start a new checkout.");
      } else {
        setError("Still awaiting confirmation from Muzobox. Retrying…");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not check payment status.",
      );
    } finally {
      setManualChecking(false);
    }
  }, [finishPaidPurchase, purchaseRef, stopPolling]);

  const effectiveMobile = mobile.trim() || balance?.user?.phone || "";
  const effectiveEmail = email.trim() || balance?.user?.email || "";
  const hasSavedContact = Boolean(balance?.user?.phone || balance?.user?.email);
  const startPurchase = useCallback(async () => {
    const signedIn = balance?.authenticated ?? false;
    if (!signedIn && !effectiveMobile) {
      setPhase("error");
      setError("Enter a mobile number to pay.");
      return;
    }
    if (!effectiveMobile && !effectiveEmail) {
      setPhase("error");
      setError("Enter a mobile number or email for your payment receipt.");
      return;
    }

    setError(null);
    setPhase("paying");
    saveLastReturnToUrl(currentReturnTo);
    if (pendingResume) savePendingCreditResume(pendingResume);

    trackAnalyticsEvent({
      name: "search_credits_checkout_started",
      properties: {
        amount: packPrice,
        credits: packCredits,
        has_email: Boolean(effectiveEmail),
        has_mobile: Boolean(effectiveMobile),
        authenticated: balance?.authenticated ?? false,
        pricing_variant: creditOffer.variant,
      },
    });

    try {
      const flagIdentity = readPosthogFlagIdentity();
      const purchase = await createCreditPurchase({
        ...(effectiveEmail ? { contactEmail: effectiveEmail } : {}),
        ...(effectiveMobile ? { contactMobile: effectiveMobile } : {}),
        ...flagIdentity,
      });
      if (purchase.guestToken) saveGuestCreditToken(purchase.guestToken);
      needsSignInRef.current = purchase.needsSignIn === true;
      setPurchaseRef(purchase.purchaseRef);
      setPayUrl(purchase.payUrl);
      setPhase("verifying");
      pollUntilPaid(purchase.purchaseRef);
    } catch (err) {
      setPhase("error");
      setError(
        err instanceof Error ? err.message : "Could not start checkout.",
      );
    }
  }, [
    balance?.authenticated,
    creditOffer.variant,
    currentReturnTo,
    effectiveEmail,
    effectiveMobile,
    packCredits,
    packPrice,
    pendingResume,
    pollUntilPaid,
  ]);

  const paidBalance = exhaustion?.paidBalance ?? balance?.paidBalance ?? 0;
  const authenticated = balance?.authenticated ?? false;
  const checkoutOpen = phase === "verifying" && Boolean(payUrl);

  const openSignIn = () => {
    saveLastReturnToUrl(currentReturnTo);
    if (pendingResume) savePendingCreditResume(pendingResume);
    setSignInOpen(true);
  };

  return (
    <>
    <dialog
      ref={dialogRef}
      // Native light-dismiss where supported; pointerdown/up fallback handles Safari.
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className={cn(
        "backdrop:backdrop-blur-xs m-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50",
        checkoutOpen
          ? "w-[min(100vw-1rem,42rem)]"
          : "w-[min(100vw-1.5rem,28rem)]",
      )}
    >
      {/* Omit copy while closed so crawlers do not treat paywall text as page content. */}
      {!open ? null : (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                LastBerth Credits
              </p>
              <h2
                id={titleId}
                className="mt-1 text-lg font-bold text-slate-900"
              >
                {checkoutOpen
                  ? `Pay ₹${packPrice} for ${packCredits} credits`
                  : authenticated
                    ? `Unlock ${packCredits} confirmed-seat searches`
                    : `Your ${FREE_SEARCHES_PER_IP} free searches are used`}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close payment modal"
              className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          </div>

          {!checkoutOpen && (
            <>
              <p className="mt-2 text-sm text-slate-600">
                {authenticated
                  ? paidBalance > 0
                    ? `You currently have ${paidBalance} credit${paidBalance === 1 ? "" : "s"} remaining.`
                    : "Every train search across alternate dates and stations takes live upstream calls."
                  : `Pay with your mobile number. Sign in later with that same mobile or email — no OTP needed.`}
              </p>

              <CreditBonusOffer className="mt-4" />

              <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {packCredits} Search Credits Pack
                  </span>
                  <span className="text-xl font-bold text-blue-700">
                    ₹{packPrice}
                  </span>
                </div>
                <p className="text-bold mt-1 text-xs text-slate-600">
                  1 credit = 1 train search. Credits never expire.
                </p>
                <p className="mt-2 text-xs text-slate-700">
                  {`₹${packPrice} for ${creditOffer.credits} credits${
                    creditOffer.bonus > 0
                      ? `, plus ${creditOffer.bonus} bonus credits${creditOffer.reason ? ` (${creditOffer.reason})` : ""}`
                      : ""
                  }.`}
                </p>
              </div>
            </>
          )}

          {phase === "account" ? (
            <div className="mt-5 space-y-3">
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                Payment received. These credits are on the account for{" "}
                <span className="font-semibold">
                  {effectiveMobile || effectiveEmail}
                </span>
                . Sign in with that mobile or email to use them on any device.
              </p>
              <button
                type="button"
                onClick={openSignIn}
                className="flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                Sign in with mobile or email
              </button>
              <CreditSignInHelp className="text-center" />
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {hasSavedContact && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  Signed in as{" "}
                  <span className="font-semibold">
                    {balance?.user?.phone || balance?.user?.email}
                  </span>
                  . Credits are linked to this account.
                </p>
              )}
              {authenticated && <CreditSignInHelp />}

              {checkoutOpen && payUrl ? (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-inner">
                    <iframe
                      src={payUrl}
                      title="Muzobox payment"
                      className="h-[min(68vh,36rem)] w-full border-0 bg-white"
                      allow="payment *"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                  <p className="text-xs text-slate-600">
                    Complete the ₹{packPrice} UPI / card payment above. We check
                    status every few seconds and unlock automatically once paid.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => void handleManualVerify()}
                      disabled={manualChecking}
                      className="inline-flex flex-1 items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {manualChecking ? "Checking…" : "I've paid — check now"}
                    </button>
                    <a
                      href={payUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open in new tab
                    </a>
                  </div>
                </div>
              ) : (
                <>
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
                        onChange={(e) => setMobileDraft(e.target.value)}
                        placeholder="9876543210"
                        aria-invalid={
                          Boolean(error) && !effectiveMobile && !effectiveEmail
                        }
                        aria-describedby={error ? errorId : undefined}
                        className={CONTACT_INPUT_CLASS}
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
                        onChange={(e) => setEmailDraft(e.target.value)}
                        placeholder="you@example.com"
                        aria-invalid={
                          Boolean(error) && !effectiveMobile && !effectiveEmail
                        }
                        aria-describedby={error ? errorId : undefined}
                        className={CONTACT_INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {paidBalance > 0 && exhaustion === null && (
                    <button
                      type="button"
                      onClick={onUnlocked}
                      className="w-full rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      Continue with existing {paidBalance} credits
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void startPurchase()}
                    disabled={phase === "paying"}
                    className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {phase === "paying"
                      ? "Starting checkout…"
                      : `Pay ₹${packPrice} for ${packCredits} credits`}
                  </button>
                  {!authenticated && (
                    <button
                      type="button"
                      onClick={openSignIn}
                      className="block w-full text-center text-xs font-medium text-slate-500 underline hover:text-slate-700"
                    >
                      Already paid? Sign in with mobile or email
                    </button>
                  )}
                  {!authenticated && (
                    <CreditSignInHelp className="text-center" />
                  )}
                </>
              )}
            </div>
          )}
          {error && (
            <p
              id={errorId}
              role="alert"
              aria-live="polite"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
            <Link
              href="/search-credits"
              className="underline hover:text-slate-700"
            >
              Wallet &amp; history
            </Link>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800"
            >
              Not now
            </button>
          </div>
        </div>
      )}
    </dialog>
    <ContactSignInDialog
      open={signInOpen}
      onClose={() => setSignInOpen(false)}
      source={source ?? "paywall"}
      onSignedIn={() => {
        notifySearchCreditsUpdated();
        onUnlocked();
      }}
    />
    </>
  );
}
