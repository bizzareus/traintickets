"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  createCreditRetargetingDiscountLink,
  fetchCreditRetargetingConfig,
  fetchCreditRetargetingOverview,
  runCreditRetargetingNow,
  updateCreditRetargetingEnabled,
  type CreditRetargetingOverview,
} from "@/lib/credit-retargeting";

const STAGES = [
  {
    delay: "15 min",
    title: "Pending payment reminder",
    detail: "Links to the pending payment page",
  },
  {
    delay: "1 hour",
    title: "Trial extended",
    detail: "Resets free quota for the user's IP",
  },
  {
    delay: "12 hours",
    title: "20% off offer",
    detail: "New purchase at ₹80 for 100 credits",
  },
];

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } }).response?.data
    ?.message ?? fallback;

export default function AdminCreditRetargetingPage() {
  const [overview, setOverview] = useState<CreditRetargetingOverview | null>(
    null,
  );
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCreditRetargetingOverview(),
      fetchCreditRetargetingConfig(),
    ])
      .then(([nextOverview, config]) => {
        if (!active) return;
        setOverview(nextOverview);
        setEnabled(config.enabled);
        setError(null);
      })
      .catch((err) => {
        if (active)
          setError(errorMessage(err, "Failed to load credit retargeting."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const refresh = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const toggleEnabled = async () => {
    setBusy(true);
    setError(null);
    try {
      const config = await updateCreditRetargetingEnabled(!enabled);
      setEnabled(config.enabled);
    } catch (err) {
      setError(errorMessage(err, "Failed to update setting."));
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await runCreditRetargetingNow();
      setNotice(
        result.errors.length > 0
          ? `Run finished with notes: ${result.errors.join("; ")}`
          : `Run finished: scanned ${result.scanned}, sent ${result.sent}, skipped ${result.skipped}.`,
      );
      refresh();
    } catch (err) {
      setError(errorMessage(err, "Run failed."));
    } finally {
      setBusy(false);
    }
  };

  const copyUrl = (url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl((cur) => (cur === url ? null : cur)), 2000);
  };

  const generateDiscountLink = async (journeyId: string) => {
    setGeneratingId(journeyId);
    setError(null);
    try {
      const link = await createCreditRetargetingDiscountLink(journeyId);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              journeys: prev.journeys.map((j) =>
                j.id === journeyId ? { ...j, ...link } : j,
              ),
            }
          : prev,
      );
    } catch (err) {
      setError(errorMessage(err, "Failed to generate discount payment link."));
    } finally {
      setGeneratingId(null);
    }
  };

  const stats = overview?.stats;
  const statCards = [
    { label: "Users in sequence", value: stats?.journeys },
    { label: "Reminders sent", value: stats?.remindersSent },
    { label: "Trials extended", value: stats?.quotaExtensions },
    { label: "Discount offers", value: stats?.discountOffers },
    { label: "Paid after retargeting", value: stats?.converted },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/marketing"
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Marketing Engine
          </Link>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-slate-900">
              Credit Purchase Retargeting
            </h1>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                enabled
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {enabled ? "Active (5m cron)" : "Paused"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Emails users who started buying search credits but did not pay. Each
            user goes through the sequence once.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || loading}
            onClick={toggleEnabled}
            className="shadow-xs inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {enabled ? "Pause" : "Enable"}
          </button>
          <button
            type="button"
            disabled={busy || !enabled}
            onClick={runNow}
            title={enabled ? undefined : "Enable retargeting to run it"}
            className="shadow-xs inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Run now
          </button>
          <button
            type="button"
            onClick={refresh}
            title="Refresh"
            className="shadow-xs inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white p-2.5 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm font-semibold text-indigo-900">
          {notice}
        </div>
      )}

      <ol className="grid gap-3 sm:grid-cols-3">
        {STAGES.map((stage, index) => (
          <li
            key={stage.title}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <span className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              {index + 1}. After {stage.delay}
            </span>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {stage.title}
            </p>
            <p className="text-xs text-slate-500">{stage.detail}</p>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {statCards.map(({ label, value }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-black text-slate-900">
              {value ?? "—"}
            </p>
          </div>
        ))}
      </div>
      {stats?.lastRun && (
        <p className="text-xs text-slate-500">
          Last run {formatDate(stats.lastRun.startedAt)} ({stats.lastRun.status}
          ), {stats.lastRun.emailsSent} emails sent.
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Purchase</th>
              <th className="px-4 py-3">Reminder</th>
              <th className="px-4 py-3">Trial extended</th>
              <th className="px-4 py-3">20% offer</th>
              <th className="px-4 py-3">Discount link</th>
              <th className="px-4 py-3">Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {overview?.journeys.map((journey) => (
              <tr key={journey.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">
                    {journey.userName}
                  </p>
                  <p className="text-xs text-slate-500">{journey.email}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <p className="font-mono">{journey.anchorRef}</p>
                  <p>{formatDate(journey.anchorCreatedAt)}</p>
                </td>
                <td className="px-4 py-3 text-xs">
                  {formatDate(journey.reminderSentAt)}
                </td>
                <td className="px-4 py-3 text-xs">
                  {formatDate(journey.quotaExtendedAt)}
                </td>
                <td className="px-4 py-3 text-xs">
                  {formatDate(journey.discountOfferedAt)}
                  {journey.offerAmount !== null && (
                    <span className="ml-1 text-slate-500">
                      (₹{journey.offerAmount})
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  {journey.offerPayUrl ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={journey.offerPayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-bold text-blue-600 hover:bg-blue-50"
                          title="Open discount payment link"
                        >
                          <ExternalLink className="h-3 w-3" /> Pay link
                        </a>
                        <button
                          type="button"
                          onClick={() => copyUrl(journey.offerPayUrl!)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50"
                          title="Copy discount payment link"
                        >
                          {copiedUrl === journey.offerPayUrl ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      {journey.offerRef && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {journey.offerRef}
                        </span>
                      )}
                    </div>
                  ) : !journey.converted ? (
                    <button
                      type="button"
                      disabled={generatingId === journey.id}
                      onClick={() => generateDiscountLink(journey.id)}
                      className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {generatingId === journey.id
                        ? "Generating…"
                        : "Generate link"}
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      journey.converted
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {journey.converted ? "Paid" : "Unpaid"}
                  </span>
                </td>
              </tr>
            ))}
            {overview && overview.journeys.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  No users have entered the sequence yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
