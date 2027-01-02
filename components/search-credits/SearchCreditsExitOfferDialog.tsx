"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  CreditCheckoutContactFields,
  CreditCheckoutFrame,
  CreditPaymentReceivedNotice,
} from "@/components/search-credits/CreditCheckoutParts";
import {
  useCreditCheckout,
  useDialogBackdropDismiss,
} from "@/components/search-credits/useCreditCheckout";
import {
  CREDIT_PACK_DISCOUNT_PERCENT,
  type CreditBalance,
  type PendingCreditResumeInput,
} from "@/lib/search-credits";
import { cn } from "@/lib/utils";

export type SearchCreditsExitOfferDialogProps = {
  open: boolean;
  balance: CreditBalance | null;
  pendingResume?: PendingCreditResumeInput | null;
  source?: string;
  currentReturnTo: string;
  originalPrice: number;
  discountedPrice: number;
  packCredits: number;
  pricingVariant: string | null;
  paywallVariant?: string | null;
  mobile: string;
  email: string;
  effectiveMobile: string;
  effectiveEmail: string;
  hasSavedContact: boolean;
  onMobileChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onOpenSignIn: () => void;
  onDismiss: () => void;
  onUnlocked: () => void;
};

/**
 * One-time 20% off exit-offer popup triggered automatically when a visitor
 * closes the main paywall after viewing it (`search_credits_paywall_viewed`).
 * Dismissing this popup forfeits the offer.
 */
