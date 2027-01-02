"use client";

import { useLayoutEffect } from "react";
import { useSearchCreditsPaywallCopy } from "@/lib/hooks/useSearchCreditsPaywallCopy";
import type { PaywallCopyVariant } from "@/lib/search-credits-paywall";

/** Mount only while the paywall is open, so the flag read is the exposure. */
export function PaywallCopyFlagSync({
  onChange,
}: {
  onChange: (next: { variant: PaywallCopyVariant; ready: boolean }) => void;
}) {
  const { variant, ready } = useSearchCreditsPaywallCopy();
  useLayoutEffect(() => {
    onChange({ variant, ready });
  }, [variant, ready, onChange]);
  return null;
}
