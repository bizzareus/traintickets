"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MuzoboxPaymentFrame } from "@/components/payments/MuzoboxPaymentFrame";
import {
  fetchCreditCheckout,
  notifySearchCreditsUpdated,
  type CreditCheckout,
} from "@/lib/search-credits";

export function CreditCheckoutClient({
  purchaseRef,
  token,
}: {
  purchaseRef: string;
  token: string;
}) {
  const [checkout, setCheckout] = useState<CreditCheckout | null>(null);
  const [error, setError] = useState<string | null>(
    purchaseRef && token ? null : "This payment link is invalid.",
  );

  const load = useCallback(async () => {
    try {
      const next = await fetchCreditCheckout(purchaseRef, token);
      setCheckout(next);
      setError(null);
      if (next.status === "PAID") notifySearchCreditsUpdated();
      return next.status;
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status === 401 || status === 404) {
        setCheckout(null);
        setError("This payment link is invalid.");
        return "FAILED" as const;
      }
      setError("Could not open the payment page yet. Retrying…");
      return "PENDING" as const;
    }
  }, [purchaseRef, token]);

  useEffect(() => {
    if (!purchaseRef || !token) return;
    let active = true;
    const tick = async () => {
      const status = await load();
      if (active && status !== "PENDING") clearInterval(timer);
    };
    const timer = setInterval(() => void tick(), 3000);
    void tick();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [load, purchaseRef, token]);

  const paid = checkout?.status === "PAID";
  const failed = checkout?.status === "FAILED";
  const showFrame = checkout?.status === "PENDING" && Boolean(checkout.payUrl);
  const retrying = error?.includes("Retrying") ?? false;

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
          LastBerth
        </p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">
          {paid
            ? "Credits added"
            : failed
              ? "Payment failed"
              : checkout
                ? `Pay ₹${checkout.amount} for ${checkout.credits} search credits`
                : "Complete your payment"}
        </h1>
        {checkout && !paid && !failed && (
          <p className="mt-1 text-sm text-slate-600">
            Secure checkout for purchase {checkout.purchaseRef}.
          </p>
        )}
      </div>

      {showFrame && checkout?.payUrl ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <MuzoboxPaymentFrame
            payUrl={checkout.payUrl}
            onPaymentComplete={() => void load()}
            fillPopup
          />
        </div>
      ) : (
        <p role="status" className="text-sm text-slate-600">
          {paid
            ? `${checkout?.credits} search credits are now on your account${
                checkout?.balance != null
                  ? ` (${checkout.balance} available)`
                  : ""
              }. We emailed your receipt.`
            : failed
              ? "No credits were added. Return to LastBerth to try again."
              : (error ?? "Opening your secure payment page…")}
        </p>
      )}

      {error && showFrame && (
        <p role="status" className="text-sm text-slate-500">
          {error}
        </p>
      )}

      {(paid || failed || (error && !retrying)) && !showFrame && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/"
            className="rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-blue-700"
          >
            Return to LastBerth
          </Link>
          <Link
            href="/search-credits"
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View wallet
          </Link>
        </div>
      )}
    </main>
  );
}
