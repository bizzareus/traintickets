"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Coins, Plus, User } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SEARCH_CREDITS_UPDATED_EVENT,
  buildAuthLoginUrl,
  buildAuthLogoutUrl,
  fetchAuth0ProfileState,
  fetchCreditBalance,
  type Auth0ProfileSummary,
  type CreditBalance,
} from "@/lib/search-credits";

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

/**
 * Compact Auth0 / Search Credits status indicator rendered in the site header
 * and mobile menu. Only hits `/api/search-credits/balance` when an Auth0
 * session is present so unauthenticated browsing never triggers extra backend traffic.
 */
export function HeaderCreditsBadge({
  variant = "desktop",
  onNavigate,
}: {
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [authConfigured, setAuthConfigured] = useState(false);
  const [profile, setProfile] = useState<Auth0ProfileSummary | null>(null);
  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [balanceFailed, setBalanceFailed] = useState(false);
  const [returnTo, setReturnTo] = useState(pathname ?? "/");

  useEffect(() => {
    let active = true;
    const pull = () => {
      void fetchAuth0ProfileState().then(async (state) => {
        if (!active) return;
        const currentHref =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : (pathname ?? "/");
        setReturnTo(currentHref);
        setAuthConfigured(state.authConfigured);
        setProfile(state.profile);
        if (!state.profile) {
          setBalance(null);
          setBalanceFailed(false);
          return;
        }
        try {
          const next = await fetchCreditBalance();
          if (!active) return;
          setBalance(next);
          setBalanceFailed(false);
        } catch {
          if (!active) return;
          setBalance(null);
          setBalanceFailed(true);
        }
      });
    };
    pull();
    window.addEventListener(SEARCH_CREDITS_UPDATED_EVENT, pull);
    return () => {
      active = false;
      window.removeEventListener(SEARCH_CREDITS_UPDATED_EVENT, pull);
    };
  }, [pathname]);

  if (!authConfigured && !profile) return null;

  const isWalletPage = pathname === "/search-credits";
  const paidBalance = balance?.paidBalance ?? null;
  const unitLabel = paidBalance === 1 ? "credit" : "credits";
  const creditsText =
    paidBalance != null ? `${paidBalance} ${unitLabel}` : "Credits";

  if (variant === "mobile") {
    if (profile) {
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
              <span>Wallet</span>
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
          <a
            href={buildAuthLogoutUrl()}
            onClick={onNavigate}
            className="block px-4 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700"
          >
            Sign out
          </a>
        </div>
      );
    }
    return (
      <div className="mt-1 border-t border-slate-100 pt-1">
        <a
          href={buildAuthLoginUrl(returnTo)}
          onClick={onNavigate}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50/70"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200/80"
          >
            <User className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <span>Sign in</span>
        </a>
      </div>
    );
  }

  if (profile) {
    const tone = getDesktopTone(paidBalance, isWalletPage);
    const title =
      paidBalance === 0
        ? "0 search credits left — click to top up"
        : paidBalance != null
          ? `${paidBalance} search ${unitLabel} available — open wallet`
          : "Open Search Credits wallet";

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
          <span className={cn("font-semibold", tone.count)}>Credits</span>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="h-3.5 w-14 animate-pulse rounded-full bg-slate-200"
            />
            <span className="sr-only">Search Credits</span>
          </>
        )}

        {paidBalance === 0 && !isWalletPage && (
          <span
            aria-hidden="true"
            className="ml-0.5 hidden items-center gap-0.5 rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white transition-colors group-hover:bg-blue-700 sm:inline-flex"
          >
            <Plus className="h-2.5 w-2.5" strokeWidth={2.75} />
            Top up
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
    <a
      href={buildAuthLoginUrl(returnTo)}
      title="Sign in to sync and manage search credits"
      className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-800 shadow-sm transition-all duration-150 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200/80 transition-transform duration-150 group-hover:scale-105 group-hover:bg-blue-100"
      >
        <User className="h-3 w-3" strokeWidth={2.25} />
      </span>
      <span>Sign in</span>
    </a>
  );
}
