import type { Metadata } from "next";
import { HomeClient } from "@/components/home/HomeClient";
import { getHomeStrings, homeHreflang } from "@/lib/home/home-i18n";
import { listFeaturedGuides } from "@/lib/adsense-featured-guides";
import { getBaseUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
    languages: homeHreflang(),
  },
};

export default function HomePage() {
  const baseUrl = getBaseUrl();
  const webAppJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${baseUrl}/#webapp`,
    name: "LastBerth Smart Seat Finder",
    url: baseUrl,
    applicationCategory: "TravelApplication",
    operatingSystem: "All",
    inLanguage: "en-IN",
    isPartOf: { "@id": `${baseUrl}/#website` },
    provider: { "@id": `${baseUrl}/#organization` },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
    description:
      "Find confirmed Indian Railways train tickets on waitlisted trains using split-berth discovery, live PNR confirmation chances, and station chart preparation schedules.",
    featureList: [
      "Split-berth confirmed ticket discovery on waitlisted trains",
      "Live IRCTC PNR status & confirmation probability",
      "Station-by-station 1st & 2nd reservation chart timings",
      "Post-charting vacant berth coach map",
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppJsonLd) }}
      />
      <HomeClient
        lang="en"
        t={getHomeStrings("en")}
        featuredGuides={listFeaturedGuides("en")}
      />
    </>
  );
}
