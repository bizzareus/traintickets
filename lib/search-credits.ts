"use client";

import { adminPasswordHeaders, isAdminUser } from "@/lib/admin";
import { apiClient } from "@/lib/api";
import { getAccessToken } from "@auth0/nextjs-auth0/client";

export const SEARCH_CREDITS_EXHAUSTED_CODE = "SEARCH_CREDITS_EXHAUSTED";
export const FREE_SEARCHES_PER_IP = 3;
export const CREDIT_PACK_PRICE_INR = 99;
export const CREDIT_PACK_QUANTITY = 20;
export const CREDIT_PACK_DISCOUNT_PERCENT = 20;

export const discountedCreditPackPrice = (amount: number): number =>
  Math.round((amount * (100 - CREDIT_PACK_DISCOUNT_PERCENT)) / 100);

/**
 * PostHog payload flag.
 * `{ "price": 99, "credits": 15, "bonus": 5, "reason": "Starter pack" }`.
 */
export const SEARCH_CREDITS_BONUS_FLAG_KEY = "search-credits-bonus";
/** Multivariate pricing experiment. Payload matches the bonus flag. */
export const SEARCH_CREDITS_PRICING_FLAG_KEY = "search-credits-pack-pricing";
const MAX_SEARCH_CREDIT_BONUS = 10_000;
const MAX_SEARCH_CREDIT_PACK_PRICE_INR = 100_000;

export type SearchCreditOffer = {
  price: number;
  credits: number;
  bonus: number;
  reason: string;
};

export const DEFAULT_SEARCH_CREDIT_OFFER: SearchCreditOffer = {
  price: CREDIT_PACK_PRICE_INR,
  credits: 15,
  bonus: 5,
  reason: "Starter pack",
};

const positiveInt = (value: unknown, fallback: number, max: number): number => {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(Math.floor(parsed), max);
};

/**
 * Pack price, base credits, and optional bonus from the PostHog payload.
 * Missing or invalid payloads fall back to ₹99 for 15 + 5 bonus (Starter pack).
 * Valid objects missing `price`/`credits` keep ₹99 / 20 credits, and `bonus: 0` adds nothing extra.
 */
export function parseSearchCreditBonus(payload: unknown): SearchCreditOffer {
  let raw = payload;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return DEFAULT_SEARCH_CREDIT_OFFER;
    }
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return DEFAULT_SEARCH_CREDIT_OFFER;
  }
  const record = raw as Record<string, unknown>;
  const bonus = positiveInt(record.bonus, 0, MAX_SEARCH_CREDIT_BONUS);
  const reason =
    bonus > 0 && typeof record.reason === "string"
      ? record.reason.trim().replace(/\s+/g, " ").slice(0, 80)
      : "";
  return {
    price: positiveInt(
      record.price,
      CREDIT_PACK_PRICE_INR,
      MAX_SEARCH_CREDIT_PACK_PRICE_INR,
    ),
    credits: positiveInt(
      record.credits,
      CREDIT_PACK_QUANTITY,
      MAX_SEARCH_CREDIT_BONUS,
    ),
    bonus,
    reason,
  };
}

const GUEST_CREDIT_TOKEN_KEY = "lastberth_search_credit_guest";
export const SEARCH_CREDIT_GUEST_HEADER = "x-search-credit-guest";
const PAYWALL_EXIT_OFFER_KEY = "lastberth_paywall_exit_offer_consumed";
let paywallExitOfferConsumedFallback = false;

export function hasConsumedPaywallExitOffer(): boolean {
  if (typeof window === "undefined") return paywallExitOfferConsumedFallback;
  try {
    return window.localStorage.getItem(PAYWALL_EXIT_OFFER_KEY) === "1";
  } catch {
    return paywallExitOfferConsumedFallback;
  }
}

export function markPaywallExitOfferConsumed(): void {
  if (typeof window === "undefined") {
    paywallExitOfferConsumedFallback = true;
    return;
  }
  try {
    window.localStorage.setItem(PAYWALL_EXIT_OFFER_KEY, "1");
  } catch {
    paywallExitOfferConsumedFallback = true;
  }
}

