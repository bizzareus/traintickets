import { Metadata } from "next";
import Link from "next/link";
import { SafeEmail } from "@/components/SafeEmail";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact LastBerth Support & Feedback",
  description:
    "Get in touch with the LastBerth team for support, chart alert inquiries, train timetable data corrections, partnerships, or feedback.",
  canonical: "/contact",
});

export default function ContactPage() {
  const baseUrl = getBaseUrl();
  const contactPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${baseUrl}/contact#webpage`,
    name: "Contact LastBerth Support & Feedback",
    description:
      "Get in touch with the LastBerth team for support, chart alert inquiries, train timetable data corrections, partnerships, or feedback.",
    url: `${baseUrl}/contact`,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: { "@id": `${baseUrl}/#organization` },
    breadcrumb: buildBreadcrumbJsonLd([
      { name: "Home", item: `${baseUrl}/` },
      { name: "Contact Us", item: `${baseUrl}/contact` },
    ]),
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(contactPageJsonLd) }}
      />
      <nav className="mb-8 flex text-sm text-slate-500">
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-900">Contact Us</span>
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-6 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Contact Us
        </h1>

        <p className="mb-8 text-lg text-slate-600">
          Have a question, feedback, or suggestion for LastBerth? We’d love to
          hear from you.
        </p>

        <div className="grid gap-8 md:grid-cols-2">
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-6">
            <h2 className="mb-4 text-xl font-bold text-slate-900">
              Direct Support
            </h2>
            <p className="mb-4 text-sm text-slate-600">
              For general inquiries, feature requests, or reporting an issue on
              the platform, please reach out via email:
            </p>
            <div className="inline-block rounded border border-slate-200 bg-white p-3 font-mono text-sm font-semibold text-blue-600">
              <SafeEmail email="support@lastberth.com" />
            </div>
            <p className="mt-4 text-xs text-slate-500">
              We typically respond within 24 to 48 business hours.
            </p>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50 p-6">
            <h2 className="mb-4 text-xl font-bold text-slate-900">
              Topics We Help With
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
              <li>Site feedback and feature suggestions</li>
              <li>Data inaccuracy reports or corrections</li>
              <li>Partnership and advertising inquiries</li>
              <li>Privacy and technical assistance</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 rounded-lg border border-blue-100 bg-blue-50 p-6">
          <h2 className="mb-2 text-base font-semibold text-blue-900">
            Booking & Payment Support
          </h2>
          <p className="text-sm text-blue-800">
            LastBerth is a meta search engine — we don&apos;t book tickets for
            you. When you find your seats, we take you straight to IRCTC to
            complete your booking, so your ticket and payment are handled under
            IRCTC&apos;s own terms. For questions about your LastBerth account
            or a paid chart alert, email{" "}
            <SafeEmail email="support@lastberth.com" />. For a paid chart alert,
            you can also{" "}
            <Link href="/refund" className="font-semibold underline">
              request a refund
            </Link>
            .
          </p>
        </div>

        <section className="mt-8 border-t border-slate-100 pt-6">
          <h2 className="mb-3 text-lg font-bold text-slate-900">
            What to Include in Your Support Email
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            To help us resolve your inquiry quickly, please include your train
            number, journey date, and boarding station when reporting a chart
            preparation timing discrepancy or food menu update. For chart alert
            or refund queries, include the email address used at checkout and
            your Razorpay payment reference ID. For live PNR enquiries or ticket
            cancellations on IRCTC, please check your{" "}
            <Link
              href="/pnr-status"
              className="font-medium text-blue-600 underline"
            >
              PNR status
            </Link>{" "}
            or contact official IRCTC customer care at{" "}
            <a
              href="https://www.irctc.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 underline"
            >
              irctc.co.in
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
