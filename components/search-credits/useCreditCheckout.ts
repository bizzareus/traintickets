"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { readPosthogFlagIdentity } from "@/lib/analytics/posthog-client";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { getApiErrorMessage } from "@/lib/api";
import {
  CREDIT_PACK_DISCOUNT_PERCENT,
  createCreditPurchase,
  fetchPurchaseStatus,
  notifySearchCreditsUpdated,
  saveGuestCreditToken,
  saveLastReturnToUrl,
  savePendingCreditResume,
  verifyPurchase,
  type CreditBalance,
  type PendingCreditResumeInput,
} from "@/lib/search-credits";
import { isValidEmail } from "@/lib/validation";

export type CreditCheckoutPhase =
  "info" | "paying" | "verifying" | "done" | "account" | "error";

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120_000;

export type UseCreditCheckoutArgs = {
  balance: CreditBalance | null;
  pendingResume?: PendingCreditResumeInput | null;
  currentReturnTo: string;
  effectiveEmail: string;
  effectiveMobile: string;
  packPrice: number;
  originalPrice?: number;
  packCredits: number;
  pricingVariant: string | null;
  paywallVariant?: string | null;
  exitDiscount?: boolean;
  onUnlocked: () => void;
};

/**
 * Shared credit-pack checkout, Muzobox verification polling, and completion state
 * used by both the main paywall and the 20% off exit-offer popup.
 */
export function useCreditCheckout({
  balance,
  pendingResume,
  currentReturnTo,
  effectiveEmail,
  effectiveMobile,
  packPrice,
  originalPrice,
  packCredits,
  pricingVariant,
  paywallVariant,
  exitDiscount = false,
  onUnlocked,
}: UseCreditCheckoutArgs) {
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const needsSignInRef = useRef(false);
  const attemptIdRef = useRef(0);
  const inFlightRef = useRef(false);

  const [phase, setPhase] = useState<CreditCheckoutPhase>("info");
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [purchaseRef, setPurchaseRef] = useState<string | null>(null);
  const [chargedAmount, setChargedAmount] = useState<number | null>(null);
  const [chargedCredits, setChargedCredits] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      attemptIdRef.current += 1;
      inFlightRef.current = false;
      stopPolling();
    },
    [stopPolling],
  );

  const reset = useCallback(() => {
    attemptIdRef.current += 1;
    inFlightRef.current = false;
    stopPolling();
    setPhase("info");
    setPayUrl(null);
    setPurchaseRef(null);
    setChargedAmount(null);
    setChargedCredits(null);
    setError(null);
  }, [stopPolling]);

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
    const attempt = attemptIdRef.current;
    setError(null);
    try {
      const status = await verifyPurchase(purchaseRef);
      if (attemptIdRef.current !== attempt) return;
      if (status.status === "PAID") {
        finishPaidPurchase();
      } else if (status.status === "FAILED") {
        stopPolling();
        setPhase("error");
        setError("Payment was not completed. Please start a new checkout.");
      }
    } catch (err) {
      if (attemptIdRef.current !== attempt) return;
      setError(getApiErrorMessage(err, "Could not check payment status."));
    }
  }, [finishPaidPurchase, purchaseRef, stopPolling]);

  const startPurchase = useCallback(
    async (opts?: { autoStarted?: boolean }) => {
      if (inFlightRef.current) return;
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

      const attempt = ++attemptIdRef.current;
      inFlightRef.current = true;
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
          authenticated: signedIn,
          pricing_variant: pricingVariant,
          paywall_variant: paywallVariant,
          auto_started: opts?.autoStarted === true,
          ...(exitDiscount
            ? {
                exit_offer: true,
                discount_percent: CREDIT_PACK_DISCOUNT_PERCENT,
                original_amount: originalPrice ?? packPrice,
              }
            : {}),
        },
      });

      try {
        const flagIdentity = readPosthogFlagIdentity();
        const purchase = await createCreditPurchase({
          ...(effectiveEmail ? { contactEmail: effectiveEmail } : {}),
          ...(effectiveMobile ? { contactMobile: effectiveMobile } : {}),
          ...flagIdentity,
          ...(exitDiscount ? { exitDiscount: true } : {}),
        });
        if (attemptIdRef.current !== attempt) return;
        if (purchase.guestToken) saveGuestCreditToken(purchase.guestToken);
        needsSignInRef.current = purchase.needsSignIn === true;
        setPurchaseRef(purchase.purchaseRef);
        setPayUrl(purchase.payUrl);
        setChargedAmount(purchase.amount);
        setChargedCredits(purchase.credits);
        setPhase("verifying");
        pollUntilPaid(purchase.purchaseRef);
      } catch (err) {
        if (attemptIdRef.current !== attempt) return;
        setPhase("error");
        setError(getApiErrorMessage(err, "Could not start checkout."));
      } finally {
        if (attemptIdRef.current === attempt) {
          inFlightRef.current = false;
        }
      }
    },
    [
      balance?.authenticated,
      currentReturnTo,
      effectiveEmail,
      effectiveMobile,
      exitDiscount,
      originalPrice,
      packCredits,
      packPrice,
      paywallVariant,
      pendingResume,
      pollUntilPaid,
      pricingVariant,
    ],
  );

  return {
    phase,
    payUrl,
    chargedAmount,
    chargedCredits,
    error,
    startPurchase,
    handleManualVerify,
    reset,
  };
}

/** Progressive enhancement fallback for Safari where `<dialog closedby="any">` is unsupported. */
export function useDialogBackdropDismiss(
  dialogRef: RefObject<HTMLDialogElement | null>,
): void {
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
  }, [dialogRef]);
}