export function readGuestCreditToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token = localStorage.getItem(GUEST_CREDIT_TOKEN_KEY)?.trim();
    return token || null;
  } catch {
    return null;
  }
}

export function saveGuestCreditToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GUEST_CREDIT_TOKEN_KEY, token);
  } catch {
    /* private mode */
  }
}

export function clearGuestCreditToken(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GUEST_CREDIT_TOKEN_KEY);
  } catch {
    /* private mode */
  }
}

/** Unverified email/phone sign-in for the credits wallet. */
export async function signInWithContact(args: { contact: string }): Promise<{
  sessionToken: string;
  user: { id: string; email: string | null; phone: string | null };
}> {
  const r = await apiClient.post<{
    sessionToken: string;
    user: { id: string; email: string | null; phone: string | null };
  }>("/api/search-credits/session", { contact: args.contact });
  saveGuestCreditToken(r.data.sessionToken);
  notifySearchCreditsUpdated();
  return r.data;
}

export async function signOutContactSession(): Promise<void> {
  try {
    await apiClient.post(
      "/api/search-credits/session/logout",
      {},
      { headers: await authHeaders(), validateStatus: (s) => s < 500 },
    );
  } finally {
    clearGuestCreditToken();
    notifySearchCreditsUpdated();
  }
}

export type CreditBalance = {
  authenticated: boolean;
  /** Paid on this browser without Auth0. Credits sit on an unclaimed mobile. */
  guest?: boolean;
  freeUsed: number;
  freeRemaining: number;
  freeResetsAt?: string | null;
  paidBalance: number;
  totalPurchased?: number;
  pendingBonusCredits?: number;
  enforced?: boolean;
  adminBypass?: boolean;
  user?: {
    id: string;
    email: string | null;
    phone: string | null;
    name: string | null;
  } | null;
};

export type ExhaustionInfo = {
  freeRemaining: number;
  freeResetsAt?: string | null;
  paidBalance: number;
};

const FREE_RESET_FALLBACK = "every Monday at 12:00 am IST";

/** IST date and time of the next weekly refresh, or null when unknown. */
export function formatFreeResetAt(freeResetsAt?: string | null): string | null {
  const resetsAt = freeResetsAt ? new Date(freeResetsAt) : null;
  if (!resetsAt || Number.isNaN(resetsAt.getTime())) return null;
  return resetsAt.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
    timeZoneName: "short",
  });
}

/** Wallet note: when the 3 free searches come back. */
export function describeFreeReset(freeResetsAt?: string | null): string {
  const when = formatFreeResetAt(freeResetsAt);
  return when
    ? `Free searches refresh on ${when}.`
    : `Free searches refresh ${FREE_RESET_FALLBACK}.`;
}

/** Paywall line: wait for the weekly refresh, or buy a pack to search now. */
export function freeSearchRefreshOffer(freeResetsAt?: string | null): string {
  const when = formatFreeResetAt(freeResetsAt);
  const refresh = when
    ? `Your free searches refresh on ${when}`
    : `Your free searches refresh ${FREE_RESET_FALLBACK}`;
  return `${refresh}. Buy a credit pack now to search before then.`;
}

type ExhaustionBody = Partial<ExhaustionInfo> & { code?: string };

const toExhaustionInfo = (d: ExhaustionBody | undefined): ExhaustionInfo => ({
  freeRemaining: d?.freeRemaining ?? 0,
  freeResetsAt: d?.freeResetsAt ?? null,
  paidBalance: d?.paidBalance ?? 0,
});

export type Auth0ProfileSummary = {
  sub?: string;
  name?: string;
  email?: string;
  phone_number?: string;
};

export type Auth0ProfileState = {
  authConfigured: boolean;
  profile: Auth0ProfileSummary | null;
};

let inflightProfileProbe: Promise<Auth0ProfileState> | null = null;

