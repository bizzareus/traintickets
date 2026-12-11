"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Coins, Plus, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { ContactSignInDialog } from "@/components/search-credits/ContactSignInDialog";
import { useSearchCreditsSession } from "@/components/search-credits/SearchCreditsSessionProvider";
import type { HomeChromeCopy } from "@/lib/home/home-landing-types";

type BadgeTone = {
  pill: string;
  iconWrap: string;
  count: string;
  unit: string;
};

function getDesktopTone(
  paidBalance: number | null,
  isWalletPage: boolean,
): BadgeTone {
  if (isWalletPage) {
    return {
      pill: "border-blue-600 bg-blue-600 text-white shadow-sm",
      iconWrap: "bg-white/20 text-white",
      count: "text-white",
      unit: "text-blue-100",
    };
  }
  if (paidBalance === 0) {
    return {
      pill: "border-blue-200 bg-blue-50/80 shadow-sm hover:border-blue-300 hover:bg-blue-100/70",
      iconWrap: "bg-blue-100 text-blue-700 ring-1 ring-blue-200/80",
      count: "text-blue-950",
      unit: "text-blue-700",
    };
  }
  if (paidBalance != null && paidBalance <= 5) {
    return {
      pill: "border-amber-200 bg-amber-50/90 shadow-sm hover:border-amber-300 hover:bg-amber-100/70",
      iconWrap: "bg-amber-200/80 text-amber-800 ring-1 ring-amber-300/70",
      count: "text-amber-950",
      unit: "text-amber-800",
    };
  }
  return {
    pill: "border-slate-200/90 bg-white shadow-sm hover:border-blue-300 hover:bg-slate-50",
    iconWrap:
      "bg-gradient-to-b from-amber-50 to-amber-100/90 text-amber-600 ring-1 ring-amber-300/70",
    count: "text-slate-900",
    unit: "text-slate-500",
  };
}

function CreditsSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white py-1 pl-1.5 pr-2.5 text-xs shadow-sm",
        className,
      )}
      aria-busy="true"
      aria-label="Loading search credits"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200/80"
      >
        <Coins className="h-3 w-3" strokeWidth={2.25} />
      </span>
      <span
        aria-hidden="true"
        className="h-3.5 w-14 animate-pulse rounded-full bg-slate-200"
      />
    </span>
  );
}

/**
 * Compact Search Credits status in the header / mobile menu.
 * Reads cached session state — does not refetch on every navigation.
 */
export function HeaderCreditsBadge({
  variant = "desktop",
  onNavigate,
  chrome,
}: {
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
  chrome?: HomeChromeCopy;
}) {
  const signIn = chrome?.signIn ?? "Sign in";
  const wallet = chrome?.wallet ?? "Wallet";
  const credits = chrome?.credits ?? "credits";
  const credit = chrome?.credit ?? "credit";
  const topUp = chrome?.topUp ?? "Top up";
  const searchCredits = chrome?.searchCredits ?? "Search Credits";
  const pathname = usePathname();
  const { booting, signedIn, balance, balanceFailed } =
    useSearchCreditsSession();
  const [signInOpen, setSignInOpen] = useState(false);

  const isWalletPage = pathname === "/search-credits";
  const paidBalance = balance?.paidBalance ?? null;
  const unitLabel = paidBalance === 1 ? credit : credits;
  const creditsText =
    paidBalance != null ? `${paidBalance} ${unitLabel}` : credits;

  if (variant === "mobile") {
    if (booting) {
      return (
        <div className="mt-1 border-t border-slate-100 px-4 py-2.5 pt-1">
          <CreditsSkeleton className="border-0 bg-transparent py-1 pl-0 shadow-none" />
        </div>
      );
    }
    if (signedIn) {
      return (
        <div className="mt-1 border-t border-slate-100 pt-1">
          <Link
            href="/search-credits"
            aria-current={isWalletPage ? "page" : undefined}
            onClick={onNavigate}
            className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200/80"
              >
                <Coins className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <span>{wallet}</span>
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums",
                paidBalance === 0
                  ? "border-blue-200 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-slate-50 text-slate-800",
              )}
            >
              {creditsText}
            </span>
          </Link>
        </div>
      );
    }
    return (
      <div className="mt-1 border-t border-slate-100 pt-1">
        <button
          type="button"
          onClick={() => setSignInOpen(true)}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50/70"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200/80"
          >
            <User className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <span>{signIn}</span>
        </button>
        <ContactSignInDialog
          open={signInOpen}
          onClose={() => setSignInOpen(false)}
          source="header_mobile"
        />
      </div>
    );
  }

  if (booting) {
    return <CreditsSkeleton />;
  }

  if (signedIn) {
    const tone = getDesktopTone(paidBalance, isWalletPage);
    const title =
      paidBalance === 0
        ? topUp
        : paidBalance != null
          ? `${paidBalance} ${unitLabel}`
          : wallet;

    return (
      <Link
        href="/search-credits"
        aria-current={isWalletPage ? "page" : undefined}
        title={title}
        className={cn(
          "group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pl-1.5 pr-2.5 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40",
          tone.pill,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-transform duration-150 group-hover:scale-105",
            tone.iconWrap,
          )}
        >
          <Coins className="h-3 w-3" strokeWidth={2.25} />
        </span>

        {paidBalance != null ? (
          <span className="inline-flex items-baseline">
            <span
              className={cn(
                "font-bold tabular-nums tracking-tight",
                tone.count,
              )}
            >
              {paidBalance}
            </span>{" "}
            <span className={cn("ml-1 font-medium", tone.unit)}>
              {unitLabel}
            </span>
          </span>
        ) : balanceFailed ? (
          <span className={cn("font-semibold", tone.count)}>{credits}</span>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="h-3.5 w-14 animate-pulse rounded-full bg-slate-200"
            />
            <span className="sr-only">{searchCredits}</span>
          </>
        )}

        {paidBalance === 0 && !isWalletPage && (
          <span
            aria-hidden="true"
            className="ml-0.5 hidden items-center gap-0.5 rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white transition-colors group-hover:bg-blue-700 sm:inline-flex"
          >
            <Plus className="h-2.5 w-2.5" strokeWidth={2.75} />
            {topUp}
          </span>
        )}

        {paidBalance != null && paidBalance > 0 && !isWalletPage && (
          <ChevronRight
            aria-hidden="true"
            className="h-3.5 w-3.5 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-blue-600"
          />
        )}
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setSignInOpen(true)}
        title={signIn}
        className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-800 shadow-sm transition-all duration-150 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200/80 transition-transform duration-150 group-hover:scale-105 group-hover:bg-blue-100"
        >
          <User className="h-3 w-3" strokeWidth={2.25} />
        </span>
        <span>{signIn}</span>
      </button>
      <ContactSignInDialog
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        source="header_desktop"
      />
    </>
  );
}
