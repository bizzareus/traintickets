"use client";

import React, { useState, useEffect, useRef, useCallback, useId } from "react";
import { isAxiosError } from "axios";
import moment from "moment";
import {
  X,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Train,
  ArrowLeft,
  ArrowRight,
  MessageCircle,
} from "lucide-react";
import {
  createSplitBooking,
  fetchSplitBookingStatus,
  simulateSplitBookingPayment,
  adminBookWithoutPayment,
  checkSplitBookingAvailability,
  type CreateSplitBookingPayload,
  type SplitBookingLeg,
  type SplitBookingPassenger,
  type SplitBookingPaymentResponse,
  type SplitBookingStatus,
} from "@/lib/split-booking";
import { isAdminUser } from "@/lib/admin";
import { apiClient } from "@/lib/api";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { openSupportChat } from "@/lib/supportChat";
import { getStoredContact, saveStoredContact } from "@/lib/contact";
import {
  BERTH_OPTIONS,
  FOOD_OPTIONS,
  createDefaultPassenger,
  getStoredBookingPassenger,
  saveStoredBookingPassenger,
} from "@/lib/bookingPassenger";
import { MuzoboxPaymentFrame } from "@/components/payments/MuzoboxPaymentFrame";
import { BookingPriceBreakdown } from "./BookingPriceBreakdown";
import { calculatePayableTotal, formatBookingAmount } from "@/lib/bookingPrice";
import { extract10DigitIndianMobile, isValidEmail } from "@/lib/validation";
import { formatLegDate, formatTimeAmPm } from "./alternatePathHelpers";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";

export interface SplitTicketBookingModalProps {
  open: boolean;
  onClose: () => void;
  trainNumber: string;
  trainName?: string;
  journeyDate: string;
  fromStationCode: string;
  toStationCode: string;
  travelClass: string;
  quota?: string;
  totalFare: number;
  legs: SplitBookingLeg[];
  initialPassenger?: SplitBookingPassenger;
  initialMobile?: string;
  initialEmail?: string;
  initialAutoUpgrade?: boolean;
  initialConfirmBerthsOnly?: boolean;
  initialPreferredCoach?: string;
  initialTravelInsurance?: boolean;
  existingBookingRef?: string;
  existingPayUrl?: string | null;
}

type ModalStep = "passenger_details" | "payment" | "booking_in_progress";

