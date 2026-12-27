"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SEARCH_CREDITS_UPDATED_EVENT,
  fetchAuth0ProfileState,
  fetchCreditBalance,
  readGuestCreditToken,
  type CreditBalance,
} from "@/lib/search-credits";
import {
  identifySignedInUser,
  resetAnalyticsIdentity,
} from "@/lib/analytics/track";

type SearchCreditsSessionValue = {
  /** True until the first session resolution finishes. */
  booting: boolean;
  signedIn: boolean;
  balance: CreditBalance | null;
  balanceFailed: boolean;
  refresh: () => Promise<CreditBalance | null>;
};

const SearchCreditsSessionContext =
  createContext<SearchCreditsSessionValue | null>(null);

/**
 * Caches Search Credits identity + balance for the browser session.
 * Loads once on full page load / hard refresh, then only again when
 * `notifySearchCreditsUpdated()` fires — not on client-side navigations.
 */
export function SearchCreditsSessionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [booting, setBooting] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [balanceFailed, setBalanceFailed] = useState(false);
  const inflightRef = useRef<Promise<CreditBalance | null> | null>(null);

  const refresh = useCallback(async () => {
    if (inflightRef.current) return inflightRef.current;

    const run = (async (): Promise<CreditBalance | null> => {
      const [auth, hasGuest] = await Promise.all([
        fetchAuth0ProfileState(),
        Promise.resolve(Boolean(readGuestCreditToken())),
      ]);

      if (auth.profile?.sub && auth.profile.email) {
        identifySignedInUser(auth.profile);
      } else {
        resetAnalyticsIdentity();
      }

      if (!auth.profile && !hasGuest) {
        setSignedIn(false);
        setBalance(null);
        setBalanceFailed(false);
        setBooting(false);
        return null;
      }

      // Known session before balance returns — avoid flashing the Sign in CTA.
      setSignedIn(true);
      try {
        const next = await fetchCreditBalance();
        setBalance(next);
        setSignedIn(Boolean(next.authenticated || hasGuest || auth.profile));
        setBalanceFailed(false);
        return next;
      } catch {
        setBalanceFailed(true);
        return null;
      } finally {
        setBooting(false);
      }
    })();

    inflightRef.current = run;
    try {
      return await run;
    } finally {
      inflightRef.current = null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onUpdated = () => {
      void refresh();
    };
    window.addEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SEARCH_CREDITS_UPDATED_EVENT, onUpdated);
    };
  }, [refresh]);

  const value = useMemo(
    () => ({
      booting,
      signedIn,
      balance,
      balanceFailed,
      refresh,
    }),
    [booting, signedIn, balance, balanceFailed, refresh],
  );

  return (
    <SearchCreditsSessionContext.Provider value={value}>
      {children}
    </SearchCreditsSessionContext.Provider>
  );
}

export function useSearchCreditsSession(): SearchCreditsSessionValue {
  const ctx = useContext(SearchCreditsSessionContext);
  if (!ctx) {
    throw new Error(
      "useSearchCreditsSession must be used within SearchCreditsSessionProvider",
    );
  }
  return ctx;
}