/**
 * Probes `/auth/profile` with `cache: "no-store"` (coalescing concurrent calls).
 * Distinguishes between "Auth0 active, guest user" (204 without `X-Auth0-Configured: false`)
 * vs "Auth0 unconfigured/unmocked" (`X-Auth0-Configured: false` or 404/network error).
 */
export async function fetchAuth0ProfileState(): Promise<Auth0ProfileState> {
  if (typeof window === "undefined") {
    return { authConfigured: false, profile: null };
  }
  if (!inflightProfileProbe) {
    inflightProfileProbe = fetch("/auth/profile", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (resp): Promise<Auth0ProfileState> => {
        if (resp.status === 200) {
          const profile = (await resp
            .json()
            .catch(() => null)) as Auth0ProfileSummary | null;
          return { authConfigured: true, profile };
        }
        if (resp.status === 204) {
          const configured = resp.headers.get("x-auth0-configured") !== "false";
          return { authConfigured: configured, profile: null };
        }
        return { authConfigured: false, profile: null };
      })
      .catch(() => ({ authConfigured: false, profile: null }))
      .finally(() => {
        inflightProfileProbe = null;
      });
  }
  return inflightProfileProbe;
}

export async function fetchAuth0ProfileSafe(): Promise<Auth0ProfileSummary | null> {
  const state = await fetchAuth0ProfileState();
  return state.profile;
}

/** Null when signed out (or the session endpoint is unreachable). */
export async function getAccessTokenSafe(): Promise<string | null> {
  try {
    const profile = await fetchAuth0ProfileSafe();
    if (!profile) return null;
    return await getAccessToken();
  } catch {
    return null;
  }
}

export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessTokenSafe();
  if (token) return { Authorization: `Bearer ${token}` };
  const guest = readGuestCreditToken();
  return guest ? { [SEARCH_CREDIT_GUEST_HEADER]: guest } : {};
}

export function newSearchRequestId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export async function fetchCreditBalance(): Promise<CreditBalance> {
  const r = await apiClient.get<CreditBalance>("/api/search-credits/balance", {
    headers: await authHeaders(),
    validateStatus: (s) => s < 500,
  });
  if (r.status >= 400) {
    throw new Error(`Failed to load credit balance (${r.status})`);
  }
  return r.data;
}

/**
 * Admit a cached preview (shows instantly, charged as a completed search).
 * Throws ExhaustedError when the paywall must open.
 */
export async function admitCachedPreview(args: {
  trainNumber: string;
  from: string;
  to: string;
  date: string;
  classes?: string[];
  quota?: string;
}): Promise<{ requestId: string; source: string }> {
  try {
    const r = await apiClient.post(
      "/api/search-credits/admit",
      {
        searchRequestId: newSearchRequestId(),
        trainNumber: args.trainNumber,
        from: args.from,
        to: args.to,
        date: args.date,
        ...(args.classes && args.classes.length > 0
          ? { classes: args.classes }
          : {}),
        ...(args.quota ? { quota: args.quota } : {}),
        markCompleted: true,
      },
      {
        headers: await authHeaders(),
        validateStatus: (s) => s === 402 || (s >= 200 && s < 300),
      },
    );
    if (r.status === 402) {
      throw normalizeCreditsError({ response: { status: 402, data: r.data } });
    }
    return r.data;
  } catch (err) {
    throw normalizeCreditsError(err);
  }
}

export class ExhaustedError extends Error {
  info: ExhaustionInfo;
  constructor(info: ExhaustionInfo) {
    super(
      `You've used your ${FREE_SEARCHES_PER_IP} free searches. They refresh weekly. Get ${CREDIT_PACK_QUANTITY} search credits for ₹${CREDIT_PACK_PRICE_INR}.`,
    );
    this.name = "ExhaustedError";
    this.info = info;
  }
}

