import type { Metadata } from "next";
import Link from "next/link";
import TatkalPlannerClient from "./TatkalPlannerClient";
import { getTatkalFaqs } from "@/lib/tatkalPlanner";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "Tatkal Booking Date Calculator (2026)",
  description:
    "Find the exact IRCTC Tatkal booking date and opening time for AC (10 AM) and Sleeper/2S (11 AM), including multi-day trains and Master List freeze windows.",
  canonical: "/tatkal-planner",
});

export default function TatkalPlannerPage() {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/tatkal-planner`;
  const faqs = getTatkalFaqs();

  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${canonicalUrl}#webapp`,
    name: "Tatkal Booking Date Calculator",
    url: canonicalUrl,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    provider: { "@id": `${baseUrl}/#organization` },
    applicationCategory: "TravelApplication",
    operatingSystem: "All",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
    description:
      "Free tool to calculate the exact IRCTC Tatkal booking date and 10:00 AM AC / 11:00 AM Non-AC opening times with a live countdown.",
  };

  const webPageSchema = buildWebPageJsonLd({
    url: canonicalUrl,
    name: "Tatkal Booking Date Calculator (2026)",
    description:
      "Find the exact IRCTC Tatkal booking date and opening time for AC (10 AM) and Sleeper/2S (11 AM), including multi-day trains.",
    baseUrl,
    mainEntity: { "@id": `${canonicalUrl}#webapp` },
  });

  const faqSchema = buildFaqPageJsonLd(faqs);

  const breadcrumbSchema = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Tatkal Planner", item: canonicalUrl },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-blue-600">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">Tatkal Planner</span>
      </nav>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          Tatkal booking date calculator
        </h1>
        <p className="mt-2 text-slate-600">
          Enter your journey date and class to see the exact IRCTC Tatkal
          opening date and time — including trains that start a day before you
          board.
        </p>
      </header>

      <div className="mb-10">
        <TatkalPlannerClient />
      </div>

      <article className="prose prose-slate max-w-none prose-headings:scroll-mt-24">
        <h2>How is the Tatkal booking date calculated?</h2>
        <p>
          Tatkal opens <strong>one day before</strong> the train leaves its{" "}
          <em>originating station</em>, not your boarding station. If a train
          starts from New Delhi on Friday, Tatkal for that rake opens on
          Thursday for every passenger on it.
        </p>
        <p>
          On multi-day journeys this trips people up. If the train leaves source
          on Monday and you board on Tuesday, Tatkal still opens on{" "}
          <strong>Sunday</strong> — one day before origin departure. Use the
          &ldquo;train starts earlier&rdquo; field above when that applies.
        </p>

        <h2>When does Tatkal open for AC and Non-AC?</h2>
        <p>
          IRCTC staggers opening times so AC and Non-AC traffic do not hit the
          servers together:
        </p>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Classes</th>
                <th>Opens at</th>
                <th>Master List freeze</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>AC (2A, 3A, 3E, CC, EC)</td>
                <td>10:00 AM IST</td>
                <td>09:50–10:10 AM IST</td>
              </tr>
              <tr>
                <td>Non-AC (SL, 2S)</td>
                <td>11:00 AM IST</td>
                <td>10:50–11:10 AM IST</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          First AC (1A) and Executive Anubhuti do not have a Tatkal quota.
          During the freeze window you cannot add or edit saved passengers, so
          save names, ages, and berth preferences at least 15 minutes before
          opening.
        </p>

        <h2>What if Tatkal sells out?</h2>
        <p>
          On busy routes Tatkal can disappear in under a minute. Two practical
          options remain:
        </p>
        <ol>
          <li>
            <Link href="/">Finding Smart Seats</Link> — search confirmed
            contiguous segments on the same train when the direct journey shows
            waitlist.
          </li>
          <li>
            <Link href="/chart-vacancy">Chart vacancy</Link> — after the first
            reservation chart (about 8–10 hours before departure, or 20:00–21:00
            IST the previous evening for trains leaving before 14:00), leftover
            and cancelled berths sell as current availability at normal fares.
            Check <Link href="/chart-times">chart preparation times</Link> for
            your train.
          </li>
        </ol>

        <h2>Frequently asked questions</h2>
        {faqs.map((faq) => (
          <div key={faq.question}>
            <h3>{faq.question}</h3>
            <p>{faq.answer}</p>
          </div>
        ))}

        <p>
          Related: <Link href="/pnr-status">PNR status check</Link> ·{" "}
          <Link href="/chart-times">train chart preparation times</Link> ·{" "}
          <Link href="/chart-vacancy">chart vacancy map</Link> ·{" "}
          <Link href="/blog/ultimate-tatkal-booking-guide-speed-hacks">
            Tatkal booking guide
          </Link>
        </p>
      </article>
    </>
  );
}
