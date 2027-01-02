import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RefundClient } from "./RefundClient";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { FaqSection } from "@/components/seo/FaqSection";

export const metadata: Metadata = buildPageMetadata({
  title: "Request a Refund — Chart Alerts & Credits",
  description:
    "Request a refund for LastBerth chart alerts or search credits. Enter your Razorpay ID, train details, or checkout phone and email.",
  canonical: "/refund",
});

const REFUND_FAQS = [
  {
    question: "Who is eligible for a LastBerth chart alert refund?",
    answer:
      "If your chart alert subscription did not deliver timely vacancy monitoring or you were charged twice for the same train and journey date, submit the form above with your Razorpay transaction ID for a review. Eligible alert fees are refunded at 50% to your original payment method.",
  },
  {
    question: "How do I request a search credits refund?",
    answer:
      "If you are not happy with a search credits purchase, choose Search credits on this page within 24 hours of payment and enter the email or phone number from checkout. We refund the full amount paid and remove unused credits from that purchase. Requests after 24 hours are reviewed case by case.",
  },
  {
    question: "How long does a Razorpay refund take to credit?",
    answer:
      "Once approved, refunds are processed immediately and usually appear in your UPI, bank account, or card statement within 5 to 7 business days depending on your bank.",
  },
  {
    question: "Does this page refund Indian Railways or IRCTC ticket fares?",
    answer:
      "No. This form only covers LastBerth chart alert fees and search credits purchases. Train ticket fares booked on IRCTC follow Indian Railways cancellation and Ticket Deposit Receipt (TDR) rules and are refunded directly by IRCTC.",
  },
];

export default function RefundPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/refund`;
  const webPageJsonLd = buildWebPageJsonLd({
    url: canonicalUrl,
    name: "Request a Refund — Chart Alerts & Credits",
    description:
      "Request a refund for LastBerth chart alerts or search credits.",
    baseUrl,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Request Refund", item: canonicalUrl },
  ]);
  const faqJsonLd = buildFaqPageJsonLd(REFUND_FAQS);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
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
      <nav className="mb-8 flex text-sm text-slate-500">
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-900">Request Refund</span>
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-4 text-3xl font-extrabold tracking-tight text-slate-900">
          Request a Refund
        </h1>

        <Suspense
          fallback={
            <div className="flex min-h-[260px] items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
            </div>
          }
        >
          <RefundClient />
        </Suspense>

        <section className="mt-8 space-y-3 border-t border-slate-100 pt-6 text-sm leading-relaxed text-slate-600">
          <h2 className="text-base font-bold text-slate-900">
            Chart Alert Refund Policy
          </h2>
          <p>
            Chart alerts pay for automatic monitoring and vacancy notifications
            when seats open up. If you qualify for a refund, you get{" "}
            <span className="font-medium text-slate-800">
              50% of the alert fee
            </span>{" "}
            back on the same UPI, card, or netbanking method you paid with.
            Money usually shows up in{" "}
            <span className="font-medium text-slate-800">
              5–7 business days
            </span>{" "}
            via Razorpay.
          </p>
          <p>
            This refund is only for the LastBerth alert fee—not for train ticket
            fares. Tickets booked on{" "}
            <a
              href="https://www.irctc.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 underline"
            >
              IRCTC
            </a>{" "}
            follow Indian Railways cancellation and TDR rules. Need more detail?
            Read our{" "}
            <Link href="/terms" className="font-medium text-blue-600 underline">
              Terms of Service
            </Link>{" "}
            or{" "}
            <Link
              href="/contact"
              className="font-medium text-blue-600 underline"
            >
              contact support
            </Link>{" "}
            with your payment reference ID.
          </p>

          <h2 className="pt-2 text-base font-bold text-slate-900">
            Search Credits Refunds
          </h2>
          <p>
            If you are not happy with a search credits purchase, switch to{" "}
            <span className="font-medium text-slate-800">Search credits</span>{" "}
            within 24 hours of payment and share the email or phone number from
            checkout. We refund the full amount paid to the original payment
            method and remove unused credits from that purchase. Requests after
            24 hours are reviewed case by case.
          </p>

          <h2 className="pt-2 text-base font-bold text-slate-900">
            How refunds work
          </h2>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              For chart alerts, submit the email you used at checkout, your
              train number, journey date, and Razorpay transaction ID. For
              search credits, submit the email or phone from checkout.
            </li>
            <li>
              For search credits requested within 24 hours, we refund the full
              amount. Other requests are checked against the matching payment.
            </li>
            <li>
              Approved refunds, including search credits requested within 24
              hours, go back to your original payment method within 5–7 business
              days.
            </li>
          </ol>
          <p>
            Chart not out yet? Check expected timings on{" "}
            <Link
              href="/chart-times"
              className="font-medium text-blue-600 underline"
            >
              Train Chart Times
            </Link>{" "}
            or see open seats after charting on{" "}
            <Link
              href="/chart-vacancy"
              className="font-medium text-blue-600 underline"
            >
              Chart Vacancy
            </Link>
            .
          </p>
        </section>

        <FaqSection title="Refund FAQs" faqs={REFUND_FAQS} className="mt-8" />
      </div>
    </div>
  );
}