/** Map an axios/fetch 402 with our code to ExhaustedError; else rethrow. */
export function normalizeCreditsError(err: unknown): unknown {
  const status = (err as { response?: { status?: number } })?.response?.status;
  const data = (err as { response?: { data?: unknown } })?.response?.data as
    ExhaustionBody | undefined;
  if (status === 402 && data?.code === SEARCH_CREDITS_EXHAUSTED_CODE) {
    return new ExhaustedError(toExhaustionInfo(data));
  }
  if (err instanceof Response) return err;
  return err;
}

/** Read a 402 JSON denial from a raw fetch() stream call. */
export async function throwIfExhaustedResponse(resp: Response): Promise<void> {
  if (resp.status !== 402) return;
  let info = toExhaustionInfo(undefined);
  try {
    const j = (await resp.json()) as ExhaustionBody;
    if (j.code === SEARCH_CREDITS_EXHAUSTED_CODE) info = toExhaustionInfo(j);
  } catch {
    /* non-JSON 402 — still exhausted */
  }
  throw new ExhaustedError(info);
}

export type PurchaseStatus = {
  purchaseRef: string;
  status: "PENDING" | "PAID" | "FAILED";
  amount: number;
  credits: number;
  bonusCredits?: number;
  bonusReason?: string | null;
  paidAt: string | null;
  balance: number;
  totalPurchased: number;
};

export async function createCreditPurchase(args: {
  contactEmail?: string;
  contactMobile?: string;
  posthogDistinctId?: string;
  posthogAnonDistinctId?: string;
  exitDiscount?: boolean;
}): Promise<{
  purchaseRef: string;
  payUrl: string;
  amount: number;
  credits: number;
  bonusCredits?: number;
  bonusReason?: string | null;
  guestToken?: string;
  needsSignIn?: boolean;
}> {
  const r = await apiClient.post(
    "/api/search-credits/purchases",
    {
      ...(args.contactEmail ? { contactEmail: args.contactEmail } : {}),
      ...(args.contactMobile ? { contactMobile: args.contactMobile } : {}),
      ...(args.posthogDistinctId
        ? { posthogDistinctId: args.posthogDistinctId }
        : {}),
      ...(args.posthogAnonDistinctId
        ? { posthogAnonDistinctId: args.posthogAnonDistinctId }
        : {}),
      ...(args.exitDiscount === true ? { exitDiscount: true } : {}),
    },
    { headers: await authHeaders() },
  );
  return r.data;
}

export type CreditCheckout = PurchaseStatus & { payUrl: string | null };

/** Email checkout. Token authorizes the stored Muzobox link for this purchase. */
export async function fetchCreditCheckout(
  purchaseRef: string,
  token: string,
): Promise<CreditCheckout> {
  const r = await apiClient.get<CreditCheckout>(
    `/api/search-credits/purchases/${encodeURIComponent(purchaseRef)}/checkout`,
    { params: { t: token } },
  );
  return r.data;
}

export async function fetchPurchaseStatus(
  purchaseRef: string,
): Promise<PurchaseStatus> {
  const r = await apiClient.get<PurchaseStatus>(
    `/api/search-credits/purchases/${encodeURIComponent(purchaseRef)}`,
    { headers: await authHeaders() },
  );
  return r.data;
}

export async function verifyPurchase(
  purchaseRef: string,
): Promise<PurchaseStatus> {
  const r = await apiClient.post<PurchaseStatus>(
    `/api/search-credits/purchases/${encodeURIComponent(purchaseRef)}/verify`,
    {},
    { headers: await authHeaders() },
  );
  return r.data;
}

/** Include cookies for streaming fetch() calls only when an admin session exists. */
export function creditsFetchCredentials(): RequestCredentials {
  return isAdminUser() ? "include" : "same-origin";
}

export type PendingCreditResume =
  | {
      kind: "train_scan";
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      fromName?: string;
      toName?: string;
      classes?: string[];
      createdAt: number;
    }
  | {
      kind: "cached_preview";
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      fromName?: string;
      toName?: string;
      classes?: string[];
      createdAt: number;
    }
  | {
      kind: "best_trains";
      from: string;
      to: string;
      date: string;
      fromName?: string;
      toName?: string;
      classes?: string[];
      createdAt: number;
    }
  | {
      kind: "auto_search_card";
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      createdAt: number;
    }
  | {
      kind: "pnr_alt";
      pnr: string;
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      createdAt: number;
    };

