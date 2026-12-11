"use client";

import { useState } from "react";
import {
  dismissBonusCreditsNotice,
  notifySearchCreditsUpdated,
} from "@/lib/search-credits";
import { useSearchCreditsSession } from "@/components/search-credits/SearchCreditsSessionProvider";

/**
 * One-time notice after an admin bonus grant. Stays until the signed-in
 * user dismisses it, which clears the wallet flag.
 */
export function BonusCreditsBanner() {
  const { balance } = useSearchCreditsSession();
  const [dismissing, setDismissing] = useState(false);
  const credits =
    balance?.authenticated && !dismissing
      ? (balance.pendingBonusCredits ?? 0)
      : 0;

  if (credits < 1) return null;

  const dismiss = async () => {
    setDismissing(true);
    try {
      await dismissBonusCreditsNotice();
      notifySearchCreditsUpdated();
    } catch {
      setDismissing(false);
    }
  };

  return (
    <div
      role="status"
      className="border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 sm:px-2">
        <p>
          We credited you{" "}
          <span className="font-semibold">{credits} extra search credits</span>.
          We love people like you — these are on us.
        </p>
        <button
          type="button"
          onClick={() => void dismiss()}
          disabled={dismissing}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {dismissing ? "Saving…" : "Got it"}
        </button>
      </div>
    </div>
  );
}