export function SplitTicketBookingModal({
  open,
  onClose,
  trainNumber,
  trainName,
  journeyDate,
  fromStationCode,
  toStationCode,
  travelClass,
  quota = "GN",
  totalFare,
  legs,
  initialPassenger,
  initialMobile,
  initialEmail,
  initialAutoUpgrade,
  initialConfirmBerthsOnly,
  initialPreferredCoach,
  initialTravelInsurance,
  existingBookingRef,
  existingPayUrl,
}: SplitTicketBookingModalProps) {
  const formId = useId();
  const detailsEditedRef = useRef(false);
  const [step, setStep] = useState<ModalStep>("passenger_details");
  useLockBodyScroll(open);

  // Step 1: Single passenger details state (booking engine supports 1 passenger)
  const [passengers, setPassengers] = useState<SplitBookingPassenger[]>([
    initialPassenger ?? createDefaultPassenger(),
  ]);
  const [autoUpgrade, setAutoUpgrade] = useState(
    initialAutoUpgrade !== undefined ? initialAutoUpgrade : true,
  );
  const [confirmBerthsOnly, setConfirmBerthsOnly] = useState(
    Boolean(initialConfirmBerthsOnly),
  );
  const [preferredCoach, setPreferredCoach] = useState(
    initialPreferredCoach ?? "",
  );
  const [travelInsurance, setTravelInsurance] = useState(
    initialTravelInsurance !== undefined ? initialTravelInsurance : true,
  );
  const [mobile, setMobile] = useState(initialMobile ?? "");
  const [email, setEmail] = useState(initialEmail ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminPasswordModal, setShowAdminPasswordModal] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  // Step 2: Payment state
  const [paymentData, setPaymentData] =
    useState<SplitBookingPaymentResponse | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const submittedPayloadRef = useRef<string | null>(null);

  // Step 3: Fulfillment status
  const [bookingStatus, setBookingStatus] = useState<SplitBookingStatus | null>(
    null,
  );
  const [bookingDelayed, setBookingDelayed] = useState(false);
  const activePaymentRef = useRef<string | null>(null);
  const pollingRef = useRef<string | null>(null);
  const bookingConfirmed = bookingStatus?.bookingStatus === "CONFIRMED";
  const bookingFailed = bookingStatus?.bookingStatus === "FAILED";
  const paymentFailed = bookingStatus?.paymentStatus === "FAILED";
  const recordedPnrs = bookingStatus?.pnrs ?? [
    bookingStatus?.pnrLeg1,
    bookingStatus?.pnrLeg2,
  ];
  const price = bookingStatus ?? paymentData;
  const selectedTravelClasses = [
    ...new Set(legs.map((leg) => leg.travelClass)),
  ];
  const paymentBreakdown = price && (
    <BookingPriceBreakdown
      price={price}
      travelInsurance={travelInsurance}
      legCount={legs.length}
    />
  );

  const handleClose = useCallback(() => {
    setShowPaymentModal(false);
    trackAnalyticsEvent({
      name: "split_booking_modal_closed",
      properties: {
        train_number: trainNumber,
        step,
      },
    });
    onClose();
  }, [trainNumber, step, onClose]);

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      setStep("passenger_details");
      detailsEditedRef.current = false;
      setShowPaymentModal(false);
      submittedPayloadRef.current = null;
      setPassengers([
        initialPassenger ??
          getStoredBookingPassenger() ??
          createDefaultPassenger(),
      ]);
      const contact = getStoredContact();
      setMobile(initialMobile ?? contact.mobile);
      setEmail(initialEmail ?? contact.email);
      if (existingBookingRef && existingPayUrl) {
        setPaymentData({
          bookingRef: existingBookingRef,
          bookingMode: "AI",
          payUrl: existingPayUrl,
          totalFare,
          serviceFee: 0,
          irctcServiceFee: 0,
          paymentGatewayFee: 0,
          travelInsuranceFee: 0,
          amount: totalFare,
        });
      } else {
        setPaymentData(null);
      }
      setBookingStatus(null);
      setBookingDelayed(false);
      setFormError(null);
      setIsSubmitting(false);
      setIsCheckingAvailability(false);
      setAutoUpgrade(
        initialAutoUpgrade !== undefined ? initialAutoUpgrade : true,
      );
      setConfirmBerthsOnly(Boolean(initialConfirmBerthsOnly));
      setPreferredCoach(initialPreferredCoach ?? "");
      setTravelInsurance(
        initialTravelInsurance !== undefined ? initialTravelInsurance : true,
      );
      setIsAdmin(isAdminUser());
      setShowAdminPasswordModal(false);
      setAdminPasswordInput("");
      setAdminAuthError(null);
      trackAnalyticsEvent({
        name: "split_booking_modal_opened",
        properties: {
          train_number: trainNumber,
          train_name: trainName,
          journey_date: journeyDate,
          from_code: fromStationCode,
          to_code: toStationCode,
          travel_class: travelClass,
          total_fare: totalFare,
          leg_count: legs.length,
        },
      });
    }
  }, [
    open,
    trainNumber,
    trainName,
    journeyDate,
    fromStationCode,
    toStationCode,
    travelClass,
    totalFare,
    legs.length,
    initialPassenger,
    initialMobile,
    initialEmail,
    initialAutoUpgrade,
    initialConfirmBerthsOnly,
    initialPreferredCoach,
    initialTravelInsurance,
    existingBookingRef,
    existingPayUrl,
  ]);

  useEffect(() => {
    if (!open || step !== "passenger_details" || !detailsEditedRef.current) {
      return;
    }
    saveStoredBookingPassenger(passengers[0]);
    saveStoredContact({ email, mobile });
  }, [open, step, passengers, email, mobile]);

  // Handle passenger input changes
  const updatePassenger = (
    index: number,
    field: keyof SplitBookingPassenger,
    value: unknown,
  ) => {
    detailsEditedRef.current = true;
    setPassengers((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleBookingApiError = (err: unknown, fallbackMessage: string) => {
    const responseMessage = isAxiosError<{ message?: string | string[] }>(err)
      ? err.response?.data?.message
      : undefined;
    const msg = responseMessage
      ? Array.isArray(responseMessage)
        ? responseMessage.join("; ")
        : responseMessage
      : err instanceof Error
        ? err.message
        : fallbackMessage;
    trackAnalyticsEvent({
      name: "split_booking_intent_failed",
      properties: {
        train_number: trainNumber,
        error: msg,
      },
    });
    setFormError(msg);
  };

  const validatePassengerForm = (): CreateSplitBookingPayload | null => {
    setFormError(null);

    const cleanMobile = extract10DigitIndianMobile(mobile);
    if (!cleanMobile) {
      setFormError("Please enter a valid 10-digit mobile number");
      return null;
    }
    if (!isValidEmail(email)) {
      setFormError("Please enter a valid email address");
      return null;
    }

    if (passengers.length !== 1) {
      setFormError(
        "The booking engine currently supports only 1 passenger per booking.",
      );
      return null;
    }

    const p = passengers[0];
    if (!p.name.trim() || p.name.trim().length < 2) {
      setFormError("Please enter a valid name for the passenger");
      return null;
    }
    if (!Number.isInteger(p.age) || p.age < 5 || p.age > 125) {
      setFormError("Please enter a valid age (5-125) for the passenger");
      return null;
    }

    return {
      trainNumber,
      trainName,
      fromStationCode,
      toStationCode,
      journeyDate,
      travelClass,
      quota,
      totalFare,
      legs: legs.map((l) => ({
        from: l.from,
        to: l.to,
        travelClass: l.travelClass,
        boardingDate: l.boardingDate,
        fare: l.fare,
        ...(l.trainNumber ? { trainNumber: l.trainNumber } : {}),
        departureTime: l.departureTime,
        arrivalTime: l.arrivalTime,
        durationMinutes: l.durationMinutes,
        availability: l.availability,
      })),
      passengers: [{ ...p, name: p.name.trim() }],
      childPassengers: [],
      autoUpgrade,
      confirmBerthsOnly,
      preferredCoach: preferredCoach.trim().toUpperCase() || undefined,
      travelInsurance,
      contactMobile: cleanMobile,
      contactEmail: email.trim(),
    };
  };

  // Submit passenger details -> create payment
  const handleProceedToPayment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    const payload = validatePassengerForm();
    if (!payload) return;

    setIsSubmitting(true);
    setIsCheckingAvailability(true);
    setFormError(null);
    try {
      // Run live ConfirmTkt availability check before proceeding to payment
      const checkResult = await checkSplitBookingAvailability({
        trainNumber,
        quota,
        legs: payload.legs.map((l) => ({
          from: l.from,
          to: l.to,
          trainNumber: l.trainNumber,
          travelClass: l.travelClass,
          boardingDate: l.boardingDate,
        })),
      });

      if (!checkResult.available) {
        setFormError(
          checkResult.error ||
            "One or more legs are no longer confirmed. Please select another route or train.",
        );
        setIsCheckingAvailability(false);
        setIsSubmitting(false);
        return;
      }

      setIsCheckingAvailability(false);

      const payloadKey = JSON.stringify(payload);
      if (paymentData) {
        // A link may have been paid while the passenger was reviewing details.
        const status = await fetchSplitBookingStatus(paymentData.bookingRef);
        setBookingStatus(status);
        if (status.paymentStatus === "PAID") {
          setStep("booking_in_progress");
          return;
        }
        if (
          status.paymentStatus === "PENDING" &&
          status.payUrl === paymentData.payUrl &&
          submittedPayloadRef.current === payloadKey
        ) {
          setStep("payment");
          return;
        }
      }

      trackAnalyticsEvent({
        name: "split_booking_details_submitted",
        properties: {
          train_number: trainNumber,
          passenger_count: 1,
          total_fare: totalFare,
        },
      });

      const payment = await createSplitBooking(payload);
      trackAnalyticsEvent({
        name: "split_booking_payment_initiated",
        properties: {
          bookingRef: payment.bookingRef,
          amount: payment.amount,
          service_fee: payment.serviceFee,
          total_fare: payment.totalFare,
        },
      });
      setPaymentData(payment);
      submittedPayloadRef.current = payloadKey;
      setBookingStatus(null);
      setStep("payment");
    } catch (err: unknown) {
      handleBookingApiError(err, "Failed to create booking intent");
    } finally {
      setIsCheckingAvailability(false);
      setIsSubmitting(false);
    }
  };

  // Admin bypass handler: triggers backend booking directly without payment
  const handleAdminBookWithoutPay = async (
    adminPwOverride?: string,
    explicitBookingRef?: string,
  ) => {
    const targetRef = explicitBookingRef || paymentData?.bookingRef;
    if (!targetRef) return;
    try {
      setIsSubmitting(true);
      setFormError(null);
      const st = await adminBookWithoutPayment(targetRef, adminPwOverride);
      setBookingStatus(st);
      setShowPaymentModal(false);
      setShowAdminPasswordModal(false);
      setStep("booking_in_progress");
      trackAnalyticsEvent({
        name: "split_booking_admin_bypass_triggered",
        properties: {
          bookingRef: targetRef,
          train_number: trainNumber,
        },
      });
    } catch (err: unknown) {
      if (isAxiosError(err) && err.response?.status === 401) {
        setShowAdminPasswordModal(true);
        return;
      }
      handleBookingApiError(err, "Admin booking failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Admin 1-click booking directly from Step 1
  const handleDirectAdminBookFromStep1 = async () => {
    if (isSubmitting) return;
    const payload = validatePassengerForm();
    if (!payload) return;

    setIsSubmitting(true);
    setIsCheckingAvailability(true);
    setFormError(null);
    try {
      const checkResult = await checkSplitBookingAvailability({
        trainNumber,
        quota,
        legs: payload.legs.map((l) => ({
          from: l.from,
          to: l.to,
          trainNumber: l.trainNumber,
          travelClass: l.travelClass,
          boardingDate: l.boardingDate,
        })),
      });

      if (!checkResult.available) {
        setFormError(
          checkResult.error ||
            "One or more legs are no longer confirmed. Admin booking halted.",
        );
        setIsCheckingAvailability(false);
        setIsSubmitting(false);
        return;
      }

      setIsCheckingAvailability(false);
      const payment = await createSplitBooking(payload);
      setPaymentData(payment);
      submittedPayloadRef.current = JSON.stringify(payload);
      await handleAdminBookWithoutPay(undefined, payment.bookingRef);
    } catch (err: unknown) {
      handleBookingApiError(err, "Failed to initiate admin booking");
    } finally {
      setIsCheckingAvailability(false);
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    activePaymentRef.current = open ? (paymentData?.bookingRef ?? null) : null;
    return () => {
      activePaymentRef.current = null;
    };
  }, [open, paymentData?.bookingRef]);

  // Ignore stale responses and avoid overlapping server-to-server verifications.
  const pollStatus = useCallback(async () => {
    const bookingRef = paymentData?.bookingRef;
    if (
      !bookingRef ||
      activePaymentRef.current !== bookingRef ||
      pollingRef.current === bookingRef
    )
      return;
    pollingRef.current = bookingRef;
    try {
      const st = await fetchSplitBookingStatus(bookingRef);
      if (activePaymentRef.current !== bookingRef) return;
      setBookingStatus(st);

      if (st.paymentStatus === "PAID" && step === "payment") {
        setShowPaymentModal(false);
        setStep("booking_in_progress");
        trackAnalyticsEvent({
          name: "split_booking_payment_confirmed",
          properties: {
            bookingRef: st.bookingRef,
            amount: st.amount,
          },
        });
      }
    } catch {
      // transient polling error
    } finally {
      if (pollingRef.current === bookingRef) pollingRef.current = null;
    }
  }, [paymentData?.bookingRef, step]);

  useEffect(() => {
    if (
      !open ||
      paymentFailed ||
      bookingConfirmed ||
      bookingFailed ||
      step === "passenger_details"
    )
      return;
    void pollStatus();
    const interval = setInterval(() => void pollStatus(), 2500);
    return () => clearInterval(interval);
  }, [open, step, pollStatus, paymentFailed, bookingConfirmed, bookingFailed]);

  useEffect(() => {
    if (
      !open ||
      step !== "booking_in_progress" ||
      bookingConfirmed ||
      bookingFailed
    )
      return;
    // Use the saved payment time so repeated status polls do not reset the wait.
    const paidAt = moment(bookingStatus?.paidAt ?? undefined);
    const delayMs = paidAt.isValid()
      ? Math.max(0, paidAt.add(5, "minutes").diff(moment()))
      : 5 * 60 * 1000;
    const timer = setTimeout(() => setBookingDelayed(true), delayMs);
    return () => clearTimeout(timer);
  }, [open, step, bookingConfirmed, bookingFailed, bookingStatus?.paidAt]);

  const trackedTerminalStatus = useRef<string | null>(null);
  useEffect(() => {
    if (!bookingStatus?.bookingRef) {
      trackedTerminalStatus.current = null;
      return;
    }
    const terminalKey = `${bookingStatus.bookingRef}:${bookingStatus.bookingStatus}`;
    if (trackedTerminalStatus.current === terminalKey) return;

    if (bookingStatus.bookingStatus === "CONFIRMED") {
      trackedTerminalStatus.current = terminalKey;
      trackAnalyticsEvent({
        name: "split_booking_confirmed",
        properties: {
          bookingRef: bookingStatus.bookingRef,
          train_number: trainNumber,
          leg_count: legs.length,
        },
      });
    } else if (bookingStatus.bookingStatus === "FAILED") {
      trackedTerminalStatus.current = terminalKey;
      trackAnalyticsEvent({
        name: "split_booking_failed",
        properties: {
          bookingRef: bookingStatus.bookingRef,
          train_number: trainNumber,
          error: bookingStatus.bookingError || undefined,
        },
      });
    }
  }, [bookingStatus, trainNumber, legs.length]);

  // Dev simulation handler
  const handleSimulatePayment = async () => {
    if (!paymentData?.bookingRef) return;
    try {
      setIsSubmitting(true);
      trackAnalyticsEvent({
        name: "split_booking_simulation_triggered",
        properties: {
          bookingRef: paymentData.bookingRef,
        },
      });
      const st = await simulateSplitBookingPayment(paymentData.bookingRef);
      setBookingStatus(st);
      setStep("booking_in_progress");
    } catch (err) {
      console.error("Simulation failed:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSupportChat = () => {
    trackAnalyticsEvent({
      name: "split_booking_support_chat_opened",
      properties: {
        bookingRef: paymentData?.bookingRef ?? undefined,
        train_number: trainNumber,
      },
    });
    void openSupportChat().catch(() => undefined);
  };

  if (!open) return null;

  return (
    <div
      className="backdrop-blur-xs fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${formId}-title`}
      onClick={handleClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (showPaymentModal) {
            setShowPaymentModal(false);
            return;
          }
          handleClose();
        }
      }}
    >
      <div
        className="animate-in slide-in-from-bottom sm:zoom-in-95 relative flex h-[92dvh] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl duration-300 sm:h-auto sm:max-h-[85vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="flex shrink-0 justify-center pb-1 pt-2.5 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-slate-300" />
        </div>

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm sm:h-9 sm:w-9 sm:rounded-xl">
              <Train className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h3
                id={`${formId}-title`}
                className="truncate text-sm font-bold text-slate-900 sm:text-base"
              >
                Ticket Reservation & Booking
              </h3>
              <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
                {trainName
                  ? `${trainName} (${trainNumber})`
                  : `Train ${trainNumber}`}{" "}
                • {journeyDate} •{" "}
                {selectedTravelClasses.length > 1 ? "Classes" : "Class"}{" "}
                {selectedTravelClasses.join(", ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close booking"
            onClick={handleClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Steps Progress Bar */}
        <div className="flex border-b border-slate-100 bg-white text-[11px] font-semibold text-slate-500 sm:text-xs">
          <button
            type="button"
            disabled={step !== "payment"}
            onClick={() => setStep("passenger_details")}
            className={`flex-1 border-b-2 px-1 py-2 text-center transition ${
              step === "passenger_details"
                ? "border-blue-600 bg-blue-50/30 text-blue-600"
                : "border-transparent"
            } disabled:cursor-default ${step === "payment" ? "hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600" : ""}`}
          >
            <span className="sm:hidden">1. Details</span>
            <span className="hidden sm:inline">1. Passenger Details</span>
          </button>
          <div
            className={`flex-1 border-b-2 px-1 py-2 text-center transition ${
              step === "payment"
                ? "border-blue-600 bg-blue-50/30 text-blue-600"
                : "border-transparent"
            }`}
          >
            <span className="sm:hidden">2. Payment</span>
            <span className="hidden sm:inline">2. Payment</span>
          </div>
          <div
            className={`flex-1 border-b-2 px-1 py-2 text-center transition ${
              step === "booking_in_progress"
                ? "border-emerald-600 bg-emerald-50/30 text-emerald-600"
                : "border-transparent"
            }`}
          >
            <span className="sm:hidden">3. Booking</span>
            <span className="hidden sm:inline">3. Reservation</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSupportChat}
          className="flex min-h-11 shrink-0 items-center gap-3 border-b border-blue-100 bg-blue-50 px-3.5 py-3 text-left text-xs text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 active:bg-blue-200 sm:px-6 sm:text-sm"
        >
          <MessageCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">Need help?</strong> Chat with our
            customer team for your booking
          </span>
          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </button>

        {/* Modal Content */}
        <div className="min-h-0 flex-1 touch-pan-y space-y-4 overflow-y-auto overscroll-contain p-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:space-y-6 sm:p-6">
          {/* STEP 1: PASSENGER DETAILS FORM (Image 2 Parity) */}
          {step === "passenger_details" && (
            <form
              onSubmit={handleProceedToPayment}
              className="space-y-4 sm:space-y-6"
            >
              {existingBookingRef && (
                <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <span className="font-bold">
                      Welcome back! Your saved details are pre-filled (
                      {existingBookingRef}).
                    </span>
                    <p className="mt-0.5 text-blue-800">
                      Review below and click <strong>Proceed to Payment</strong>{" "}
                      to confirm your berth, or edit any details if needed.
                    </p>
                  </div>
                </div>
              )}

              {/* Journey Route & Split Legs Banner */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 sm:text-xs">
                    Split Journey Route
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {legs.length} {legs.length > 1 ? "Legs" : "Leg"}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  {legs.map((leg, idx) => {
                    const formattedDate = formatLegDate(
                      leg.boardingDate,
                      journeyDate,
                    );
                    const depTime = formatTimeAmPm(leg.departureTime);
                    const arrTime = formatTimeAmPm(leg.arrivalTime);

                    return (
                      <React.Fragment key={idx}>
                        {idx > 0 && legs[idx - 1].to === leg.from && (
                          <div className="flex items-center justify-center gap-1.5 rounded-md border border-amber-200/60 bg-amber-50/80 py-1 text-[11px] font-medium text-amber-800">
                            <span>
                              ⏱️ Train Connection / Layover at {leg.from}
                            </span>
                          </div>
                        )}
                        <div className="shadow-2xs flex flex-col justify-between gap-1.5 rounded-lg border border-slate-200 bg-white p-2.5 sm:flex-row sm:items-center sm:p-3">
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-slate-900">
                                {leg.from} → {leg.to}
                              </span>
                              {leg.trainNumber && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                  Train {leg.trainNumber}
                                </span>
                              )}
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                Class {leg.travelClass}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-7 text-[11px] text-slate-500">
                              <span>
                                <strong className="font-semibold text-slate-700">
                                  Date:
                                </strong>{" "}
                                {formattedDate}
                              </span>
                              {depTime && (
                                <span>
                                  <strong className="font-semibold text-slate-700">
                                    Boarding:
                                  </strong>{" "}
                                  {depTime}
                                </span>
                              )}
                              {arrTime && (
                                <span>
                                  <strong className="font-semibold text-slate-700">
                                    Arrival:
                                  </strong>{" "}
                                  {arrTime}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 pl-7 font-bold text-emerald-700 sm:pl-0">
                            ₹{leg.fare}
                          </span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Contact Information */}
              <div className="space-y-2.5 sm:space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 sm:text-xs">
                  Contact Information (For Tickets & PNR)
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  <div>
                    <label
                      htmlFor={`${formId}-mobile`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Mobile Number (10 Digits) *
                    </label>
                    <input
                      id={`${formId}-mobile`}
                      type="tel"
                      inputMode="numeric"
                      required
                      value={mobile}
                      onChange={(e) => {
                        detailsEditedRef.current = true;
                        setMobile(e.target.value);
                      }}
                      placeholder="e.g. 9876543210"
                      className="focus:outline-hidden min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:ring-1 focus:ring-blue-500 sm:min-h-[38px] sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${formId}-email`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Email Address *
                    </label>
                    <input
                      id={`${formId}-email`}
                      type="email"
                      inputMode="email"
                      required
                      value={email}
                      onChange={(e) => {
                        detailsEditedRef.current = true;
                        setEmail(e.target.value);
                      }}
                      placeholder="e.g. yourname@example.com"
                      className="focus:outline-hidden min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:ring-1 focus:ring-blue-500 sm:min-h-[38px] sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Passenger Details */}
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Passenger and contact details are saved on this device for
                  your next booking.
                </p>
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 sm:text-xs">
                    Passenger Details
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Single Passenger (1 Max)
                  </span>
                </div>

                <div className="space-y-3">
                  {passengers.map((p, idx) => (
                    <div
                      key={idx}
                      className="shadow-2xs space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
                            1
                          </span>
                          Passenger Details
                        </span>
                      </div>

                      {/* Primary Passenger Fields */}
                      <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-12">
                        {/* Name */}
                        <div className="sm:col-span-5">
                          <label
                            htmlFor={`${formId}-name`}
                            className="mb-1 block text-[11px] font-medium text-slate-600"
                          >
                            Full Name *
                          </label>
                          <input
                            id={`${formId}-name`}
                            type="text"
                            required
                            maxLength={100}
                            placeholder="Full Name as per Govt ID"
                            value={p.name}
                            onChange={(e) =>
                              updatePassenger(idx, "name", e.target.value)
                            }
                            className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Age */}
                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`${formId}-age`}
                            className="mb-1 block text-[11px] font-medium text-slate-600"
                          >
                            Age *
                          </label>
                          <input
                            id={`${formId}-age`}
                            type="number"
                            inputMode="numeric"
                            required
                            min={5}
                            max={125}
                            value={p.age || ""}
                            onChange={(e) =>
                              updatePassenger(
                                idx,
                                "age",
                                parseInt(e.target.value, 10) || 0,
                              )
                            }
                            className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Gender */}
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`${formId}-gender`}
                            className="mb-1 block text-[11px] font-medium text-slate-600"
                          >
                            Gender *
                          </label>
                          <select
                            id={`${formId}-gender`}
                            value={p.gender}
                            onChange={(e) =>
                              updatePassenger(
                                idx,
                                "gender",
                                e.target
                                  .value as SplitBookingPassenger["gender"],
                              )
                            }
                            className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Transgender">Transgender</option>
                          </select>
                        </div>

                        {/* Berth Preference */}
                        <div className="sm:col-span-6">
                          <label
                            htmlFor={`${formId}-berth`}
                            className="mb-1 block text-[11px] font-medium text-slate-600"
                          >
                            Berth Preference
                          </label>
                          <select
                            id={`${formId}-berth`}
                            value={p.berthPreference || "No Preference"}
                            onChange={(e) =>
                              updatePassenger(
                                idx,
                                "berthPreference",
                                e.target.value,
                              )
                            }
                            className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            {BERTH_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Food Choice */}
                        <div className="sm:col-span-6">
                          <label
                            htmlFor={`${formId}-food`}
                            className="mb-1 block text-[11px] font-medium text-slate-600"
                          >
                            Food Choice
                          </label>
                          <select
                            id={`${formId}-food`}
                            value={p.foodChoice ?? "Veg"}
                            onChange={(e) =>
                              updatePassenger(
                                idx,
                                "foodChoice",
                                e.target
                                  .value as SplitBookingPassenger["foodChoice"],
                              )
                            }
                            className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            {FOOD_OPTIONS.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Passenger Options: Opt Berth & Senior Citizen Checkboxes */}
                      <div className="flex flex-col justify-between gap-2 rounded-lg border-t border-slate-100 bg-slate-50/50 p-2.5 pt-2 sm:flex-row sm:items-center">
                        <label
                          htmlFor={`opt_berth_${idx}`}
                          className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-700"
                        >
                          <input
                            type="checkbox"
                            id={`opt_berth_${idx}`}
                            checked={p.optBerth !== false}
                            onChange={(e) =>
                              updatePassenger(idx, "optBerth", e.target.checked)
                            }
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Opt Berth (Allot seat/berth)</span>
                        </label>

                        <label
                          htmlFor={`sr_${idx}`}
                          className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-700"
                        >
                          <input
                            type="checkbox"
                            id={`sr_${idx}`}
                            checked={p.seniorCitizen || false}
                            onChange={(e) =>
                              updatePassenger(
                                idx,
                                "seniorCitizen",
                                e.target.checked,
                              )
                            }
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Senior Citizen concession (if applicable)</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Travel Insurance Section (IRCTC Parity) */}
              <div className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    {legs.length > 1
                      ? `Travel Insurance (₹${(legs.length * 0.45).toFixed(2)} — ₹0.45 × ${legs.length} legs)`
                      : "Travel Insurance (₹0.45 per passenger)"}
                  </span>
                </div>
                <div className="flex flex-col gap-2.5 pt-0.5 sm:flex-row sm:items-center sm:gap-6">
                  <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-slate-800">
                    <input
                      type="radio"
                      name="travel_insurance"
                      checked={travelInsurance}
                      onChange={() => setTravelInsurance(true)}
                      className="h-4 w-4 shrink-0 border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Yes, accept insurance &amp; terms</span>
                  </label>
                  <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-slate-800">
                    <input
                      type="radio"
                      name="travel_insurance"
                      checked={!travelInsurance}
                      onChange={() => setTravelInsurance(false)}
                      className="h-4 w-4 shrink-0 border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>No, do not add insurance</span>
                  </label>
                </div>
              </div>

              {/* Other Preferences: Auto Upgrade, Confirm Berths, Preferred Coach */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Additional Reservation Preferences
                </span>
                <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-slate-800">
                      <input
                        type="checkbox"
                        id="auto_upgradation"
                        checked={autoUpgrade}
                        onChange={(e) => setAutoUpgrade(e.target.checked)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Consider for Auto-Upgradation</span>
                    </label>

                    <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-slate-800">
                      <input
                        type="checkbox"
                        id="confirm_berths_only"
                        checked={confirmBerthsOnly}
                        onChange={(e) => setConfirmBerthsOnly(e.target.checked)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Book only if confirm berths are allotted</span>
                    </label>
                  </div>

                  {/* Preferred Coach input */}
                  <div>
                    <label
                      htmlFor={`${formId}-coach`}
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      Preferred Coach (Optional)
                    </label>
                    <input
                      id={`${formId}-coach`}
                      type="text"
                      maxLength={5}
                      placeholder="e.g. S4, B1"
                      value={preferredCoach}
                      onChange={(e) =>
                        setPreferredCoach(e.target.value.toUpperCase())
                      }
                      className="focus:outline-hidden min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase placeholder:normal-case placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 sm:w-44"
                    />
                  </div>
                </div>
              </div>

              {/* Running availability check notification */}
              {isCheckingAvailability && (
                <div className="shadow-xs flex animate-pulse items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/90 p-3.5 text-xs text-blue-900">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-blue-950">
                      Running final availability check before taking payment...
                    </p>
                    <p className="text-[11px] text-blue-700">
                      Verifying live seat status for all journey legs.
                    </p>
                  </div>
                </div>
              )}

              {/* Error notification */}
              {formError && (
                <div className="shadow-xs flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-red-900">
                      {isCheckingAvailability
                        ? "Seat Availability Check"
                        : "Booking Notice"}
                    </p>
                    <p className="text-red-700">{formError}</p>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-col-reverse items-stretch justify-between gap-3 pt-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-5 py-2.5 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                  {(isAdmin || process.env.NODE_ENV === "development") && (
                    <button
                      type="button"
                      onClick={handleDirectAdminBookFromStep1}
                      disabled={isSubmitting}
                      className="shadow-xs inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 active:scale-[0.98] disabled:opacity-50"
                    >
                      {isCheckingAvailability ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Checking
                          Seats...
                        </>
                      ) : (
                        <>⚡ Book Without Pay (Admin)</>
                      )}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
                  >
                    {isCheckingAvailability ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Checking
                        Availability...
                      </>
                    ) : isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Preparing
                        Checkout...
                      </>
                    ) : (
                      <>
                        Proceed to Payment <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* STEP 2: PAYMENT OVERVIEW & CHECKOUT */}
          {step === "payment" && paymentData && (
            <div className="space-y-4 text-left sm:space-y-6">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setStep("passenger_details");
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-left text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Back to details
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-600" /> Secure
                  Instant Checkout
                </span>
                <h4 className="text-xl font-extrabold text-slate-900">
                  Pay{" "}
                  {formatBookingAmount(
                    calculatePayableTotal(price ?? paymentData, {
                      travelInsurance,
                      legCount: legs.length,
                    }),
                  )}
                </h4>
              </div>

              {/* Journey Reference Header with Line-by-Line Legs */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                      Booking Reference
                    </span>
                    <p className="font-mono text-xs font-extrabold text-slate-900 sm:text-sm">
                      {paymentData.bookingRef}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-900 sm:text-sm">
                      {trainName
                        ? `${trainName} (${trainNumber})`
                        : `Train ${trainNumber}`}
                    </span>
                    <p className="text-[11px] font-medium text-slate-500">
                      {legs.length}{" "}
                      {legs.length > 1 ? "Journey Legs" : "Journey Leg"}
                    </p>
                  </div>
                </div>

                {/* Line by line each leg with Class, Date, and Boarding Time */}
                <div className="mt-3 space-y-2">
                  {legs.map((leg, idx) => {
                    const formattedDate = formatLegDate(
                      leg.boardingDate,
                      journeyDate,
                    );
                    const depTime = formatTimeAmPm(leg.departureTime);
                    const arrTime = formatTimeAmPm(leg.arrivalTime);

                    return (
                      <div
                        key={idx}
                        className="shadow-2xs flex flex-col justify-between gap-1.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs sm:flex-row sm:items-center sm:p-3"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-900">
                              {leg.from} → {leg.to}
                            </span>
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                              Class {leg.travelClass}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-7 text-[11px] text-slate-500">
                            <span>
                              <strong className="font-semibold text-slate-700">
                                Date:
                              </strong>{" "}
                              {formattedDate}
                            </span>
                            {depTime && (
                              <span>
                                <strong className="font-semibold text-slate-700">
                                  Boarding:
                                </strong>{" "}
                                {depTime}
                              </span>
                            )}
                            {arrTime && (
                              <span>
                                <strong className="font-semibold text-slate-700">
                                  Arrival:
                                </strong>{" "}
                                {arrTime}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 pl-7 font-bold text-emerald-700 sm:pl-0">
                          ₹{leg.fare}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Fare Details Breakdown Component */}
              <BookingPriceBreakdown
                price={price ?? paymentData}
                travelInsurance={travelInsurance}
                legCount={legs.length}
              />

              {paymentFailed ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700"
                >
                  <p className="font-semibold">
                    Payment failed or was cancelled.
                  </p>
                  <p className="mt-1 text-xs">
                    Your reservation has not started. Please try again.
                  </p>
                </div>
              ) : null}

              {/* Pay Button opening the Muzobox Modal */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(true)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-base font-bold text-white shadow-md transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 active:scale-[0.99]"
                >
                  <ShieldCheck className="h-5 w-5" />
                  <span>
                    Pay{" "}
                    {formatBookingAmount(
                      calculatePayableTotal(price ?? paymentData, {
                        travelInsurance,
                        legCount: legs.length,
                      }),
                    )}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Admin Book Without Payment Option */}
              {(isAdmin || process.env.NODE_ENV === "development") && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950 sm:p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                      <ShieldCheck className="h-4 w-4 text-indigo-600" />
                      <span>Admin: Book without payment</span>
                    </div>
                    <span className="rounded bg-indigo-200/80 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                      ADMIN
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Bypass payment gateway and trigger real ticket booking
                    directly in the backend.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleAdminBookWithoutPay()}
                    disabled={isSubmitting}
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Booking tickets in backend...
                      </>
                    ) : (
                      <>⚡ Book Without Pay (Start Backend Booking)</>
                    )}
                  </button>
                </div>
              )}

              {!isAdmin && process.env.NODE_ENV !== "development" && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAdminPasswordModal(true)}
                    className="text-[11px] font-medium text-slate-400 underline underline-offset-2 transition hover:text-slate-600"
                  >
                    Admin: Book without payment
                  </button>
                </div>
              )}

              {/* Developer Test Mode Helper */}
              {process.env.NODE_ENV === "development" && (
                <div className="border-t border-slate-100 pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleSimulatePayment}
                    disabled={isSubmitting}
                    className="rounded-lg bg-amber-100 px-3 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-200"
                  >
                    ⚡ Simulate Payment & Start Fulfillment (Dev Mode)
                  </button>
                </div>
              )}

              {/* Muzobox Payment Gateway Modal Dialog */}
              {showPaymentModal && paymentData && (
                <div
                  className="backdrop-blur-xs fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-2 sm:p-4"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="muzobox-modal-title"
                  onClick={() => setShowPaymentModal(false)}
                >
                  <div
                    className="relative flex h-[90dvh] max-h-[660px] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
                          <ShieldCheck className="h-4 w-4" />
                        </div>
                        <div>
                          <h4
                            id="muzobox-modal-title"
                            className="text-sm font-bold text-slate-900"
                          >
                            Complete Payment
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Ref: {paymentData.bookingRef}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Close payment modal"
                        onClick={() => setShowPaymentModal(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                      {paymentFailed ? (
                        <div className="p-6 text-center">
                          <p
                            role="alert"
                            className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
                          >
                            Payment failed. Please try again.
                          </p>
                        </div>
                      ) : (
                        <MuzoboxPaymentFrame
                          payUrl={paymentData.payUrl}
                          onPaymentComplete={() => {
                            setShowPaymentModal(false);
                            void pollStatus();
                          }}
                        />
                      )}
                    </div>

                    {!paymentFailed && (
                      <div className="flex items-center justify-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                        <span>Waiting for payment confirmation...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Admin Verification Modal Dialog */}
              {showAdminPasswordModal && (
                <div
                  className="backdrop-blur-xs fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 p-4"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="admin-auth-dialog-title"
                  onClick={() => setShowAdminPasswordModal(false)}
                >
                  <div
                    className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                          <ShieldCheck className="h-4 w-4" />
                        </div>
                        <h4
                          id="admin-auth-dialog-title"
                          className="text-sm font-bold text-slate-900"
                        >
                          Admin Verification
                        </h4>
                      </div>
                      <button
                        type="button"
                        aria-label="Close admin verification"
                        onClick={() => setShowAdminPasswordModal(false)}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!adminPasswordInput.trim()) return;
                        setAdminAuthError(null);
                        try {
                          await apiClient.post(
                            "/api/chart-time-ingestion/verify",
                            {
                              adminPassword: adminPasswordInput.trim(),
                            },
                          );
                          window.localStorage.setItem(
                            "irctc_keeper_admin_password",
                            adminPasswordInput.trim(),
                          );
                          window.localStorage.setItem("admin", "true");
                          window.sessionStorage.setItem(
                            "railchart_admin_unlocked",
                            "1",
                          );
                          setIsAdmin(true);
                          setShowAdminPasswordModal(false);
                          await handleAdminBookWithoutPay(
                            adminPasswordInput.trim(),
                          );
                        } catch (authErr: unknown) {
                          const msg = isAxiosError<{ message?: string }>(
                            authErr,
                          )
                            ? authErr.response?.data?.message ||
                              "Invalid admin password"
                            : "Invalid admin password";
                          setAdminAuthError(msg);
                        }
                      }}
                      className="mt-4 space-y-3 text-xs"
                    >
                      <p className="text-slate-600">
                        Enter the admin password to verify and book tickets
                        directly in the backend without payment.
                      </p>
                      {adminAuthError && (
                        <div className="rounded-lg bg-red-50 p-2 text-red-700">
                          {adminAuthError}
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="admin-modal-password"
                          className="mb-1 block font-medium text-slate-700"
                        >
                          Admin Password
                        </label>
                        <input
                          id="admin-modal-password"
                          type="password"
                          required
                          autoFocus
                          value={adminPasswordInput}
                          onChange={(e) =>
                            setAdminPasswordInput(e.target.value)
                          }
                          placeholder="Admin password"
                          className="focus:outline-hidden w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAdminPasswordModal(false)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="rounded-lg bg-indigo-600 px-4 py-1.5 font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Verify &amp; Book
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: BOOKING PROGRESS */}
          {step === "booking_in_progress" && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  {bookingFailed ? (
                    <AlertCircle className="h-7 w-7 text-amber-600" />
                  ) : bookingConfirmed ? (
                    <CheckCircle2 className="h-7 w-7" />
                  ) : (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  )}
                </div>
                <h4 className="text-xl font-extrabold text-slate-900">
                  {bookingConfirmed
                    ? "Your tickets are confirmed"
                    : bookingFailed
                      ? "Booking needs attention"
                      : "Booking in progress"}
                </h4>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                  {bookingConfirmed
                    ? "All reservations have been verified. Your PNRs are below."
                    : bookingFailed
                      ? "The booking process stopped. Review the details and any recorded PNRs below."
                      : "Payment confirmed. Your reservation is in progress. We'll show your tickets and PNRs here once confirmed."}
                </p>
                <span className="mt-2 inline-block rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                  Booking Ref:{" "}
                  {paymentData?.bookingRef || bookingStatus?.bookingRef}
                </span>
              </div>

              {/* Live Steps Card */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    ✓
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    {bookingStatus?.razorpayPaymentId?.startsWith(
                      "admin_bypass",
                    )
                      ? "Payment Waived (Admin Booking)"
                      : `Payment Received (${price ? formatBookingAmount(price.amount) : "—"})`}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    {bookingConfirmed ? (
                      "✓"
                    ) : bookingFailed ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    {bookingFailed
                      ? "Reservation Stopped"
                      : bookingConfirmed
                        ? "Booking completed"
                        : "Booking in progress"}
                  </span>
                </div>

                {bookingDelayed && !bookingConfirmed && !bookingFailed && (
                  <div
                    role="status"
                    className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                  >
                    <p className="font-semibold">
                      It&apos;s taking longer than usual.
                    </p>
                    <p className="mt-1">
                      For any query, email{" "}
                      <a
                        href={`mailto:support@lastberth.com?subject=${encodeURIComponent(`Query about booking ${paymentData?.bookingRef}`)}`}
                        className="font-bold underline underline-offset-2 hover:text-amber-700"
                      >
                        support@lastberth.com
                      </a>
                      , or{" "}
                      <button
                        type="button"
                        onClick={handleSupportChat}
                        className="font-bold underline underline-offset-2 hover:text-amber-700"
                      >
                        Chat with Us
                      </button>
                      .
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      bookingConfirmed
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-300 text-slate-600"
                    }`}
                  >
                    {bookingConfirmed ? "✓" : "3"}
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    Ticket Confirmation & PNR Generation
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                {paymentBreakdown}
                <p className="text-xs text-slate-500">
                  For cancellations, please{" "}
                  <a
                    href={`/cancel-booking${paymentData?.bookingRef ? `?ref=${encodeURIComponent(paymentData.bookingRef)}` : ""}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 underline underline-offset-2 hover:text-blue-700"
                  >
                    click here
                  </a>
                </p>
              </div>

              {/* Confirmation Details if Finished */}
              {bookingConfirmed && (
                <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs">
                  <div className="text-sm font-bold text-emerald-900">
                    🎉 Booking Successful!
                  </div>
                  <p className="text-emerald-800">
                    Your split tickets have been secured. Save the PNRs below
                    for your journey.
                  </p>
                </div>
              )}

              {/* Error display if failed */}
              {bookingFailed && bookingStatus && (
                <div className="space-y-1 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-800">
                  <div className="font-bold text-red-900">
                    Booking Encountered an Issue
                  </div>
                  <p>
                    {bookingStatus.bookingError ||
                      "We could not complete the reservation. Contact support with your booking reference."}
                  </p>
                </div>
              )}

              {/* Journey Legs, Schedule & Confirmed PNRs */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 sm:text-xs">
                    Journey Legs &amp; Status
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {legs.length} {legs.length > 1 ? "Legs" : "Leg"}
                  </span>
                </div>

                {!bookingConfirmed && recordedPnrs.some(Boolean) && (
                  <p className="rounded-md bg-amber-50 p-2 text-amber-800">
                    The portal issued PNRs for some legs below. The full booking
                    is not yet complete; review these reservations before
                    re-booking.
                  </p>
                )}

                <div className="space-y-2">
                  {legs.map((leg, idx) => {
                    const formattedDate = formatLegDate(
                      leg.boardingDate,
                      journeyDate,
                    );
                    const depTime = formatTimeAmPm(leg.departureTime);
                    const arrTime = formatTimeAmPm(leg.arrivalTime);
                    const legPnr = recordedPnrs[idx];

                    return (
                      <div
                        key={idx}
                        className="shadow-2xs rounded-lg border border-slate-200 bg-white p-2.5 sm:p-3"
                      >
                        <div className="flex flex-col justify-between gap-1.5 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-900">
                              {leg.from} → {leg.to}
                            </span>
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                              Class {leg.travelClass}
                            </span>
                          </div>

                          {legPnr ? (
                            <div className="flex items-center gap-1.5 pl-7 sm:pl-0">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                PNR:
                              </span>
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {legPnr}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 pl-7 text-[11px] sm:pl-0">
                              {bookingConfirmed ? (
                                <span className="font-semibold text-emerald-700">
                                  Confirmed
                                </span>
                              ) : bookingFailed ? (
                                <span className="font-semibold text-rose-600">
                                  Failed
                                </span>
                              ) : (
                                <span className="font-medium text-blue-600">
                                  Reserving ticket...
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-7 text-[11px] text-slate-500">
                          <span>
                            <strong className="font-semibold text-slate-700">
                              Date:
                            </strong>{" "}
                            {formattedDate}
                          </span>
                          {depTime && (
                            <span>
                              <strong className="font-semibold text-slate-700">
                                Boarding:
                              </strong>{" "}
                              {depTime}
                            </span>
                          )}
                          {arrTime && (
                            <span>
                              <strong className="font-semibold text-slate-700">
                                Arrival:
                              </strong>{" "}
                              {arrTime}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  Close Window
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Trust Strip */}
        <div className="border-t border-slate-100 bg-slate-50/90 px-3.5 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-slate-600">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Live seat availability from IRCTC</span>
          </div>
        </div>
      </div>
    </div>
  );
}
