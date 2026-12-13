"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LogOut } from "lucide-react";
import { SearchCreditsPaywall } from "@/components/search-credits/SearchCreditsPaywall";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { ContactSignInDialog } from "@/components/search-credits/ContactSignInDialog";
import { useSearchCreditsSession } from "@/components/search-credits/SearchCreditsSessionProvider";
import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";
import {
  FREE_SEARCHES_PER_IP,
  buildAuthLogoutUrl,
  describeFreeReset,
  fetchSearchCreditsHistory,
  notifySearchCreditsUpdated,
  signOutContactSession,
  verifyPurchase,
  type SearchCreditsHistoryResponse,
} from "@/lib/search-credits";
import { WalletOfferCard } from "./WalletOfferCard";
import { WalletActivityCard } from "./WalletActivityCard";

function WalletSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading wallet"
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
    >
      <div className="h-[460px] animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-7" />
      <div className="space-y-5 lg:col-span-5">
        <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export function SearchCreditsDashboardClient() {
  const {
    balance,
    signedIn,
    booting,
    balanceFailed,
    refresh: refreshSession,
  } = useSearchCreditsSession();

  const [history, setHistory] = useState<SearchCreditsHistoryResponse | null>(
    null,
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const loadHistory = useCallback(async (authenticated: boolean) => {
    if (!authenticated) {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    setError(null);
    try {
      setHistory(await fetchSearchCreditsHistory());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load Search Credits.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (booting) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      await loadHistory(Boolean(balance?.authenticated));
    });
    return () => {
      cancelled = true;
    };
  }, [booting, balance, loadHistory]);

  const handleManualVerify = async (purchaseRef: string) => {
    setVerifyingRef(purchaseRef);
    setError(null);
    try {
      await verifyPurchase(purchaseRef);
      notifySearchCreditsUpdated();
      const next = await refreshSession();
      await loadHistory(Boolean(next?.authenticated));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify purchase.",
      );
    } finally {
      setVerifyingRef(null);
    }
  };

  const handleSignOut = async () => {
    if (!balance?.guest) {
      window.location.assign(buildAuthLogoutUrl());
      return;
    }
    setSigningOut(true);
    setError(null);
    try {
      await signOutContactSession();
      setHistory(null);
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out.");
    } finally {
      setSigningOut(false);
    }
  };

  const authenticated = Boolean(balance?.authenticated);
  const creditOffer = useSearchCreditBonus();
  const showBootLoading = booting || (signedIn && !balance && !balanceFailed);
  const accountContact = balance?.user?.phone || balance?.user?.email || null;
  const paidBalance = balance?.paidBalance ?? 0;
  const freeRemaining = balance?.freeRemaining ?? FREE_SEARCHES_PER_IP;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
          Search Credits Wallet
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500 sm:text-[15px]">
          1 credit = 1 successful confirmed-seat alternate search. Failed
          searches are never deducted. Credits never expire.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {balanceFailed && !balance && !booting && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <span>Could not refresh your wallet balance right now.</span>
          <button
            type="button"
            onClick={() => void refreshSession()}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            Retry
          </button>
        </div>
      )}

      {showBootLoading ? (
        <WalletSkeleton />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <WalletOfferCard
              offer={creditOffer}
              onBuyClick={() => setPaywallOpen(true)}
            />
          </div>

          <aside className="space-y-5 lg:col-span-5">
            {authenticated ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Available Balance
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      Synced
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold tabular-nums tracking-tight text-slate-900">
                      {paidBalance}
                    </span>
                    <span className="text-base font-medium text-slate-500">
                      {paidBalance === 1 ? "credit" : "credits"}
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-500">
                    {accountContact
                      ? `Credits sync automatically across all devices signed in with ${accountContact}.`
                      : "Credits sync automatically across your signed-in account."}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    {(balance?.totalPurchased ?? 0) > 0 && (
                      <span>
                        Total purchased: {balance?.totalPurchased} &middot;{" "}
                      </span>
                    )}
                    {balance?.enforced === false
                      ? "Search paywall currently bypassed"
                      : balance?.adminBypass
                        ? "Admin bypass active"
                        : `Free quota: ${freeRemaining} / ${FREE_SEARCHES_PER_IP} remaining`}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500 sm:text-sm">
                        {paidBalance > 0
                          ? "Ready to search"
                          : "Ready to top up"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        disabled={signingOut}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-50"
                      >
                        <LogOut aria-hidden="true" className="h-3 w-3" />
                        <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                      </button>
                    </div>

                    <Link
                      href="/"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 sm:text-sm"
                    >
                      <span>Search trains</span>
                      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <WalletActivityCard
                  history={history}
                  loading={historyLoading}
                  verifyingRef={verifyingRef}
                  onVerifyPurchase={(ref) => void handleManualVerify(ref)}
                />
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Your Wallet
                  </h2>
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    Guest session
                  </span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold tabular-nums tracking-tight text-slate-900">
                    {freeRemaining}
                  </span>
                  <span className="text-base font-medium text-slate-500">
                    / {FREE_SEARCHES_PER_IP} free searches left
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  {describeFreeReset(balance?.freeResetsAt)} Sign in with your
                  mobile number or email — no OTP — to view paid credits and
                  restore your wallet across devices.
                </p>

                <button
                  type="button"
                  onClick={() => setSignInOpen(true)}
                  className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                >
                  Sign in with mobile or email
                </button>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="text-xs text-slate-500 sm:text-sm">
                    Already have an account?
                  </span>
                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 sm:text-sm"
                  >
                    <span>Search trains</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}

            <CreditSignInHelp className="px-1" />
          </aside>
        </div>
      )}

      <SearchCreditsPaywall
        open={paywallOpen}
        balance={balance}
        exhaustion={null}
        source="wallet_dashboard"
        onClose={() => setPaywallOpen(false)}
        onUnlocked={() => {
          setPaywallOpen(false);
          notifySearchCreditsUpdated();
          void refreshSession().then((next) =>
            loadHistory(Boolean(next?.authenticated)),
          );
        }}
      />

      <ContactSignInDialog
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        source="wallet_page"
        onSignedIn={() => {
          void refreshSession().then((next) =>
            loadHistory(Boolean(next?.authenticated)),
          );
        }}
      />
    </div>
  );
}