export function SearchCreditsExitOfferDialog({
  open,
  balance,
  pendingResume,
  source,
  currentReturnTo,
  originalPrice,
  discountedPrice,
  packCredits,
  pricingVariant,
  paywallVariant,
  mobile,
  email,
  effectiveMobile,
  effectiveEmail,
  hasSavedContact,
  onMobileChange,
  onEmailChange,
  onOpenSignIn,
  onDismiss,
  onUnlocked,
}: SearchCreditsExitOfferDialogProps) {
  const titleId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const trackedRef = useRef(false);
  const closingRef = useRef(false);
  const unlockedRef = useRef(false);

  const handleUnlocked = useCallback(() => {
    unlockedRef.current = true;
    onUnlocked();
  }, [onUnlocked]);

  const {
    phase,
    payUrl,
    chargedAmount,
    chargedCredits,
    error,
    startPurchase,
    handleManualVerify,
    reset: resetCheckout,
  } = useCreditCheckout({
    balance,
    pendingResume,
    currentReturnTo,
    effectiveEmail,
    effectiveMobile,
    packPrice: discountedPrice,
    originalPrice,
    packCredits,
    pricingVariant,
    paywallVariant,
    exitDiscount: true,
    onUnlocked: handleUnlocked,
  });

  useDialogBackdropDismiss(dialogRef);

  const authenticated = balance?.authenticated ?? false;
  const savings = Math.max(0, originalPrice - discountedPrice);
  const checkoutOpen = phase === "verifying" && Boolean(payUrl);

  const handleDismiss = useCallback(() => {
    if (!open || closingRef.current || unlockedRef.current) return;
    closingRef.current = true;
    if (phase !== "done" && phase !== "account") {
      trackAnalyticsEvent({
        name: "search_credits_exit_offer_dismissed",
        properties: {
          source,
          original_amount: originalPrice,
          discounted_amount: discountedPrice,
          discount_percent: CREDIT_PACK_DISCOUNT_PERCENT,
          credits: packCredits,
          authenticated,
          pricing_variant: pricingVariant,
        },
      });
    }
    resetCheckout();
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
    onDismiss();
  }, [
    authenticated,
    discountedPrice,
    onDismiss,
    open,
    originalPrice,
    packCredits,
    phase,
    pricingVariant,
    resetCheckout,
    source,
  ]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      closingRef.current = false;
      unlockedRef.current = false;
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore if unmounted or test DOM stub lacks showModal */
        }
      }
      if (!trackedRef.current) {
        trackedRef.current = true;
        trackAnalyticsEvent({
          name: "search_credits_exit_offer_viewed",
          properties: {
            source,
            train_number:
              pendingResume && "trainNumber" in pendingResume
                ? pendingResume.trainNumber
                : undefined,
            original_amount: originalPrice,
            discounted_amount: discountedPrice,
            discount_percent: CREDIT_PACK_DISCOUNT_PERCENT,
            credits: packCredits,
            authenticated,
            pricing_variant: pricingVariant,
          },
        });
      }
      return;
    }

    trackedRef.current = false;
    closingRef.current = false;
    if (dialog.open) {
      dialog.close();
    }
    const timer = setTimeout(() => resetCheckout(), 0);
    return () => clearTimeout(timer);
  }, [
    authenticated,
    discountedPrice,
    open,
    originalPrice,
    packCredits,
    pendingResume,
    pricingVariant,
    resetCheckout,
    source,
  ]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleDismiss}
      className={cn(
        "backdrop:backdrop-blur-xs m-auto max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl border border-amber-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50",
        checkoutOpen
          ? "w-[min(100vw-0.5rem,28rem)]"
          : "w-[min(100vw-1.5rem,28rem)]",
      )}
    >
      {!open ? null : checkoutOpen && payUrl ? (
        <CreditCheckoutFrame
          titleId={titleId}
          title={`Pay ₹${chargedAmount ?? discountedPrice} for ${chargedCredits ?? packCredits} credits (${CREDIT_PACK_DISCOUNT_PERCENT}% off)`}
          closeLabel="Close 20% off offer modal"
          payUrl={payUrl}
          onClose={handleDismiss}
          onPaymentComplete={() => void handleManualVerify()}
        />
      ) : (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-900">
                One-time offer · {CREDIT_PACK_DISCOUNT_PERCENT}% off
              </span>
              <h2
                id={titleId}
                className="mt-2 text-lg font-bold text-slate-900"
              >
                Wait — get {CREDIT_PACK_DISCOUNT_PERCENT}% off before you go
              </h2>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close 20% off offer modal"
              className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          </div>

          <p className="mt-2 text-sm text-slate-600">
            Pay now or lose this offer. Once you close this popup, the{" "}
            {CREDIT_PACK_DISCOUNT_PERCENT}% discount expires and the price goes
            back to ₹{originalPrice}.
          </p>

          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                {packCredits} Search Credits Pack
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-medium text-slate-400 line-through">
                  ₹{originalPrice}
                </span>
                <span className="text-2xl font-extrabold text-emerald-700">
                  ₹{discountedPrice}
                </span>
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                1 credit = 1 train search. Credits never expire.
              </span>
              {savings > 0 && (
                <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 font-semibold text-white">
                  Save ₹{savings}
                </span>
              )}
            </div>
          </div>

          {phase === "account" ? (
            <CreditPaymentReceivedNotice
              contactLabel={effectiveMobile || effectiveEmail}
              onOpenSignIn={onOpenSignIn}
            />
          ) : (
            <div className="mt-5 space-y-4">
              <CreditCheckoutContactFields
                mobile={mobile}
                email={email}
                onMobileChange={onMobileChange}
                onEmailChange={onEmailChange}
                authenticated={authenticated}
                hasSavedContact={hasSavedContact}
                hasError={Boolean(error)}
                missingContact={!effectiveMobile && !effectiveEmail}
                errorId={errorId}
                focusTone="emerald"
              />

              <button
                type="button"
                onClick={() => void startPurchase()}
                disabled={phase === "paying"}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {phase === "paying"
                  ? "Starting checkout…"
                  : `Pay ₹${discountedPrice} now & save ${CREDIT_PACK_DISCOUNT_PERCENT}%`}
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                className="block w-full rounded-lg py-1.5 text-center text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                No thanks, lose this {CREDIT_PACK_DISCOUNT_PERCENT}% off offer
              </button>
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
        </div>
      )}
    </dialog>
  );
}
