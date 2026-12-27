"use client";

import { ShieldCheck } from "lucide-react";

/**
 * Shared trust footer for chart-alert forms: a single social-proof strip,
 * separated from the form by a divider. Tailwind only.
 */
export function ChartAlertTrustFooter() {
  return (
    <div className="w-full border-t border-blue-100 pt-3">
      <p className="flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-center text-[11px] font-semibold text-amber-800">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        60% times found tickets · Trusted by 10K+ travelers
      </p>
    </div>
  );
}
