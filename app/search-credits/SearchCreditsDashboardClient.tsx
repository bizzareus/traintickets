"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { CreditBonusOffer } from "@/components/search-credits/CreditBonusOffer";
import { SearchCreditsPaywall } from "@/components/search-credits/SearchCreditsPaywall";
import { useSearchCreditBonus } from "@/lib/hooks/useSearchCreditBonus";
import { CreditSignInHelp } from "@/components/search-credits/CreditSignInHelp";
import { ContactSignInDialog } from "@/components/search-credits/ContactSignInDialog";
import {
  FREE_SEARCHES_PER_IP,
  SEARCH_CREDITS_UPDATED_EVENT,
  describeFreeReset,
  fetchCreditBalance,
  fetchSearchCreditsHistory,
  notifySearchCreditsUpdated,
  signOutContactSession,
  verifyPurchase,
  type CreditBalance,
  type SearchCreditsHistoryResponse,
} from "@/lib/search-credits";

function statusPillClass(status: string): string {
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

export function SearchCreditsDashboardClient() {
  const purchasesHeadingId = useId();
  const searchesHeadingId = useId();

  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [history, setHistory] = useState<SearchCreditsHistoryResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);

  const fetchDashboardState = useCallback(async () => {
    const nextBalance = await fetchCreditBalance();
    const nextHistory = nextBalance.authenticated
      ? await fetchSearchCreditsHistory()
      : null;
    return { nextBalance, nextHistory };
  }, []);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const { nextBalance, nextHistory } = await fetchDashboardState();
      setBalance(nextBalance);
      setHistory(nextHistory);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load Search Credits.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchDashboardState]);

  useEffect(() => {
    let active = true;
    void fetchDashboardState()
      .then(({ nextBalance, nextHistory }) => {
        if (!active) return;
        setBalance(nextBalance);
        setHistory(nextHistory);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load Search Credits.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboardState]);

  useEffect(() => {
    const onUpdated = () => void loadAll();
    window.addEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    };
  }, [loadAll]);

  const handleManualVerify = async (purchaseRef: string) => {
    setVerifyingRef(purchaseRef);
    setError(null);
    try {
      await verifyPurchase(purchaseRef);
      notifySearchCreditsUpdated();
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify purchase.",
      );
    } finally {
      setVerifyingRef(null);
    }
  };

  const authenticated = balance?.authenticated ?? false;
  const creditOffer = useSearchCreditBonus();
  const packCredits = creditOffer.credits + creditOffer.bonus;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Search Credits Wallet
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            1 credit = 1 successful confirmed-seat alternate search. Failed
            searches are never deducted. Credits never expire.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Search trains
          </Link>
          {authenticated && (
            <button
              type="button"
              onClick={() => setPaywallOpen(true)}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Buy {packCredits} credits (₹{creditOffer.price})
            </button>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {loading && !balance ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading wallet…
        </div>
      ) : !authenticated ? (
        <section className="shadow-xs rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-slate-900">
            Sign in to view your credits &amp; purchase packs
          </h2>
          <CreditBonusOffer className="mt-4" />
          <p className="mt-2 text-sm text-slate-600">
            Guest visitors get {FREE_SEARCHES_PER_IP} free searches (
            {balance?.freeRemaining ?? FREE_SEARCHES_PER_IP} remaining on this
            network). Sign in with your mobile number or email — no OTP — to buy
            or restore your {packCredits}-credit pack across devices.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Sign in with mobile or email
            </button>
            <Link
              href="/"
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Try a train search
            </Link>
          </div>
          <CreditSignInHelp className="mt-4" />
          <ContactSignInDialog
            open={signInOpen}
            onClose={() => setSignInOpen(false)}
            source="wallet_page"
            onSignedIn={() => void loadAll()}
          />
        </section>
      ) : (
        <div className="space-y-8">
          <CreditBonusOffer />
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Available Credits
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900">
                {balance?.paidBalance ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Total purchased: {balance?.totalPurchased ?? 0}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Signed-in Account
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                {balance?.user?.phone ||
                  balance?.user?.email ||
                  balance?.user?.name ||
                  "Signed in"}
              </p>
              <button
                type="button"
                onClick={() => void signOutContactSession().then(() => loadAll())}
                className="mt-2 inline-block text-xs font-medium text-slate-500 underline hover:text-slate-700"
              >
                Sign out
              </button>
              <CreditSignInHelp className="mt-3" />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Free Trial Quota
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {balance?.freeRemaining ?? 0} / {FREE_SEARCHES_PER_IP} remaining
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {balance?.enforced === false
                  ? "Search paywall currently bypassed"
                  : balance?.adminBypass
                    ? "Admin bypass active"
                    : describeFreeReset(balance?.freeResetsAt)}
              </p>
            </div>
          </section>

          <section className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
            <h2
              id={purchasesHeadingId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              Purchases
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={purchasesHeadingId}
              className="overflow-x-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Reference
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Pack
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Status
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Date
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!history || history.purchases.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No credit packs purchased yet.
                      </td>
                    </tr>
                  ) : (
                    history.purchases.map((p) => (
                      <tr key={p.purchaseRef}>
                        <th
                          scope="row"
                          className="bg-white px-3 py-2.5 font-mono text-[11px] font-medium text-slate-900"
                        >
                          {p.purchaseRef}
                        </th>
                        <td className="px-3 py-2.5 text-slate-700">
                          {p.creditQuantity} credits (₹{p.amount})
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(p.status)}`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {new Date(p.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5">
                          {p.status === "PENDING" ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleManualVerify(p.purchaseRef)
                              }
                              disabled={verifyingRef === p.purchaseRef}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                            >
                              {verifyingRef === p.purchaseRef
                                ? "Checking…"
                                : "Verify payment"}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
            <h2
              id={searchesHeadingId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              Recent Searches
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={searchesHeadingId}
              className="overflow-x-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Train &amp; Route
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Journey Date
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Source
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Outcome
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Debit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!history || history.searches.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No search history on this account yet.
                      </td>
                    </tr>
                  ) : (
                    history.searches.map((s) => (
                      <tr key={s.requestId}>
                        <th
                          scope="row"
                          className="bg-white px-3 py-2.5 font-medium text-slate-900"
                        >
                          {s.trainNumber} · {s.fromStation}→{s.toStation}
                        </th>
                        <td className="px-3 py-2.5 text-slate-700">
                          {s.journeyDate}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {s.source === "PAID" ? "Paid credit" : "Free IP"}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(s.outcome)}`}
                          >
                            {s.outcome}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {s.debitStatus}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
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
          void loadAll();
        }}
      />
    </main>
  );
}
