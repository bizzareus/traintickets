"use client";

import { cn } from "@/lib/utils";
import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";

/** PostHog pack offer. Hidden when there is no bonus on top of the base credits. */
export function CreditBonusOffer({ className = "" }: { className?: string }) {
  const { price, credits, bonus, reason } = useSearchCreditBonus();
  if (bonus < 1) return null;
  const total = credits + bonus;
  const label = reason.trim() || "Limited offer";

  return (
    <section
      aria-label={label}
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 text-white shadow-sm",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/15"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-10 -left-6 h-24 w-24 rounded-full bg-white/10"
      />
      <div className="relative px-4 py-3">
        <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em]">
          <span className="rounded-full bg-white px-1.5 py-0.5 text-blue-700">
            Sale
          </span>
          <span className="truncate text-white/95">{label}</span>
        </p>
        <p className="mt-1.5 text-xl font-black leading-none tracking-tight">
          <span className="mr-1.5 text-sm font-bold text-white/70 line-through">
            {credits}
          </span>
          {total} credits
          <span className="ml-1.5 text-sm font-bold text-white/95">
            for ₹{price}
          </span>
        </p>
        <p className="mt-1.5 text-xs font-medium text-white/95">
          {credits} in the pack + {bonus} bonus free
        </p>
      </div>
    </section>
  );
}
