import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { PageWithMakeMyTripAds } from "@/components/ads/PageWithMakeMyTripAds";
import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/seo/metadata";

export const metadata: Metadata = {
  title: {
    default: "Train Travel Guides & IRCTC Tips | LastBerth",
    template: "%s | LastBerth",
  },
  description:
    "Practical guides on finding confirmed IRCTC train tickets, reservation chart preparation times, Tatkal rules, and split-berth strategies.",
  alternates: {
    types: {
      "application/rss+xml": [
        { url: "/blog/rss.xml", title: "LastBerth Blog RSS Feed" },
      ],
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "LastBerth",
    url: "/blog",
    title: "Train Travel Guides & IRCTC Tips | LastBerth",
    description:
      "Practical guides on finding confirmed IRCTC train tickets, reservation chart preparation times, Tatkal rules, and split-berth strategies.",
    images: [{ ...DEFAULT_OG_IMAGE }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Train Travel Guides & IRCTC Tips | LastBerth",
    description:
      "Practical guides on finding confirmed IRCTC train tickets, reservation chart preparation times, Tatkal rules, and split-berth strategies.",
    images: [DEFAULT_TWITTER_IMAGE],
  },
};

export default function BlogLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-gray-900 antialiased">
      <Header />
      <PageWithMakeMyTripAds utmMedium="external_website_blog">
        {children}
      </PageWithMakeMyTripAds>
    </div>
  );
}
