import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SafeEmail } from "@/components/SafeEmail";
import { CancelBookingClient } from "./CancelBookingClient";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { FaqSection } from "@/components/seo/FaqSection";

export const metadata: Metadata = buildPageMetadata({
  title: "Cancel Split Train Booking & IRCTC Rules",
  description:
    "Request cancellation for your LastBerth split-ticket reservation. Check IRCTC cancellation rules, deduction slabs, and enter your booking reference to submit.",
  canonical: "/cancel-booking",
});

const CANCEL_FAQS = [
  {
    question: "How do I cancel a LastBerth split-ticket booking?",
    answer:
      "Enter your LastBerth booking reference (such as LB-XXXXX) and the 10-digit mobile number used at checkout in the form above. You can inspect each split-journey leg and submit a cancellation request directly.",
  },
  {
    question:
      "What are Indian Railways cancellation charges for confirmed tickets?",
    answer:
      "For confirmed tickets cancelled more than 48 hours before scheduled departure, flat clerkage plus class-based charges apply (₹240 for AC First/Executive, ₹200 for AC 2-Tier/First Class, ₹180 for AC 3-Tier/Chair Car/3E, ₹120 for Sleeper, and ₹60 for Second Class, plus GST on AC classes). Between 48 and 12 hours, 25% of the fare is deducted; between 12 and 4 hours, 50% is deducted.",
  },
  {
    question: "Can I cancel a train ticket after chart preparation?",
    answer:
      "Once the reservation chart is prepared (normally about 8 hours before origin departure, or 21:00 IST the previous evening for trains departing before 14:00), no cash refund is granted on regular cancellations for confirmed tickets. For unused tickets due to train cancellation, late running over 3 hours, or coach issues, you must file a Ticket Deposit Receipt (TDR) within the IRCTC deadline.",
  },
  {
    question: "When will my split-ticket cancellation refund arrive?",
    answer:
      "Approved refunds are credited back to the original UPI, card, or netbanking payment method after Indian Railways/IRCTC settles the cancellation, typically within 3 to 7 business days.",
  },
];

export default function CancelBookingPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/cancel-booking`;
  const webPageJsonLd = buildWebPageJsonLd({
    url: canonicalUrl,
    name: "Cancel Split Train Booking & IRCTC Rules",
    description:
      "Request cancellation for your LastBerth split-ticket reservation and review Indian Railways cancellation deduction slabs.",
    baseUrl,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    {
      name: "Cancel Train Booking",
      item: canonicalUrl,
    },
  ]);
  const faqJsonLd = buildFaqPageJsonLd(CANCEL_FAQS);

  return (
    <div className="min-h-[80vh] bg-slate-50 px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="mx-auto max-w-xl">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800"
          >
            ← Back to Search
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Cancel Train Booking
          </h1>
          <p className="mt-1.5 text-xs text-slate-600 sm:text-sm">
            Request cancellation for your LastBerth split-ticket reservation
          </p>
        </div>

        <Suspense
          fallback={
            <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
            </div>
          }
        >
          <CancelBookingClient />
        </Suspense>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-600 shadow-sm">
          <h2 className="mb-2 text-base font-bold text-slate-900">
            How Split-Ticket Cancellation Works
          </h2>
          <p>
            Enter your LastBerth booking reference (for example,{" "}
            <code>LB-XXXXX</code>) and the 10-digit mobile number used during
            reservation to inspect your split-journey legs and submit a
            cancellation request.
          </p>
          <p className="mt-2">
            Indian Railways cancellation charges depend on ticket class and how
            many hours remain before the train&apos;s scheduled departure. For
            chart alert subscription refunds, visit{" "}
            <Link
              href="/refund"
              className="font-medium text-blue-600 underline"
            >
              Request a Refund
            </Link>{" "}
            or email{" "}
            <SafeEmail
              email="support@lastberth.com"
              linked
              className="font-medium text-blue-600 underline"
            />
            .
          </p>
        </section>

        <FaqSection
          title="Cancellation Rules & Refund FAQs"
          faqs={CANCEL_FAQS}
          className="mt-6"
        />
      </div>
    </div>
  );
}
