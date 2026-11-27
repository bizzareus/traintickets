"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SEARCH_CREDITS_UPDATED_EVENT,
  buildAuthLoginUrl,
  buildAuthLogoutUrl,
  fetchAuth0ProfileState,
  fetchCreditBalance,
  type Auth0ProfileSummary,
  type CreditBalance,
} from "@/lib/search-credits";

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
  const [returnTo, setReturnTo] = useState(pathname ?? "/");

  const loadState = useCallback(async () => {
    const currentHref =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : (pathname ?? "/");
    const state = await fetchAuth0ProfileState();
    setReturnTo(currentHref);
    setAuthConfigured(state.authConfigured);
    setProfile(state.profile);
    if (state.profile) {
      try {
        setBalance(await fetchCreditBalance());
      } catch {
        setBalance(null);
      }
    } else {
      setBalance(null);
    }
  }, [pathname]);

  useEffect(() => {
    let active = true;
    void fetchAuth0ProfileState().then(async (state) => {
      if (!active) return;
      const currentHref =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : (pathname ?? "/");
      setReturnTo(currentHref);
      setAuthConfigured(state.authConfigured);
      setProfile(state.profile);
      if (state.profile) {
        try {
          const next = await fetchCreditBalance();
          if (active) setBalance(next);
        } catch {
          if (active) setBalance(null);
        }
      } else {
        setBalance(null);
      }
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    const onUpdated = () => void loadState();
    window.addEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    };
  }, [loadState]);

  if (!authConfigured && !profile) return null;

  const isWalletPage = pathname === "/search-credits";
  const creditsLabel =
    balance != null ? `${balance.paidBalance} credits` : "Search Credits";

  if (variant === "mobile") {
    if (profile) {
      return (
        <div className="mt-1 border-t border-slate-100 pt-1">
          <Link
            href="/search-credits"
            aria-current={isWalletPage ? "page" : undefined}
            onClick={onNavigate}
            className="flex items-center justify-between px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
          >
            <span>Wallet</span>
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
              {creditsLabel}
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
          className="block px-4 py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
        >
          Sign in
        </a>
      </div>
    );
  }

  if (profile) {
    return (
      <Link
        href="/search-credits"
        aria-current={isWalletPage ? "page" : undefined}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
          isWalletPage
            ? "border-blue-600 bg-blue-600 text-white"
            : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
        }`}
      >
        <span>{creditsLabel}</span>
      </Link>
    );
  }

  return (
    <a
      href={buildAuthLoginUrl(returnTo)}
      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600"
    >
      Sign in
    </a>
  );
}