export type PendingCreditResumeInput =
  | Omit<Extract<PendingCreditResume, { kind: "train_scan" }>, "createdAt">
  | Omit<Extract<PendingCreditResume, { kind: "cached_preview" }>, "createdAt">
  | Omit<Extract<PendingCreditResume, { kind: "best_trains" }>, "createdAt">
  | Omit<
      Extract<PendingCreditResume, { kind: "auto_search_card" }>,
      "createdAt"
    >
  | Omit<Extract<PendingCreditResume, { kind: "pnr_alt" }>, "createdAt">;

const PENDING_RESUME_KEY = "lastberth_pending_credit_action";
const LAST_RETURN_URL_KEY = "lastberth_search_credits_return_to";
const RESUME_TTL_MS = 30 * 60 * 1000;

export function savePendingCreditResume(
  action: PendingCreditResumeInput,
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PendingCreditResume = { ...action, createdAt: Date.now() };
    window.sessionStorage.setItem(PENDING_RESUME_KEY, JSON.stringify(payload));
  } catch {
    /* ignore storage failures */
  }
}

export function peekPendingCreditResume(): PendingCreditResume | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_RESUME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCreditResume | null;
    if (!parsed || typeof parsed.createdAt !== "number") {
      window.sessionStorage.removeItem(PENDING_RESUME_KEY);
      return null;
    }
    if (Date.now() - parsed.createdAt > RESUME_TTL_MS) {
      window.sessionStorage.removeItem(PENDING_RESUME_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function consumePendingCreditResume(): PendingCreditResume | null {
  const item = peekPendingCreditResume();
  clearPendingCreditResume();
  return item;
}

export function clearPendingCreditResume(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_RESUME_KEY);
  } catch {
    /* ignore */
  }
}

