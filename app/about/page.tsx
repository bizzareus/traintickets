import { Metadata } from "next";
import Link from "next/link";
import { SafeEmail } from "@/components/SafeEmail";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const metadata: Metadata = buildPageMetadata({
  title: "About LastBerth — Indian Railways Seat Finder",
  description:
    "Meet LastBerth — an independent meta search engine for Indian Railways that finds available seats and redirects you to IRCTC to complete booking.",
  canonical: "/about",
});

export default function AboutPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/about`;
  const aboutPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${canonicalUrl}#webpage`,
    name: "About LastBerth — Indian Railways Seat Finder",
    description:
      "Independent meta search engine for Indian Railways helping passengers find confirmed split-berth seats, live PNR chances, and station chart preparation schedules.",
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: { "@id": `${baseUrl}/#organization` },
    breadcrumb: buildBreadcrumbJsonLd([
      { name: "Home", item: `${baseUrl}/` },
      { name: "About Us", item: canonicalUrl },
    ]),
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPageJsonLd) }}
      />
      <nav className="mb-8 flex text-sm text-slate-500">
        <Link href="/" className="hover:text-blue-600 hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-900">About Us</span>
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-6 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          About LastBerth
        </h1>

        <div className="prose prose-slate max-w-none space-y-6 text-slate-600">
          <p className="text-lg leading-relaxed text-slate-700">
            Welcome to <strong>LastBerth</strong>, your trusted companion for
            Indian Railways travel, reservation insights, chart vacancy
            tracking, and smart seat search. LastBerth is a meta search engine —
            we help you discover seats and routes, then take you to IRCTC to
            complete your booking.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            Our Mission
          </h2>
          <p>
            Every day, millions of passengers across India travel by train.
            Securing a confirmed ticket or finding last-minute vacant berths
            after chart preparation can be stressful and complex. LastBerth was
            built to bring clarity, speed, and helpful data to every railway
            journey.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            What We Provide
          </h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Chart Vacancy Tools:</strong> Quickly discover available
              berths after reservation charts are finalized.
            </li>
            <li>
              <strong>Smart Seat Search:</strong> Discover confirmed split-berth
              combinations on the same train when direct routes are fully sold
              out — then complete your booking on IRCTC.
            </li>
            <li>
              <strong>PNR &amp; Travel Guides:</strong> Clear, actionable advice
              on PNR status predictions, waitlist rules, Tatkal tips, and refund
              policies.
            </li>
            <li>
              <strong>Train Menu &amp; Food Guides:</strong> Comprehensive
              information on official IRCTC train catering menus and dining
              options.
            </li>
            <li>
              <strong>Railway Glossary:</strong> Simple explanations of complex
              railway terms like PQWL, GNWL, RLWL, EQ quota, and chart
              preparation timings.
            </li>
          </ul>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            Editorial Standards
          </h2>
          <p>
            Our{" "}
            <Link href="/blog" className="font-medium text-blue-600 underline">
              train travel guides
            </Link>{" "}
            are written for passengers who need accurate, practical answers —
            not thin landing pages. We prioritize:
          </p>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              Original explanations of IRCTC booking windows, waitlist types,
              chart preparation, Tatkal, refunds, and related passenger rules.
            </li>
            <li>
              Concrete examples (routes, quotas, and status codes) so readers
              can apply the advice to their own journey.
            </li>
            <li>
              Citations and links to official sources such as IRCTC and Indian
              Railways whenever rules or fares are described.
            </li>
            <li>
              Ongoing updates when booking policies, festival specials, or chart
              timings change — with visible last-updated dates on articles.
            </li>
          </ul>
          <p>
            Guides are researched and edited by the LastBerth team. Machine
            translation may be used to help regional readers, but English source
            articles remain the canonical references, and low-quality or broken
            translations are withheld from indexing.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            Who Builds LastBerth
          </h2>
          <p>
            LastBerth is founded by{" "}
            <a
              href="https://linkedin.com/in/kartikarora"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 underline"
            >
              Kartik Arora
            </a>
            , a railway travel enthusiast who has completed hundreds of train
            journeys across India. The product combines lived travel experience
            with seat-discovery tooling so waitlisted passengers can still find
            a confirmed path on the same train.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            Data Quality &amp; Transparency
          </h2>
          <p>
            We strive to provide accurate, up-to-date travel information and
            intuitive tools. All guides and data aggregations are compiled with
            care to assist train passengers in making informed decisions. Seat
            availability and chart data can change quickly; always confirm the
            final ticket on IRCTC before you travel.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">Our Role</h2>
          <p>
            LastBerth is an independently operated meta search engine. We are
            not the official website of IRCTC, Indian Railways, or CRIS. For
            railway-operated services and authoritative train information,
            please visit irctc.co.in or indianrail.gov.in.
          </p>

          <h2 className="pt-4 text-2xl font-bold text-slate-900">
            Get in Touch
          </h2>
          <p>
            Questions, corrections, or partnership inquiries are welcome on our{" "}
            <Link
              href="/contact"
              className="font-medium text-blue-600 underline"
            >
              contact page
            </Link>{" "}
            or by emailing <SafeEmail email="support@lastberth.com" />. Privacy
            details, including how advertising cookies work on LastBerth, are in
            our{" "}
            <Link
              href="/privacy"
              className="font-medium text-blue-600 underline"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
