"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  notifySearchCreditsUpdated,
  peekLastReturnToUrl,
  verifyPurchase,
  type PurchaseStatus,
} from "@/lib/search-credits";

const noopSubscribe = () => () => {};

/**
 * Shown on the Muzobox `redirectUrl` after off-site UPI/card payment.
 * Polls `/verify` so credits appear immediately even before webhook retries.
 */
export function PaymentCompleteClient({
  purchaseRef,
}: {
  purchaseRef: string;
}) {
  const [status, setStatus] = useState<PurchaseStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const savedReturnHref = useSyncExternalStore(
    noopSubscribe,
    peekLastReturnToUrl,
    () => null,
  );
  const returnHref = savedReturnHref ?? "/";
  const trackedRef = useRef(false);

  useEffect(() => {
    if (!purchaseRef) return;
    let active = true;
    const check = async () => {
      try {
        // Explicit verify triggers server-to-server confirmation while pending.
        const next = await verifyPurchase(purchaseRef);
        if (!active) return;
        setStatus(next);
        setError(null);
        if (next.status === "PAID" && !trackedRef.current) {
          trackedRef.current = true;
          trackAnalyticsEvent({
            name: "search_credits_checkout_completed",
            properties: {
              revenue: CREDIT_PACK_PRICE_INR,
              purchase_ref: next.purchaseRef,
              credits: next.credits,
              verification_source: "payment_complete_page",
            },
          });
          notifySearchCreditsUpdated();
        }
        if (next.status !== "PENDING") clearInterval(timer);
      } catch {
        if (active) setError("Could not check your payment yet. Retrying…");
      }
    };
    const timer = setInterval(() => void check(), 3000);
    void check();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [purchaseRef]);

  const paid = status?.status === "PAID";
  const failed = status?.status === "FAILED";
  const hasSavedRouteReturn = returnHref !== "/";

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center gap-4 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold text-slate-900">
        {!purchaseRef
          ? "Missing purchase reference"
          : paid
            ? "Credits added"
            : failed
              ? "Payment failed"
              : "Confirming your payment"}
      </h1>
      {purchaseRef && (
        <p className="text-sm text-slate-600">Purchase Ref: {purchaseRef}</p>
      )}
      <p role="status" className="text-sm text-slate-600">
        {paid
          ? `${status?.credits ?? CREDIT_PACK_QUANTITY} search credits are now on your account${
              status?.bonusCredits
                ? `, including ${status.bonusCredits} bonus credits${status.bonusReason ? ` (${status.bonusReason})` : ""}`
                : ""
            }${status?.balance != null ? ` (${status.balance} available)` : ""}. We emailed your receipt. Credits never expire.`
          : failed
            ? "No credits were added. Return to LastBerth to try again."
            : (error ?? "Waiting for confirmation from the payment provider…")}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link
          href={returnHref}
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {hasSavedRouteReturn
            ? "Back to your train search"
            : "Return to LastBerth"}
        </Link>
        <Link
          href="/search-credits"
          className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          View wallet &amp; history
        </Link>
      </div>
    </main>
  );
}
