import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { GoogleAnalytics } from "./GoogleAnalytics";
import { SiteFooter } from "@/components/SiteFooter";
import { AnalyticsProvider } from "./providers/AnalyticsProvider";
import { SearchCreditsSessionProvider } from "@/components/search-credits/SearchCreditsSessionProvider";
import { listPopularChartTimes } from "@/lib/chartTimes";
import { listTrainFoodMenuIndex } from "@/lib/trainFoodMenu";
import { DeferredMonetizationScripts } from "@/components/DeferredMonetizationScripts";
import { getBaseUrl } from "@/lib/site-url";
import { resolveHtmlLang } from "@/lib/seo/metadata";
import { headers } from "next/headers";
import { getSorankArticle } from "@/lib/sorank";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
  preload: true,
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
  adjustFontFallback: "Arial",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "optional",
  preload: true,
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Menlo",
    "Monaco",
    "Consolas",
    "monospace",
  ],
  adjustFontFallback: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

const baseUrl = getBaseUrl();

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "LastBerth – Find Confirmed Train Tickets & Smart Seat Finder",
    template: "%s | LastBerth",
  },
  description:
    "Find confirmed Indian Railways train tickets for immediate journeys. Search trains, discover split-berth options, and track chart preparation times.",
  authors: [{ name: "LastBerth", url: "https://lastberth.com" }],
  creator: "LastBerth",
  publisher: "LastBerth",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  // Stable public/ assets (not app/favicon.ico metadata route) so Cloudflare
  // can cache with a stable ETag/Last-Modified instead of perpetual EXPIRED.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-icon", type: "image/png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "LastBerth",
    title: "LastBerth – Find Confirmed Train Tickets & Smart Seat Finder",
    description:
      "Find confirmed Indian Railways train tickets for immediate journeys. Search trains, discover split-berth options, and track chart preparation times.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "LastBerth – Find Confirmed Train Tickets",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "LastBerth – Find Confirmed Train Tickets & Smart Seat Finder",
    description:
      "Find confirmed Indian Railways train tickets for immediate journeys. Search trains, discover split-berth options, and track chart preparation times.",
    images: ["/twitter-image"],
  },
  alternates: {
    types: {
      "application/rss+xml": [
        { url: "/blog/rss.xml", title: "LastBerth Blog RSS Feed" },
      ],
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  other: {
    "msvalidate.01": "A5FB463C1706FB1DE5F75D9D754846D4",
    "cuelinks-verification": "VERIFY-CL-L3VF8U94",
  },
};

const rootEntityJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${baseUrl}/#organization`,
      name: "LastBerth",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        "@id": `${baseUrl}/#logo`,
        url: `${baseUrl}/apple-icon`,
        width: 180,
        height: 180,
        caption: "LastBerth",
      },
      image: {
        "@id": `${baseUrl}/#logo`,
      },
      description:
        "Independent Indian Railways meta-search and seat discovery platform helping travellers find confirmed train tickets, station chart preparation times, and vacant berths.",
      founder: {
        "@type": "Person",
        "@id": `${baseUrl}/#person-kartik-arora`,
        name: "Kartik Arora",
        jobTitle: "Railway Travel Expert",
        url: `${baseUrl}/about`,
        sameAs: ["https://linkedin.com/in/kartikarora"],
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@lastberth.com",
        url: `${baseUrl}/contact`,
      },
      areaServed: {
        "@type": "Country",
        name: "India",
      },
      knowsAbout: [
        "Indian Railways",
        "IRCTC Reservation Charts",
        "Train Seat Availability",
        "PNR Status",
        "Tatkal Booking Rules",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${baseUrl}/#website`,
      name: "LastBerth",
      description:
        "Find confirmed train tickets for immediate journeys. Search your train, get the best seat options and book on IRCTC.",
      url: baseUrl,
      publisher: {
        "@id": `${baseUrl}/#organization`,
      },
      inLanguage: "en-IN",
    },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const chartTimesPages = listPopularChartTimes().slice(0, 6);
  const foodMenuPages = listTrainFoodMenuIndex().slice(0, 6);
  const headerStore = await headers();
  const pathname =
    headerStore.get("x-sorank-path") ||
    headerStore.get("next-url") ||
    headerStore.get("x-invoke-path") ||
    "";
  const blogSlug =
    pathname.startsWith("/blog/") &&
    pathname.split("/").filter(Boolean).length === 2
      ? pathname.split("/").filter(Boolean)[1]
      : null;
  const sorankArticle = blogSlug ? await getSorankArticle(blogSlug) : null;
  const htmlLang = resolveHtmlLang(pathname, sorankArticle?.language);
  return (
    <html lang={htmlLang} suppressHydrationWarning>
      <head>
        {sorankArticle?.jsonLd ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(sorankArticle.jsonLd),
            }}
          />
        ) : null}
        {/* Impact requires a non-standard `value` attribute (not `content`). */}
        <meta
          name="impact-site-verification"
          {...({
            value: "fffae77c-881a-4913-bce4-e89467af91ef",
          } as Record<string, string>)}
        />
        {/* Adcash ads temporarily disabled
        <Script
          id="aclib"
          src="//acscdn.com/script/aclib.js"
          strategy="beforeInteractive"
        />
        */}
        <Script
          id="gtm-script"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-MMNZJJZ6');`,
          }}
        />
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />
        <link rel="preconnect" href="https://us.i.posthog.com" />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="preconnect" href="https://www.google-analytics.com" />
        <link
          rel="api-catalog"
          href="/.well-known/api-catalog"
          type="application/linkset+json"
        />
        <link rel="service-desc" href="/openapi.json" type="application/json" />
        <link rel="describedby" href="/llms.txt" type="text/plain" />
        <link
          rel="alternate"
          href="/llms-full.txt"
          type="text/plain"
          title="Full LLM Context"
        />
        <link rel="service-doc" href="/blog" type="text/html" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
        suppressHydrationWarning
      >
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-MMNZJJZ6"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {/* Analytics first so PostHog client chunk + eager init run before other interactive scripts */}
        <AnalyticsProvider>
          <SearchCreditsSessionProvider>
            <div className="flex min-h-screen flex-col">
              <main className="min-h-[75vh] flex-1">{children}</main>
              <SiteFooter
                chartTimesPages={chartTimesPages}
                foodMenuPages={foodMenuPages}
              />
            </div>
          </SearchCreditsSessionProvider>
        </AnalyticsProvider>
        <GoogleAnalytics />
        <DeferredMonetizationScripts />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(rootEntityJsonLd),
          }}
        />
      </body>
    </html>
  );
}
