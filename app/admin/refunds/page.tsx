"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import { trackAnalyticsEvent } from "@/lib/analytics";

type RefundEntry = {
  id: string;
  kind?: "CHART_ALERT" | "SEARCH_CREDITS";
  email: string | null;
  phone?: string | null;
  trainNumber: string | null;
  journeyDate: string | null;
  txnId: string | null;
  status: "PENDING" | "RESOLVED" | "REJECTED";
  refundId?: string | null;
  razorpayPaymentId?: string | null;
  paymentAmount?: number | null;
  refundAmount?: number | null;
  refundedAt?: string | null;
  refundError?: string | null;
  createdAt: string;
  creditPurchases?: Array<{
    purchaseRef: string;
    amount: number;
    creditQuantity: number;
    bonusCredits: number;
  }>;
};

const isCredits = (entry: RefundEntry) => entry.kind === "SEARCH_CREDITS";
const contactLabel = (entry: RefundEntry) =>
  [entry.email, entry.phone].filter(Boolean).join(" · ") || "—";

function extractError(err: unknown, fallback: string): string {
  const ax = err as {
    response?: { data?: { message?: string; error?: string } };
  };
  return ax.response?.data?.message ?? ax.response?.data?.error ?? fallback;
}

// Same shared key + header the other admin pages (unsubscribes, cron-runs,
// irctc-cookies) use. The httpOnly `admin_session` cookie (sent automatically
// via withCredentials) remains as backup.
const PW_STORAGE_KEY = "irctc_keeper_admin_password";

const STATUS_STYLES: Record<RefundEntry["status"], string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  RESOLVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-slate-200 bg-slate-100 text-slate-600",
};

