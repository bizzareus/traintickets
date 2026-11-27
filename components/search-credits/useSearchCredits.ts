"use client";

import { useCallback, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  ExhaustedError,
  fetchCreditBalance,
  notifySearchCreditsUpdated,
  type CreditBalance,
  type ExhaustionInfo,
  type PendingCreditResumeInput,
} from "@/lib/search-credits";

export type OpenPaywallOptions = {
  resume?: PendingCreditResumeInput | null;
  source?: string;
};

export function useSearchCredits() {
  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [exhaustion, setExhaustion] = useState<ExhaustionInfo | null>(null);
  const [pendingResume, setPendingResume] =
    useState<PendingCreditResumeInput | null>(null);
  const [paywallSource, setPaywallSource] = useState<string | undefined>();
  const lastTrackedExhaustedRef = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchCreditBalance();
      setBalance(next);
      return next;
    } catch {
      // Balance is best-effort; the server remains authoritative.
      return null;
    }
  }, []);

  const openPaywall = useCallback(
    (info?: ExhaustionInfo | null, opts?: OpenPaywallOptions) => {
      setExhaustion(info ?? null);
      if (opts?.resume !== undefined) setPendingResume(opts.resume);
      if (opts?.source !== undefined) setPaywallSource(opts.source);
      setPaywallOpen(true);

      if (info && Date.now() - lastTrackedExhaustedRef.current > 1000) {
        lastTrackedExhaustedRef.current = Date.now();
        trackAnalyticsEvent({
          name: "search_credits_quota_exhausted",
          properties: {
            source: opts?.source,
            authenticated: balance?.authenticated ?? false,
            free_remaining: info.freeRemaining,
            paid_balance: info.paidBalance,
          },
        });
      }
      void refresh();
    },
    [balance?.authenticated, refresh],
  );

  const closePaywall = useCallback(() => {
    setPaywallOpen(false);
    setPendingResume(null);
  }, []);

  /** Returns true when the error was exhaustion (paywall opened). */
  const handleCreditsError = useCallback(
    (err: unknown, opts?: OpenPaywallOptions): boolean => {
      if (err instanceof ExhaustedError) {
        openPaywall(err.info, opts);
        return true;
      }
      return false;
    },
    [openPaywall],
  );

  const handleUnlocked = useCallback(() => {
    notifySearchCreditsUpdated();
    void refresh();
    setPaywallOpen(false);
    setPendingResume(null);
  }, [refresh]);

  return {
    balance,
    paywallOpen,
    exhaustion,
    pendingResume,
    paywallSource,
    refresh,
    openPaywall,
    closePaywall,
    handleCreditsError,
    handleUnlocked,
  };
}
