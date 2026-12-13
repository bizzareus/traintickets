import { adminPasswordHeaders } from "@/lib/admin";
import { apiClient } from "@/lib/api";

const BASE_PATH = "/api/admin/marketing/credit-retargeting";

export type CreditRetargetingStats = {
  journeys: number;
  remindersSent: number;
  quotaExtensions: number;
  discountOffers: number;
  converted: number;
  lastRun: {
    startedAt: string;
    status: string;
    emailsSent: number;
  } | null;
};

export type CreditRetargetingJourney = {
  id: string;
  userId: string;
  userName: string;
  email: string;
  anchorRef: string;
  anchorCreatedAt: string;
  anchorStatus: "PENDING" | "PAID" | "FAILED";
  reminderSentAt: string;
  quotaExtendedAt: string | null;
  discountOfferedAt: string | null;
  offerRef: string | null;
  offerAmount: number | null;
  offerPayUrl: string | null;
  converted: boolean;
};

export type CreditRetargetingOverview = {
  stats: CreditRetargetingStats;
  journeys: CreditRetargetingJourney[];
};

export type CreditRetargetingRunResult = {
  scanned: number;
  sent: number;
  skipped: number;
  errors: string[];
};

const adminRequest = () => ({ headers: adminPasswordHeaders() });

export async function fetchCreditRetargetingOverview() {
  const r = await apiClient.get<CreditRetargetingOverview>(
    BASE_PATH,
    adminRequest(),
  );
  return r.data;
}

export async function fetchCreditRetargetingConfig() {
  const r = await apiClient.get<{ enabled: boolean }>(
    `${BASE_PATH}/config`,
    adminRequest(),
  );
  return r.data;
}

export async function updateCreditRetargetingEnabled(enabled: boolean) {
  const r = await apiClient.put<{ enabled: boolean }>(
    `${BASE_PATH}/config`,
    { enabled },
    adminRequest(),
  );
  return r.data;
}

export type CreditRetargetingDiscountLink = {
  offerRef: string;
  offerAmount: number;
  offerPayUrl: string | null;
};

export async function createCreditRetargetingDiscountLink(journeyId: string) {
  const r = await apiClient.post<CreditRetargetingDiscountLink>(
    `${BASE_PATH}/journeys/${encodeURIComponent(journeyId)}/discount-link`,
    {},
    adminRequest(),
  );
  return r.data;
}

export async function runCreditRetargetingNow() {
  const r = await apiClient.post<CreditRetargetingRunResult>(
    `${BASE_PATH}/run-now`,
    {},
    adminRequest(),
  );
  return r.data;
}