export default function AdminRefundsPage() {
  const [entries, setEntries] = useState<RefundEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [filter, setFilter] = useState<"all" | RefundEntry["status"]>("all");
  const [search, setSearch] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);

  useEffect(() => {
    setPassword(window.localStorage.getItem(PW_STORAGE_KEY) ?? "");
  }, []);

  const authHeaders = useCallback(
    () => (password ? { "x-admin-password": password } : {}),
    [password],
  );

  const load = useCallback(async () => {
    if (!password) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get<{ entries: RefundEntry[] }>(
        "/api/refund-requests/admin",
        { headers: authHeaders() },
      );
      setEntries(data.entries ?? []);
    } catch (err) {
      setError(extractError(err, "Failed to load refund requests."));
    } finally {
      setLoading(false);
    }
  }, [password, authHeaders]);

  useEffect(() => {
    void load();
  }, [load]);

  const savePassword = () => {
    window.localStorage.setItem(PW_STORAGE_KEY, password);
    setLoading(true);
    void load();
  };

  async function handleSetStatus(
    id: string,
    status: "RESOLVED" | "REJECTED",
    credits = false,
  ) {
    const isResolve = status === "RESOLVED";
    const confirmMsg = isResolve
      ? credits
        ? "Mark this credits refund as resolved after you have processed the payment?"
        : "Issue 50% refund for this request via Muzobox and email the customer?"
      : "Mark this refund request as rejected?";
    if (!confirm(confirmMsg)) return;

    setActingId(id);
    try {
      const { data } = await apiClient.patch<{
        ok: true;
        status: string;
        refund?: {
          refundId?: string | null;
          razorpayPaymentId?: string | null;
          amount?: number;
          emailSent?: boolean;
        };
      }>(
        `/api/refund-requests/admin/${id}`,
        { status },
        { headers: authHeaders() },
      );
      trackAnalyticsEvent({
        name: "admin_refund_status_changed",
        properties: { status },
      });
      if (isResolve && !credits && data?.refund?.refundId) {
        alert(
          `50% Refund processed successfully via Muzobox!\nAmount: ₹${data.refund.amount ?? 5}\nRefund ID: ${data.refund.refundId}\nPayment ID: ${data.refund.razorpayPaymentId || "on record"}\nCustomer email: ${data.refund.emailSent ? "Sent" : "Failed to send"}`,
        );
      }
      await load();
    } catch (err) {
      alert(extractError(err, "Failed to update status."));
    } finally {
      setActingId(null);
    }
  }

  const filtered = entries.filter((e) => {
    if (filter !== "all" && e.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (
      q &&
      !`${e.email ?? ""} ${e.phone ?? ""} ${e.trainNumber ?? ""} ${e.txnId ?? ""} ${e.refundId ?? ""} ${e.razorpayPaymentId ?? ""} ${e.kind ?? ""}`
        .toLowerCase()
        .includes(q)
    )
      return false;
    return true;
  });

  const pendingCount = entries.filter((e) => e.status === "PENDING").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Refund Requests{" "}
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                {pendingCount} pending
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manual refund requests submitted via the /refund form. Chart alert
            resolve issues a 50% refund via Muzobox. Search credits requests
            only include the customer email or phone for lookup.
          </p>
        </div>
        <button
          onClick={load}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {/* Password (same shared key as the other admin pages) */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Admin password"
          autoComplete="current-password"
          className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
        />
        <button
          onClick={savePassword}
          disabled={!password}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Save & load
        </button>
        <span className="text-xs text-slate-500">
          Saved once in this browser and reused by all admin pages.
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Filter:</span>
          {(["all", "PENDING", "RESOLVED", "REJECTED"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === f
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {f.toLowerCase()}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email, phone, train, txn…"
            className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div className="basis-full text-xs text-slate-500">
          {filtered.length} of {entries.length} shown
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
          <p className="text-sm">{error}</p>
          <p className="mt-2 text-xs">
            Save the admin password above and click Refresh. If it still fails,
            re-unlock the admin gate from the lock button in the header, then
            refresh.
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white">
          <div className="flex flex-col items-center gap-2">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-primary" />
            <p className="text-sm text-slate-500">Loading refund requests…</p>
          </div>
        </div>
      ) : !error && entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
          No refund requests yet. They appear here when users submit the /refund
          form.
        </div>
      ) : !error && filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
          No entries match the current filter.
        </div>
      ) : !error ? (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/50">
                <tr>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Type
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Contact
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Train
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Journey date
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Txn ID
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Status
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Refund (50%)
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Created
                  </th>
                  <th className="px-6 py-4 font-semibold text-slate-900">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className="transition hover:bg-slate-50/50"
                  >
                    <td className="whitespace-nowrap px-6 py-4 text-xs font-medium text-slate-700">
                      {isCredits(entry) ? "Credits" : "Chart alert"}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-900">
                      {contactLabel(entry)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-900">
                      {entry.trainNumber || (
                        <span className="italic text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-600">
                      {entry.journeyDate ? (
                        entry.journeyDate.slice(0, 10)
                      ) : (
                        <span className="italic text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-44 px-6 py-4 font-mono text-xs text-slate-600">
                      <div
                        className="truncate"
                        title={entry.txnId ?? undefined}
                      >
                        {isCredits(entry)
                          ? entry.creditPurchases?.[0]?.purchaseRef || (
                              <span className="italic text-slate-400">—</span>
                            )
                          : entry.txnId || (
                              <span className="italic text-slate-400">—</span>
                            )}
                      </div>
                      {entry.refundId && (
                        <div
                          className="mt-0.5 truncate text-[11px] font-semibold text-emerald-700"
                          title={`Razorpay Refund ID: ${entry.refundId}`}
                        >
                          Ref: {entry.refundId}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[entry.status]}`}
                      >
                        {entry.status.toLowerCase()}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-xs">
                      {isCredits(entry) ? (
                        entry.paymentAmount ? (
                          <span className="text-slate-700">
                            ₹{entry.paymentAmount} purchase
                          </span>
                        ) : (
                          <span className="italic text-slate-400">
                            Lookup by contact
                          </span>
                        )
                      ) : entry.status === "RESOLVED" && entry.refundAmount ? (
                        <span className="font-semibold text-emerald-700">
                          ₹{entry.refundAmount} (50%)
                        </span>
                      ) : entry.paymentAmount ? (
                        <span className="text-slate-700">
                          <strong className="font-semibold text-slate-900">
                            ₹
                            {Math.max(1, Math.round(entry.paymentAmount * 0.5))}
                          </strong>{" "}
                          <span className="text-slate-400">
                            (50% of ₹{entry.paymentAmount})
                          </span>
                        </span>
                      ) : (
                        <span className="italic text-slate-400">
                          50% of payment
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-600">
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      {entry.status === "PENDING" ? (
                        <span className="flex gap-2">
                          <button
                            onClick={() =>
                              handleSetStatus(
                                entry.id,
                                "RESOLVED",
                                isCredits(entry),
                              )
                            }
                            disabled={actingId === entry.id}
                            className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            {actingId === entry.id
                              ? "Resolving…"
                              : isCredits(entry)
                                ? "Mark resolved"
                                : "Resolve (50%)"}
                          </button>
                          <button
                            onClick={() =>
                              handleSetStatus(entry.id, "REJECTED")
                            }
                            disabled={actingId === entry.id}
                            className="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </span>
                      ) : entry.status === "RESOLVED" ? (
                        <div className="flex items-center gap-2">
                          {isCredits(entry) || entry.refundId ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              ✓ {isCredits(entry) ? "Resolved" : "Refunded"}{" "}
                              {entry.refundAmount
                                ? `(₹${entry.refundAmount})`
                                : ""}
                            </span>
                          ) : (
                            <button
                              onClick={() =>
                                handleSetStatus(
                                  entry.id,
                                  "RESOLVED",
                                  isCredits(entry),
                                )
                              }
                              disabled={actingId === entry.id}
                              title="Initiate 50% refund via Muzobox and email customer"
                              className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {actingId === entry.id
                                ? "Processing…"
                                : "Process 50% Refund"}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs italic text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
