"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  mergeWalletActivity,
  type SearchCreditsHistoryResponse,
} from "@/lib/search-credits";

type ActivityFilter = "all" | "purchases" | "searches";

const INITIAL_VISIBLE_COUNT = 8;

const FILTER_OPTIONS: ReadonlyArray<{ key: ActivityFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "purchases", label: "Purchases" },
  { key: "searches", label: "Searches" },
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
    case "SUCCESS":
    case "SETTLED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "FAILED":
    case "EXPIRED":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-800";
  }
}

function formatActivityDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

type WalletActivityCardProps = {
  history: SearchCreditsHistoryResponse | null;
  loading: boolean;
  verifyingRef: string | null;
  onVerifyPurchase: (purchaseRef: string) => void;
};

/** Right-column recent activity feed merging purchases and credit searches. */
export function WalletActivityCard({
  history,
  loading,
  verifyingRef,
  onVerifyPurchase,
}: WalletActivityCardProps) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [expanded, setExpanded] = useState(false);

  const allItems = useMemo(
    () =>
      history ? mergeWalletActivity(history.purchases, history.searches) : [],
    [history],
  );

  const filteredItems = useMemo(() => {
    if (filter === "purchases") {
      return allItems.filter((item) => item.kind === "purchase");
    }
    if (filter === "searches") {
      return allItems.filter((item) => item.kind === "search");
    }
    return allItems;
  }, [allItems, filter]);

  const visibleItems = expanded
    ? filteredItems
    : filteredItems.slice(0, INITIAL_VISIBLE_COUNT);
  const hasMore = filteredItems.length > INITIAL_VISIBLE_COUNT;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Recent Activity
        </h2>
        {allItems.length > 0 ? (
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={filter === option.key}
                onClick={() => {
                  setFilter(option.key);
                  setExpanded(false);
                }}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40",
                  filter === option.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs text-slate-500">
            Purchases &amp; searches
          </span>
        )}
      </div>

      {loading && !history ? (
        <div
          aria-busy="true"
          aria-label="Loading recent activity"
          className="space-y-3"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="space-y-1.5">
                <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500">
          {filter === "purchases"
            ? "No credit packs purchased yet."
            : filter === "searches"
              ? "No search history on this account yet."
              : "No purchases or searches on this account yet."}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              if (item.kind === "purchase") {
                const { purchase } = item;
                const isPending = purchase.status === "PENDING";
                const isPaid = purchase.status === "PAID";
                return (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {purchase.creditQuantity} Credits Pack &middot; ₹
                          {purchase.amount}
                        </p>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            statusBadgeClass(purchase.status),
                          )}
                        >
                          {purchase.status}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {formatActivityDate(purchase.createdAt)} &middot;{" "}
                        <span className="font-mono text-[11px]">
                          {purchase.purchaseRef}
                        </span>
                      </p>
                    </div>

                    <div className="shrink-0 pt-0.5 text-right">
                      {isPaid ? (
                        <span className="text-xs font-semibold tabular-nums text-emerald-600">
                          +{purchase.creditQuantity} credits
                        </span>
                      ) : isPending ? (
                        <button
                          type="button"
                          onClick={() => onVerifyPurchase(purchase.purchaseRef)}
                          disabled={verifyingRef === purchase.purchaseRef}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-50"
                        >
                          {verifyingRef === purchase.purchaseRef
                            ? "Checking…"
                            : "Verify payment"}
                        </button>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">
                          0 credits
                        </span>
                      )}
                    </div>
                  </li>
                );
              }

              const { search } = item;
              const isPaidDebit =
                search.source === "PAID" && search.debitStatus === "SETTLED";
              const sourceLabel =
                search.source === "PAID" ? "Paid credit" : "Free search";
              return (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {search.trainNumber} · {search.fromStation}→
                        {search.toStation}
                      </p>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          statusBadgeClass(search.outcome),
                        )}
                      >
                        {search.outcome}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {formatActivityDate(search.createdAt)} &middot;{" "}
                      {search.journeyDate} &middot; {sourceLabel}
                    </p>
                  </div>

                  <div className="shrink-0 pt-0.5 text-right">
                    {isPaidDebit ? (
                      <span className="text-xs font-semibold tabular-nums text-slate-900">
                        -1 credit
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">
                        0 credits
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {hasMore && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="mt-4 w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              {expanded ? "Show fewer" : `Show all (${filteredItems.length})`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