export function saveLastReturnToUrl(url?: string): void {
  if (typeof window === "undefined") return;
  try {
    const target =
      url ?? `${window.location.pathname}${window.location.search}`;
    if (!target.startsWith("/") || target.startsWith("//")) return;
    window.sessionStorage.setItem(
      LAST_RETURN_URL_KEY,
      JSON.stringify({ url: target, createdAt: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

export function peekLastReturnToUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_RETURN_URL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: string; createdAt?: number };
    if (
      !parsed?.url ||
      !parsed.url.startsWith("/") ||
      parsed.url.startsWith("//") ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > RESUME_TTL_MS
    ) {
      window.sessionStorage.removeItem(LAST_RETURN_URL_KEY);
      return null;
    }
    return parsed.url;
  } catch {
    return null;
  }
}

export type CreditHistoryPurchase = {
  purchaseRef: string;
  amount: number;
  creditQuantity: number;
  currency: string;
  status: "PENDING" | "PAID" | "FAILED";
  paidAt: string | null;
  createdAt: string;
};

export type CreditHistorySearch = {
  requestId: string;
  trainNumber: string;
  fromStation: string;
  toStation: string;
  journeyDate: string;
  source: "FREE" | "PAID";
  outcome: "PENDING" | "SUCCESS" | "FAILED";
  debitStatus: "PENDING_DEBIT" | "SETTLED" | "SKIPPED" | "OVER_LIMIT_UNCHARGED";
  createdAt: string;
};

export type SearchCreditsHistoryResponse = {
  balance: number;
  totalPurchased: number;
  user: { phone: string | null; email: string | null } | null;
  purchases: CreditHistoryPurchase[];
  searches: CreditHistorySearch[];
};

export type WalletActivityItem =
  | {
      kind: "purchase";
      id: string;
      createdAt: string;
      purchase: CreditHistoryPurchase;
    }
  | {
      kind: "search";
      id: string;
      createdAt: string;
      search: CreditHistorySearch;
    };

/** Merge purchases and searches newest-first for the unified wallet activity feed. */
export function mergeWalletActivity(
  purchases: CreditHistoryPurchase[],
  searches: CreditHistorySearch[],
): WalletActivityItem[] {
  const items: WalletActivityItem[] = [
    ...purchases.map((purchase) => ({
      kind: "purchase" as const,
      id: `purchase-${purchase.purchaseRef}`,
      createdAt: purchase.createdAt,
      purchase,
    })),
    ...searches.map((search) => ({
      kind: "search" as const,
      id: `search-${search.requestId}`,
      createdAt: search.createdAt,
      search,
    })),
  ];
  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function fetchSearchCreditsHistory(): Promise<SearchCreditsHistoryResponse> {
  const r = await apiClient.get<SearchCreditsHistoryResponse>(
    "/api/search-credits/history",
    { headers: await authHeaders() },
  );
  return r.data;
}

export type AdminSearchCreditsOverview = {
  enforced: boolean;
  summary: {
    walletsCount: number;
    totalCreditsRemaining: number;
    totalCreditsPurchased: number;
    paidPurchases: number;
    pendingPurchases: number;
    usageBreakdown: Array<{
      source: string;
      outcome: string;
      count: number;
    }>;
  };
  wallets: Array<{
    id: string;
    userId: string;
    balance: number;
    totalPurchased: number;
    updatedAt: string;
    user: {
      id: string;
      phone: string | null;
      email: string | null;
      name: string | null;
    };
  }>;
  purchases: Array<{
    id: string;
    purchaseRef: string;
    userId: string;
    amount: number;
    creditQuantity: number;
    currency: string;
    status: string;
    paidAt: string | null;
    createdAt: string;
    user: { phone: string | null; email: string | null } | null;
  }>;
  ipQuotas: Array<{
    id: string;
    ipHash: string;
    freeUsed: number;
    updatedAt: string;
  }>;
  recentSearches: Array<{
    id: string;
    requestId: string;
    userId: string | null;
    ipHash: string;
    trainNumber: string;
    fromStation: string;
    toStation: string;
    journeyDate: string;
    source: string;
    outcome: string;
    debitStatus: string;
    error: string | null;
    createdAt: string;
  }>;
};

export async function fetchAdminSearchCreditsOverview(): Promise<AdminSearchCreditsOverview> {
  const r = await apiClient.get<AdminSearchCreditsOverview>(
    "/api/search-credits/admin/overview",
    { headers: adminPasswordHeaders() },
  );
  return r.data;
}

export async function grantAdminSearchCredits(
  userId: string,
  credits: number,
): Promise<{
  userId: string;
  balance: number;
  totalPurchased: number;
  emailed?: boolean;
}> {
  const r = await apiClient.post(
    `/api/search-credits/admin/wallets/${encodeURIComponent(userId)}/grant`,
    { credits },
    { headers: adminPasswordHeaders() },
  );
  return r.data;
}

export const SEARCH_CREDITS_UPDATED_EVENT = "lastberth:search-credits-updated";

export function notifySearchCreditsUpdated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SEARCH_CREDITS_UPDATED_EVENT));
}

export function buildAuthLoginUrl(returnTo: string): string {
  return `/auth/${"login"}?returnTo=${encodeURIComponent(returnTo || "/")}`;
}

export function buildAuthLogoutUrl(): string {
  return `/auth/${"logout"}`;
}

export async function dismissBonusCreditsNotice(): Promise<void> {
  await apiClient.post(
    "/api/search-credits/bonus-notice/dismiss",
    {},
    { headers: await authHeaders() },
  );
}

export async function resetAdminIpQuota(
  ipHash: string,
): Promise<{ id: string; ipHash: string; freeUsed: number }> {
  const r = await apiClient.post(
    `/api/search-credits/admin/ip-quotas/${encodeURIComponent(ipHash)}/reset`,
    {},
    { headers: adminPasswordHeaders() },
  );
  return r.data;
}
