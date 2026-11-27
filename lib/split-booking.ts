import { apiClient } from "@/lib/api";

export interface SplitBookingPassenger {
  name: string;
  age: number;
  gender: "Male" | "Female" | "Transgender";
  berthPreference?: string;
  optBerth?: boolean;
  foodChoice?: "Veg" | "Non-Veg" | "No Food" | "";
  seniorCitizen?: boolean;
}

export interface SplitBookingChildPassenger {
  name: string;
  age: number;
  gender: "Male" | "Female" | "Transgender";
}

export interface SplitBookingLeg {
  from: string;
  to: string;
  travelClass: string;
  fare: number;
  boardingDate: string;
  trainNumber?: string | null;
  trainName?: string | null;
  departureTime?: string | null;
  arrivalTime?: string | null;
  durationMinutes?: number | null;
  availability?: string | null;
}

export interface CreateSplitBookingPayload {
  trainNumber: string;
  trainName?: string;
  fromStationCode: string;
  toStationCode: string;
  journeyDate: string; // YYYY-MM-DD
  travelClass: string;
  quota?: string;
  totalFare: number;
  legs: SplitBookingLeg[];
  passengers: SplitBookingPassenger[];
  childPassengers?: SplitBookingChildPassenger[];
  autoUpgrade?: boolean;
  confirmBerthsOnly?: boolean;
  preferredCoach?: string;
  travelInsurance?: boolean;
  contactMobile: string;
  contactEmail: string;
}

export interface SplitBookingPrice {
  totalFare: number;
  irctcServiceFee: number;
  serviceFee: number;
  paymentGatewayFee: number;
  travelInsuranceFee?: number;
  amount: number;
}

/** Get the same server-side breakdown used to create the payment link. */
export async function fetchSplitBookingQuote(payload: {
  totalFare: number;
  legs: Array<Pick<SplitBookingLeg, "travelClass">>;
  travelInsurance?: boolean;
}): Promise<SplitBookingPrice> {
  const res = await apiClient.post<SplitBookingPrice>(
    "/api/split-booking/quote",
    payload,
  );
  return res.data;
}

export interface SplitBookingLegAvailabilityResult {
  from: string;
  to: string;
  travelClass: string;
  boardingDate: string;
  trainNumber?: string;
  status: string;
  isConfirmed: boolean;
}

export interface SplitBookingAvailabilityResponse {
  available: boolean;
  legs: SplitBookingLegAvailabilityResult[];
  error?: string;
}

/** Pre-checkout availability check using ConfirmTkt API before going to payment. */
export async function checkSplitBookingAvailability(
  payload: {
    trainNumber: string;
    quota?: string;
    legs: Array<
      Pick<SplitBookingLeg, "from" | "to" | "travelClass" | "boardingDate"> & {
        trainNumber?: string | null;
      }
    >;
  },
  signal?: AbortSignal,
): Promise<SplitBookingAvailabilityResponse> {
  const res = await apiClient.post<SplitBookingAvailabilityResponse>(
    "/api/split-booking/check-availability",
    payload,
    { signal },
  );
  return res.data;
}

export interface SplitBookingPaymentResponse extends SplitBookingPrice {
  bookingRef: string;
  bookingMode: "AI" | "MANUAL";
  payUrl: string;
}

export interface SplitBookingStatus extends SplitBookingPrice {
  bookingRef: string;
  trainNumber: string;
  trainName?: string;
  fromStationCode: string;
  toStationCode: string;
  journeyDate: string;
  travelClass: string;
  contactMobile: string;
  contactEmail: string;
  bookingMode: "AI" | "MANUAL";
  paymentStatus: "PENDING" | "PAID" | "FAILED";
  razorpayPaymentId?: string | null;
  payUrl: string | null;
  bookingStatus:
    | "IDLE"
    | "QUEUED"
    | "IN_PROGRESS"
    | "MANUAL_PENDING"
    | "CONFIRMED"
    | "CANCELLED"
    | "FAILED";
  pnrs: string[];
  pnrLeg1?: string | null;
  pnrLeg2?: string | null;
  bookingError?: string | null;
  logs: Array<{ timestamp: string; step: string; message: string }>;
  paidAt?: string | null;
  completedAt?: string | null;
}

/**
 * Creates a split-ticket assisted booking and payment intent.
 */
export async function createSplitBooking(
  payload: CreateSplitBookingPayload,
): Promise<SplitBookingPaymentResponse> {
  const res = await apiClient.post<SplitBookingPaymentResponse>(
    "/api/split-booking/create",
    payload,
  );
  return res.data;
}

/**
 * Fetches status of the booking and payment.
 */
export async function fetchSplitBookingStatus(
  bookingRef: string,
): Promise<SplitBookingStatus> {
  const res = await apiClient.get<SplitBookingStatus>(
    `/api/split-booking/status/${encodeURIComponent(bookingRef)}`,
  );
  return res.data;
}

/**
 * Simulates payment confirmation in development/test environment.
 */
export async function simulateSplitBookingPayment(
  bookingRef: string,
): Promise<SplitBookingStatus> {
  const res = await apiClient.post<SplitBookingStatus>(
    `/api/split-booking/simulate-pay/${encodeURIComponent(bookingRef)}`,
  );
  return res.data;
}

/**
 * Triggers backend booking fulfillment without payment for admin users.
 */
export async function adminBookWithoutPayment(
  bookingRef: string,
  adminPassword?: string,
): Promise<SplitBookingStatus> {
  const pw =
    adminPassword ||
    (typeof window !== "undefined"
      ? window.localStorage.getItem("irctc_keeper_admin_password") || undefined
      : undefined);

  const res = await apiClient.post<SplitBookingStatus>(
    `/api/split-booking/admin/${encodeURIComponent(bookingRef)}/book-without-pay`,
    {},
    {
      headers: pw ? { "x-admin-password": pw } : {},
    },
  );
  return res.data;
}

export interface CancellationBookingDetails extends SplitBookingPrice {
  bookingRef: string;
  trainNumber: string;
  trainName?: string | null;
  fromStationCode: string;
  toStationCode: string;
  journeyDate: string;
  travelClass: string;
  quota: string;
  passengers: {
    adults: Array<{
      name: string;
      age: number;
      gender: string;
      berthPreference?: string;
    }>;
    children?: Array<{ name: string; age: number; gender: string }>;
  };
  legsPayload: Array<{
    from: string;
    to: string;
    travelClass: string;
    fare: number;
  }>;
  bookingStatus: string;
  paymentStatus: string;
  pnrs: string[];
  pnrLeg1?: string | null;
  pnrLeg2?: string | null;
  createdAt: string;
  existingCancellation?: {
    id: string;
    status: "PENDING" | "PROCESSED" | "REJECTED";
    createdAt: string;
  } | null;
}

/**
 * Validates booking reference & mobile number to fetch ticket details for cancellation.
 */
export async function lookupBookingForCancellation(payload: {
  bookingRef: string;
  mobile: string;
}): Promise<CancellationBookingDetails> {
  const res = await apiClient.post<CancellationBookingDetails>(
    "/api/split-booking/cancellation/lookup",
    payload,
  );
  return res.data;
}

/**
 * Submits a cancellation request for a confirmed/in-progress booking.
 */
export async function submitBookingCancellation(payload: {
  bookingRef: string;
  mobile: string;
  reason?: string;
}): Promise<{ success: boolean; requestId: string; message: string }> {
  const res = await apiClient.post<{
    success: boolean;
    requestId: string;
    message: string;
  }>("/api/split-booking/cancellation/request", payload);
  return res.data;
}
