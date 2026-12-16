"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  fetchAdminSearchCreditsOverview,
  grantAdminSearchCredits,
  resetAdminIpQuota,
  type AdminSearchCreditsOverview,
} from "@/lib/search-credits";

function extractErr(err: unknown, fallback: string): string {
  const ax = err as {
    response?: { data?: { message?: string; error?: string } };
  };
  return (
    ax.response?.data?.message ??
    ax.response?.data?.error ??
    (err instanceof Error ? err.message : fallback)
  );
}

export default function AdminSearchCreditsPage() {
  const walletsCaptionId = useId();
  const purchasesCaptionId = useId();
  const ipCaptionId = useId();
  const logsCaptionId = useId();

  const [data, setData] = useState<AdminSearchCreditsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [grantAmounts, setGrantAmounts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const refreshOverview = useCallback(async () => {
    setError(null);
    try {
      const next = await fetchAdminSearchCreditsOverview();
      setData(next);
    } catch (err) {
      setError(extractErr(err, "Failed to load Search Credits overview."));
    } finally {
      setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await refreshOverview();
  }, [refreshOverview]);

  useEffect(() => {
    let active = true;
    void fetchAdminSearchCreditsOverview()
      .then((next) => {
        if (active) setData(next);
      })
      .catch((err) => {
        if (active) {
          setError(extractErr(err, "Failed to load Search Credits overview."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGrant = async (userId: string) => {
    const raw = grantAmounts[userId]?.trim() || "100";
    const credits = Number.parseInt(raw, 10);
    if (!Number.isFinite(credits) || credits < 1 || credits > 10_000) {
      setError("Enter a valid credit grant between 1 and 10000.");
      return;
    }
    setBusyKey(`grant:${userId}`);
    setError(null);
    setNotice(null);
    try {
      const res = await grantAdminSearchCredits(userId, credits);
      setNotice(
        `Granted +${credits} credits (new balance: ${res.balance}). ${
          res.emailed
            ? "Bonus email sent."
            : "No email on file. They will see a one-time banner when they sign in."
        }`,
      );
      await load();
    } catch (err) {
      setError(extractErr(err, "Failed to grant credits."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetIp = async (ipHash: string) => {
    setBusyKey(`ip:${ipHash}`);
    setError(null);
    setNotice(null);
    try {
      await resetAdminIpQuota(ipHash);
      setNotice(`Reset free search quota for IP hash ${ipHash.slice(0, 10)}…`);
      await load();
    } catch (err) {
      setError(extractErr(err, "Failed to reset IP quota."));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Search Credits</h1>
          <p className="mt-1 text-sm text-slate-600">
            Wallets, Muzobox pack purchases, IP free quotas, and recent
            alternate-seat search ledger entries.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                data.enforced
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {data.enforced ? "Paywall enforced" : "Kill-switch OFF"}
            </span>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </p>
      )}

      {data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Wallets
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.summary.walletsCount}
              </p>
            </div>
            <div className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Credits Remaining / Bought
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.summary.totalCreditsRemaining} /{" "}
                {data.summary.totalCreditsPurchased}
              </p>
            </div>
            <div className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Purchases (Paid / Pending)
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.summary.paidPurchases} / {data.summary.pendingPurchases}
              </p>
            </div>
            <div className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tracked IPs (Exhausted/Used)
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.ipQuotas.length}
              </p>
            </div>
          </section>

          <section className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
            <h2
              id={walletsCaptionId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              User Wallets &amp; Manual Grants
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={walletsCaptionId}
              className="max-h-96 overflow-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Account
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Balance
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Purchased
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Updated
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Grant Credits
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.wallets.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No credit wallets yet.
                      </td>
                    </tr>
                  ) : (
                    data.wallets.map((w) => {
                      const grantInputId = `grant-${w.userId}`;
                      return (
                        <tr key={w.id}>
                          <th
                            scope="row"
                            className="bg-white px-3 py-2.5 font-medium text-slate-900"
                          >
                            <div>
                              {w.user.phone || w.user.email || w.userId}
                            </div>
                            <div className="font-mono text-[11px] font-normal text-slate-400">
                              {w.userId}
                            </div>
                          </th>
                          <td className="px-3 py-2.5 font-bold text-blue-700">
                            {w.balance}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {w.totalPurchased}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                            {new Date(w.updatedAt).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleGrant(w.userId);
                              }}
                              className="flex items-center gap-2"
                            >
                              <label htmlFor={grantInputId} className="sr-only">
                                Credits to grant
                              </label>
                              <input
                                id={grantInputId}
                                type="number"
                                min={1}
                                max={10000}
                                value={grantAmounts[w.userId] ?? "100"}
                                onChange={(e) =>
                                  setGrantAmounts((prev) => ({
                                    ...prev,
                                    [w.userId]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <button
                                type="submit"
                                disabled={busyKey === `grant:${w.userId}`}
                                className="rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                {busyKey === `grant:${w.userId}`
                                  ? "Saving…"
                                  : "Grant"}
                              </button>
                            </form>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="shadow-xs rounded-2xl border border-slate-200 bg-white p-5">
            <h2
              id={purchasesCaptionId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              Credit Pack Purchases
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={purchasesCaptionId}
              className="max-h-96 overflow-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Ref
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      User
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Pack
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Status
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.purchases.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No purchases recorded.
                      </td>
                    </tr>
                  ) : (
                    data.purchases.map((p) => (
                      <tr key={p.id}>
                        <th
                          scope="row"
                          className="bg-white px-3 py-2.5 font-mono text-[11px] font-medium text-slate-900"
                        >
                          {p.purchaseRef}
                        </th>
                        <td className="px-3 py-2.5 text-slate-700">
                          {p.user?.phone || p.user?.email || p.userId}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {p.creditQuantity} credits (₹{p.amount})
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          <span
                            className={
                              p.status === "PAID"
                                ? "text-emerald-700"
                                : p.status === "FAILED"
                                  ? "text-red-700"
                                  : "text-amber-700"
                            }
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {new Date(p.createdAt).toLocaleString()}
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
              id={ipCaptionId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              IP Free Quotas (reset Monday 12:00 am IST)
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={ipCaptionId}
              className="max-h-96 overflow-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      IP Hash
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Free Used
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Updated
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.ipQuotas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No IPs have consumed free searches yet.
                      </td>
                    </tr>
                  ) : (
                    data.ipQuotas.map((q) => (
                      <tr key={q.id}>
                        <th
                          scope="row"
                          className="bg-white px-3 py-2.5 font-mono text-[11px] font-medium text-slate-900"
                        >
                          {q.ipHash}
                        </th>
                        <td className="px-3 py-2.5 text-slate-700">
                          {q.freeUsed} / 3
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {new Date(q.updatedAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => void handleResetIp(q.ipHash)}
                            disabled={busyKey === `ip:${q.ipHash}`}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {busyKey === `ip:${q.ipHash}`
                              ? "Resetting…"
                              : "Reset to 0"}
                          </button>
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
              id={logsCaptionId}
              className="mb-3 text-base font-bold text-slate-900"
            >
              Recent Search Usage Ledger
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={logsCaptionId}
              className="max-h-96 overflow-auto rounded-lg border border-slate-100"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Train / Route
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
                    <th className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentSearches.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No search usage logs yet.
                      </td>
                    </tr>
                  ) : (
                    data.recentSearches.map((s) => (
                      <tr key={s.id}>
                        <th
                          scope="row"
                          className="bg-white px-3 py-2.5 font-medium text-slate-900"
                        >
                          {s.trainNumber} · {s.fromStation}→{s.toStation} (
                          {s.journeyDate})
                        </th>
                        <td className="px-3 py-2.5 text-slate-700">
                          {s.source}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {s.outcome}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {s.debitStatus}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {new Date(s.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
