"use client";

import { ArrowRight, Check, Info, Sparkles, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SearchCreditOffer } from "@/lib/search-credits";

const COL_SPAN_CLASSES = [
  "",
  "col-span-1",
  "col-span-2",
  "col-span-3",
  "col-span-4",
  "col-span-5",
  "col-span-6",
  "col-span-7",
  "col-span-8",
  "col-span-9",
  "col-span-10",
  "col-span-11",
] as const;

const GUARANTEES = [
  "1 credit = 1 confirmed-seat alternate search",
  "Failed searches are never deducted",
  "Credits never expire",
] as const;

type WalletOfferCardProps = {
  offer: SearchCreditOffer;
  onBuyClick: () => void;
};

/** Left-column pack card showcasing live bonus offer or standard credits pack. */
export function WalletOfferCard({ offer, onBuyClick }: WalletOfferCardProps) {
  const { price, credits, bonus, reason } = offer;
  const hasBonus = bonus > 0;
  const totalCredits = credits + bonus;
  const extraPercent = hasBonus ? Math.round((bonus / credits) * 100) : 0;
  const extraLabel = extraPercent >= 1 ? `${extraPercent}% Extra` : "Bonus";
  const paidSpan = hasBonus
    ? Math.min(11, Math.max(1, Math.round((credits / totalCredits) * 12)))
    : 12;
  const bonusSpan = 12 - paidSpan;
  const offerLabel = reason.trim() || "Limited-Time Bonus";

  return (
    <section
      aria-label={hasBonus ? offerLabel : "Standard Credits Pack"}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      {hasBonus && (
        <div className="flex items-center justify-between gap-2 bg-slate-900 px-6 py-2.5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              {offerLabel} &middot;{" "}
              {extraPercent >= 1
                ? `${extraPercent}% Extra Credits`
                : `+${bonus} Bonus Credits`}
            </span>
          </div>
          <Zap
            aria-hidden="true"
            className="hidden h-3.5 w-3.5 shrink-0 text-amber-400 sm:block"
          />
        </div>
      )}

      <div className="p-6 sm:p-8">
        {hasBonus ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-sm">
                {extraLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <Sparkles aria-hidden="true" className="h-3 w-3" />+{bonus}{" "}
                Bonus Credits
              </span>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Value Pack
            </span>
          </div>
        ) : (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Standard Pack
            </span>
            <span className="inline-flex items-center rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              Never expires
            </span>
          </div>
        )}

        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-baseline gap-2.5">
              {hasBonus && (
                <span className="text-2xl font-medium tabular-nums text-slate-300 line-through decoration-slate-300 sm:text-3xl">
                  {credits}
                </span>
              )}
              <h2 className="text-4xl font-bold tabular-nums leading-none tracking-tight text-slate-900 sm:text-[42px]">
                {totalCredits} Credits
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {hasBonus
                ? `${credits} paid credits + ${bonus} bonus credits free`
                : "Standard search credits pack"}
            </p>
          </div>

          <div className="sm:text-right">
            <div className="text-3xl font-bold tabular-nums leading-none tracking-tight text-slate-900 sm:text-[34px]">
              ₹{price}
            </div>
          </div>
        </div>

        {hasBonus && (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between text-xs font-medium">
              <span className="text-slate-600">{credits} paid credits</span>
              <span className="font-semibold text-emerald-600">
                +{bonus} free bonus credits
              </span>
            </div>
            <div
              aria-hidden="true"
              className="grid h-2.5 w-full grid-cols-12 gap-0.5 overflow-hidden rounded-full border border-slate-200/70 bg-slate-100 p-0.5"
            >
              <div
                className={cn(
                  "h-full rounded-l-full bg-blue-600/85",
                  COL_SPAN_CLASSES[paidSpan],
                )}
              />
              <div
                className={cn(
                  "h-full rounded-r-full bg-emerald-600",
                  COL_SPAN_CLASSES[bonusSpan],
                )}
              />
            </div>
          </div>
        )}

        <hr className="my-6 border-slate-100" />

        <ul className="mb-6 space-y-3">
          {GUARANTEES.map((line) => (
            <li
              key={line}
              className="flex items-start gap-3 text-sm text-slate-700"
            >
              <Check
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {hasBonus && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-900 sm:text-[13px]">
            <Info
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            />
            <p>
              <span className="font-semibold">Bonus active:</span> Get {bonus}{" "}
              extra credits free ({credits} base + {bonus} bonus) with this{" "}
              {totalCredits}-credit pack.
            </p>
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={onBuyClick}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2 sm:text-[15px]"
          >
            <span>
              {hasBonus
                ? `Claim ${totalCredits} Credits · ₹${price}`
                : `Buy ${totalCredits} Credits · ₹${price}`}
            </span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
          <p className="mt-3 text-center text-xs text-slate-500">
            Instant top-up &middot; UPI, Cards &amp; Netbanking
          </p>
        </div>
      </div>
    </section>
  );
}
