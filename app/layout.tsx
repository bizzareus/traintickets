import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import Link from "next/link";
import { GoogleAnalytics } from "./GoogleAnalytics";
import { AnalyticsProvider } from "./providers/AnalyticsProvider";
import { SearchCreditsSessionProvider } from "@/components/search-credits/SearchCreditsSessionProvider";
import { listPopularChartTimes } from "@/lib/chartTimes";
import { listTrainFoodMenuIndex } from "@/lib/trainFoodMenu";
import { AdSenseScriptLoader } from "@/components/AdSenseScriptLoader";
import { EmeraldScriptLoader } from "@/components/EmeraldScriptLoader";
import { getBaseUrl } from "@/lib/site-url";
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
        name: "Kartik Arora",
        jobTitle: "Railway Travel Expert",
        url: "https://linkedin.com/in/kartikarora",
        sameAs: ["https://linkedin.com/in/kartikarora"],
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@lastberth.com",
        url: `${baseUrl}/contact`,
      },
      sameAs: ["https://linkedin.com/in/kartikarora"],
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const chartTimesPages = listPopularChartTimes().slice(0, 6);
  const foodMenuPages = listTrainFoodMenuIndex().slice(0, 6);
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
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
        <AdSenseScriptLoader />
        <EmeraldScriptLoader />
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
            <footer className="content-visibility-auto border-t border-slate-200 bg-slate-50 py-12 text-sm text-slate-600">
              <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 sm:px-6 md:grid-cols-3 lg:grid-cols-5 lg:px-8">
                <div>
                  <h3 className="mb-4 font-bold text-slate-900">LastBerth</h3>
                  <p>
                    Find confirmed train tickets and predict waiting list
                    confirmations across Indian Railways.
                  </p>
                </div>
                <div>
                  <h3 className="mb-4 font-bold text-slate-900">Resources</h3>
                  <ul className="space-y-2">
                    <li>
                      <Link
                        href="/tatkal-planner"
                        className="hover:text-blue-600"
                      >
                        Tatkal Planner & Clock
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/chart-vacancy"
                        className="hover:text-blue-600"
                      >
                        Chart Vacancy & Coach Map
                      </Link>
                    </li>
                    <li>
                      <Link href="/pnr-status" className="hover:text-blue-600">
                        PNR Status
                      </Link>
                    </li>
                    <li>
                      <Link href="/blog" className="hover:text-blue-600">
                        Guides
                      </Link>
                    </li>
                    <li>
                      <Link href="/glossary" className="hover:text-blue-600">
                        Railway Glossary
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="mb-4 font-bold text-slate-900">Top Routes</h3>
                  <ul className="space-y-2">
                    <li>
                      <Link
                        href="/routes/delhi-to-mumbai"
                        className="hover:text-blue-600"
                      >
                        Delhi to Mumbai (Rajdhani 12952)
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/routes/delhi-to-patna"
                        className="hover:text-blue-600"
                      >
                        Delhi to Patna (Rajdhani 12310)
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/routes/mumbai-to-bengaluru"
                        className="hover:text-blue-600"
                      >
                        Mumbai to Bengaluru (Udyan 11301)
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/routes/chennai-to-bengaluru"
                        className="hover:text-blue-600"
                      >
                        Chennai to Bengaluru (Shatabdi 12007)
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/routes/kolkata-to-delhi"
                        className="hover:text-blue-600"
                      >
                        Kolkata to Delhi (Rajdhani 12301)
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/routes/mumbai-to-ahmedabad"
                        className="hover:text-blue-600"
                      >
                        Mumbai to Ahmedabad (Shatabdi 12009)
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="mb-4 font-bold text-slate-900">
                    <Link href="/chart-times" className="hover:text-blue-600">
                      Chart Times
                    </Link>
                  </h3>
                  <ul className="space-y-2">
                    {chartTimesPages.length > 0 ? (
                      chartTimesPages.map((t) => (
                        <li key={t.slug}>
                          <Link
                            href={`/chart-times/${t.slug}`}
                            className="hover:text-blue-600"
                          >
                            {t.trainName || t.trainNumber} ({t.trainNumber})
                          </Link>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Link
                          href="/chart-times"
                          className="hover:text-blue-600"
                        >
                          Browse train chart times
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-4 font-bold text-slate-900">
                    <Link
                      href="/irctc-train-food-menu"
                      className="hover:text-blue-600"
                    >
                      Food Menu
                    </Link>
                  </h3>
                  <ul className="space-y-2">
                    {foodMenuPages.length > 0 ? (
                      foodMenuPages.map(
                        (t: {
                          slug: string;
                          trainName?: string;
                          trainNumber: string;
                        }) => (
                          <li key={t.slug}>
                            <Link
                              href={`/irctc-train-food-menu/${t.slug}`}
                              className="hover:text-blue-600"
                            >
                              {t.trainName || t.trainNumber} ({t.trainNumber})
                            </Link>
                          </li>
                        ),
                      )
                    ) : (
                      <li>
                        <Link
                          href="/irctc-train-food-menu"
                          className="hover:text-blue-600"
                        >
                          Browse train food menus
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
              <div className="mx-auto mt-10 flex max-w-7xl flex-col gap-2 border-t border-slate-200 px-4 pt-6 text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                <p>
                  &copy; {new Date().getFullYear()} LastBerth. All rights
                  reserved.
                </p>
                <nav className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                  <Link href="/about" className="hover:text-blue-600">
                    About Us
                  </Link>
                  <Link href="/contact" className="hover:text-blue-600">
                    Contact Us
                  </Link>
                  <Link href="/refund" className="hover:text-blue-600">
                    Request Refund
                  </Link>
                  <Link href="/privacy" className="hover:text-blue-600">
                    Privacy Policy
                  </Link>
                  <Link href="/terms" className="hover:text-blue-600">
                    Terms of Service
                  </Link>
                  <Link href="/disclaimer" className="hover:text-blue-600">
                    Disclaimer
                  </Link>
                </nav>
              </div>
              <div className="mx-auto mt-6 max-w-7xl px-4 text-center text-slate-500 sm:px-6 lg:px-8">
                <p>
                  Made with <span aria-hidden="true">❤️</span>
                  <span className="sr-only">love</span> by{" "}
                  <a
                    href="https://linkedin.com/in/kartikarora"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-blue-600 hover:underline"
                  >
                    Kartik
                  </a>
                </p>
              </div>
            </footer>
          </div>
          </SearchCreditsSessionProvider>
        </AnalyticsProvider>
        <GoogleAnalytics />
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
