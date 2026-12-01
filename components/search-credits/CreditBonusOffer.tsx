"use client";

import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";

/** PostHog pack offer. Hidden when there is no bonus on top of the base credits. */
export function CreditBonusOffer({ className = "" }: { className?: string }) {
  const { price, credits, bonus, reason } = useSearchCreditBonus();
  if (bonus < 1) return null;
  const total = credits + bonus;
  return (
    <div
      className={`rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 ${className}`}
    >
      <p className="text-sm font-semibold text-emerald-900">
        {reason || "Bonus credits"}
      </p>
      <p className="mt-1 text-xs leading-5 text-emerald-800">
        Pay ₹{price} for {credits} search credits and get {bonus} bonus
        {reason ? ` from the ${reason}` : ""}. {total} credits in total.
      </p>
    </div>
  );
}
