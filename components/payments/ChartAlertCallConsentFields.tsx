"use client";

import { chartAlertCallConsentLabel } from "@/lib/chart-alert-call-consent";
import { useChartAlertSeatsFoundCallsEnabled } from "@/lib/hooks/useChartAlertSeatsFoundCallsEnabled";

export function ChartAlertCallConsentFields({
  idPrefix,
  mobile,
  onMobileChange,
  phoneCallConsent,
  onPhoneCallConsentChange,
  chartTimeLocal,
  tone = "light",
}: {
  idPrefix: string;
  mobile: string;
  onMobileChange: (value: string) => void;
  phoneCallConsent: boolean;
  onPhoneCallConsentChange: (value: boolean) => void;
  chartTimeLocal?: string | null;
  tone?: "light" | "dark";
}) {
  const enabled = useChartAlertSeatsFoundCallsEnabled();
  const mobileId = `${idPrefix}-mobile`;
  const consentId = `${idPrefix}-phone-call-consent`;
  const dark = tone === "dark";

  if (!enabled) return null;

  return (
    <div className="space-y-2">
      <label className="block text-sm" htmlFor={mobileId}>
        <span
          className={`mb-1 block font-medium ${dark ? "text-slate-400" : "text-slate-700"}`}
        >
          Mobile number
        </span>
        <input
          id={mobileId}
          type="tel"
          value={mobile}
          onChange={(e) => onMobileChange(e.target.value)}
          placeholder="10-digit mobile number"
          autoComplete="tel"
          className={
            dark
              ? "w-full rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              : "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
          }
        />
      </label>
      <label
        htmlFor={consentId}
        className={`flex items-start gap-2 text-sm ${dark ? "text-slate-300" : "text-slate-700"}`}
      >
        <input
          id={consentId}
          type="checkbox"
          checked={phoneCallConsent}
          onChange={(e) => onPhoneCallConsentChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <span>{chartAlertCallConsentLabel(chartTimeLocal)}</span>
      </label>
    </div>
  );
}
