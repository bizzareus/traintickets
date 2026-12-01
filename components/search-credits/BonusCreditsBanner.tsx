"use client";

import { useEffect, useState } from "react";
import {
  dismissBonusCreditsNotice,
  fetchAuth0ProfileState,
  fetchCreditBalance,
  notifySearchCreditsUpdated,
  SEARCH_CREDITS_UPDATED_EVENT,
} from "@/lib/search-credits";

/**
 * One-time notice after an admin bonus grant. Stays until the signed-in
 * user dismisses it, which clears the wallet flag.
 */
export function BonusCreditsBanner() {
  const [credits, setCredits] = useState(0);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    let active = true;
    const pull = () => {
      void fetchAuth0ProfileState().then((state) => {
        if (!active) return;
        if (!state.profile) {
          setCredits(0);
          return;
        }
        void fetchCreditBalance()
          .then((balance) => {
            if (!active) return;
            setCredits(
              balance.authenticated ? (balance.pendingBonusCredits ?? 0) : 0,
            );
          })
          .catch(() => {
            if (active) setCredits(0);
          });
      });
    };
    pull();
    window.addEventListener(SEARCH_CREDITS_UPDATED_EVENT, pull);
    return () => {
      active = false;
      window.removeEventListener(SEARCH_CREDITS_UPDATED_EVENT, pull);
    };
  }, []);

  if (credits < 1) return null;

  const dismiss = async () => {
    setDismissing(true);
    try {
      await dismissBonusCreditsNotice();
      setCredits(0);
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
