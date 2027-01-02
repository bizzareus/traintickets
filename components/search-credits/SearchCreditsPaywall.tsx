"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { readPosthogFlagIdentity } from "@/lib/analytics/posthog-client";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { ContactSignInDialog } from "@/components/search-credits/ContactSignInDialog";
import { CreditBonusOffer } from "@/components/search-credits/CreditBonusOffer";
import { PaywallCopyFlagSync } from "@/components/search-credits/PaywallCopyFlagSync";
import { SearchCreditsPaywallSimple } from "@/components/search-credits/SearchCreditsPaywallSimple";
import { MuzoboxPaymentFrame } from "@/components/payments/MuzoboxPaymentFrame";
import {
  isCompactPaywall,
  type PaywallCopyVariant,
} from "@/lib/search-credits-paywall";
import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";
import { getApiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";
import {
  FREE_SEARCHES_PER_IP,
  describeFreeReset,
  freeSearchRefreshOffer,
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
import { isValidEmail, normalizeEmailInput } from "@/lib/validation";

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
  /** Skip the pack form and open Muzobox checkout in the popup iframe when contact is known. */
  autoStartCheckout?: boolean;
  onClose: () => void;
  onUnlocked: () => void;
};

/**
 * Native top-layer modal paywall shown when a visitor exhausts their
 * free searches for the current IST week (HTTP 402) or manually tops up from their wallet.
 */
export function SearchCreditsPaywall({
  open,
  balance,
  exhaustion,
  pendingResume,
  source,
  returnToOverride,
  autoStartCheckout = false,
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
  const copyLockedRef = useRef(false);
  const autoStartAttemptedRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("info");
  useLockBodyScroll(open);
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [purchaseRef, setPurchaseRef] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [mobileDraft, setMobileDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [copyVariant, setCopyVariant] = useState<PaywallCopyVariant>("control");
  const [copyReady, setCopyReady] = useState(false);
  const onCopyChange = useCallback(
    (next: { variant: PaywallCopyVariant; ready: boolean }) => {
      if (copyLockedRef.current || !next.ready) return;
      copyLockedRef.current = true;
      setCopyVariant(next.variant);
      setCopyReady(true);
    },
    [],
  );
  const [currentReturnTo, setCurrentReturnTo] = useState(
    returnToOverride ?? pathname ?? "/",
  );

  const storedEmail = balance?.user?.email
    ? normalizeEmailInput(balance.user.email)
    : "";
  const email = emailDraft ?? storedEmail;
  const mobile = mobileDraft ?? balance?.user?.phone ?? "";
  const creditOffer = useSearchCreditBonus();
  const packCredits = creditOffer.credits + creditOffer.bonus;
  const packPrice = creditOffer.price;
  const resetsAt = exhaustion?.freeResetsAt ?? balance?.freeResetsAt;
  const freeLeft = exhaustion?.freeRemaining ?? balance?.freeRemaining ?? 0;
  const refreshNote =
    freeLeft <= 0
      ? freeSearchRefreshOffer(resetsAt)
      : describeFreeReset(resetsAt);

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
    setEmailDraft(null);
    setMobileDraft(null);
    setEmailOpen(false);
    setCopyVariant("control");
    setCopyReady(false);
    copyLockedRef.current = false;
  }, [stopPolling]);

  const handleClose = useCallback(() => {
    resetFormState();
    onClose();
  }, [onClose, resetFormState]);

  // If flags never settle, still record the paywall view as the control copy.
  useEffect(() => {
    if (!open || copyReady) return;
    const timer = window.setTimeout(() => {
      copyLockedRef.current = true;
      setCopyReady(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [open, copyReady]);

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
      if (!trackedOpenRef.current && copyReady) {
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
            paywall_variant: copyVariant,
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
    copyReady,
    copyVariant,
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
            "Timed out waiting for payment confirmation. Tap Pay again after completing payment.",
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
    setError(null);
    try {
      const status = await verifyPurchase(purchaseRef);
      if (status.status === "PAID") {
        finishPaidPurchase();
      } else if (status.status === "FAILED") {
        stopPolling();
        setPhase("error");
        setError("Payment was not completed. Please start a new checkout.");
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not check payment status."));
    }
  }, [finishPaidPurchase, purchaseRef, stopPolling]);

  const effectiveMobile = mobile.trim() || balance?.user?.phone || "";
  const effectiveEmail = normalizeEmailInput(
    email.trim() || storedEmail,
  ).toLowerCase();
  const hasSavedContact = Boolean(balance?.user?.phone || storedEmail);
  // Signed-in wallets already own an account; guests need a mobile for Muzobox.
  const canStartCheckout =
    (balance?.authenticated ?? false) || Boolean(effectiveMobile);

  const startPurchase = useCallback(
    async (opts?: { autoStarted?: boolean }) => {
      const signedIn = balance?.authenticated ?? false;
      if (!signedIn && !effectiveMobile) {
        setPhase("error");
        setError("Enter a mobile number to pay.");
        return;
      }
      if (effectiveEmail && !isValidEmail(effectiveEmail)) {
        setPhase("error");
        setError("Enter a valid receipt email address.");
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
          paywall_variant: copyVariant,
          auto_started: opts?.autoStarted === true,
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
        setError(getApiErrorMessage(err, "Could not start checkout."));
      }
    },
    [
      balance?.authenticated,
      creditOffer.variant,
      copyVariant,
      currentReturnTo,
      effectiveEmail,
      effectiveMobile,
      packCredits,
      packPrice,
      pendingResume,
      pollUntilPaid,
    ],
  );

  // Wallet "Claim credits" CTA: jump straight into the Muzobox iframe when
  // checkout can start immediately. Guests without a mobile still see the form.
  useEffect(() => {
    if (!open) {
      autoStartAttemptedRef.current = false;
      return;
    }
    if (
      !autoStartCheckout ||
      !copyReady ||
      autoStartAttemptedRef.current ||
      phase !== "info"
    ) {
      return;
    }
    // Mark attempted even when we cannot start yet so typing a mobile later
    // does not surprise-fire checkout — guests must tap Pay.
    autoStartAttemptedRef.current = true;
    if (!canStartCheckout) return;
    const timer = window.setTimeout(() => {
      void startPurchase({ autoStarted: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    autoStartCheckout,
    canStartCheckout,
    copyReady,
    open,
    phase,
    startPurchase,
  ]);

  const paidBalance = exhaustion?.paidBalance ?? balance?.paidBalance ?? 0;
  const authenticated = balance?.authenticated ?? false;
  const checkoutOpen = phase === "verifying" && Boolean(payUrl);
  const startingCheckout = phase === "paying";

  const openSignIn = () => {
    saveLastReturnToUrl(currentReturnTo);
    if (pendingResume) savePendingCreditResume(pendingResume);
    setSignInOpen(true);
  };

  const compact = isCompactPaywall(copyVariant) && phase !== "account";
  const compactTitle = authenticated
    ? `Unlock ${packCredits} searches`
    : "Keep searching for a confirmed seat";
  const compactSubtitle = authenticated
    ? paidBalance > 0
      ? `You have ${paidBalance} credit${paidBalance === 1 ? "" : "s"} left.`
      : "Add credits to keep checking alternate dates and stations."
    : `Your ${FREE_SEARCHES_PER_IP} free searches are used.`;

  return (
    <>
      {open ? <PaywallCopyFlagSync onChange={onCopyChange} /> : null}
      <dialog
        ref={dialogRef}
        // Native light-dismiss where supported; pointerdown/up fallback handles Safari.
        closedby="any"
        aria-labelledby={titleId}
        onClose={handleClose}
        className={cn(
          "backdrop:backdrop-blur-xs m-auto max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50",
          checkoutOpen
            ? "w-[min(100vw-0.5rem,28rem)]"
            : "w-[min(100vw-1.5rem,28rem)]",
        )}
      >
        {/* Omit copy while closed so crawlers do not treat paywall text as page content. */}
        {!open ? null : !copyReady && !checkoutOpen && !startingCheckout ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 p-8 text-center">
            <h2 id={titleId} className="text-lg font-bold text-slate-900">
              Loading credits…
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close payment modal"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
        ) : checkoutOpen && payUrl ? (
          <div className="relative">
            <h2 id={titleId} className="sr-only">
              Pay ₹{packPrice} for {packCredits} credits
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close payment modal"
              className="absolute right-2 top-2 z-10 rounded-full bg-white/90 px-2.5 py-1 text-sm font-medium text-slate-600 shadow-sm hover:bg-white hover:text-slate-800"
            >
              ✕
            </button>
            <MuzoboxPaymentFrame
              payUrl={payUrl}
              onPaymentComplete={() => void handleManualVerify()}
              fillPopup
            />
          </div>
        ) : startingCheckout && autoStartCheckout ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 p-8 text-center">
            <h2 id={titleId} className="text-lg font-bold text-slate-900">
              Opening secure payment…
            </h2>
            <p className="text-sm text-slate-600">
              Preparing ₹{packPrice} checkout for {packCredits} credits.
            </p>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close payment modal"
              className="mt-2 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
        ) : compact ? (
          <SearchCreditsPaywallSimple
            titleId={titleId}
            mobileId={mobileId}
            emailId={emailId}
            errorId={errorId}
            title={compactTitle}
            subtitle={compactSubtitle}
            refreshNote={refreshNote}
            packPrice={packPrice}
            packCredits={packCredits}
            bonusCredits={creditOffer.bonus}
            showGuarantee={copyVariant === "guarantee"}
            authenticated={authenticated}
            showMobile={!authenticated && !balance?.user?.phone}
            showEmail={emailOpen || Boolean(email)}
            mobile={mobile}
            email={email}
            error={error}
            paying={phase === "paying"}
            paidBalance={paidBalance}
            showContinue={paidBalance > 0 && exhaustion === null}
            onClose={handleClose}
            onMobileChange={setMobileDraft}
            onEmailChange={setEmailDraft}
            onRevealEmail={() => setEmailOpen(true)}
            onPay={() => void startPurchase()}
            onSignIn={openSignIn}
            onContinue={onUnlocked}
          />
        ) : (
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
                  {authenticated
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

            <p className="mt-2 text-sm text-slate-600">
              {authenticated
                ? paidBalance > 0
                  ? `You currently have ${paidBalance} credit${paidBalance === 1 ? "" : "s"} remaining.`
                  : "Every train search across alternate dates and stations takes live upstream calls."
                : `Pay with your mobile number. Sign in later with that same mobile or email — no OTP needed.`}
            </p>
            <p className="mt-2 text-sm font-medium text-slate-800">
              {refreshNote}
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
                {authenticated && <CreditSignInHelp />}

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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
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
                {!authenticated && <CreditSignInHelp className="text-center" />}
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
