import type { Metadata } from "next";

export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "LastBerth – Find Confirmed Train Tickets",
} as const;

export const DEFAULT_TWITTER_IMAGE = "/twitter-image";

const OG_LOCALE_BY_LANG: Record<string, string> = {
  en: "en_IN",
  hi: "hi_IN",
  mr: "mr_IN",
  bn: "bn_IN",
  ta: "ta_IN",
  te: "te_IN",
  ml: "ml_IN",
};

const isNonEnLocale = (lang?: string): lang is string =>
  Boolean(lang && lang !== "en" && lang in OG_LOCALE_BY_LANG);

/** Resolve the HTML `lang` attribute from a request pathname (or explicit override). */
export function resolveHtmlLang(
  pathname: string,
  overrideLang?: string | null,
): string {
  const override = overrideLang?.trim();
  if (override) return override;

  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0];
  if (isNonEnLocale(first)) return first;
  if (
    (first === "blog" || first === "glossary") &&
    isNonEnLocale(segments[1])
  ) {
    return segments[1];
  }
  return "en";
}

/** Resolve an OpenGraph locale code (e.g. "hi_IN") from a route language code. */
export function getOgLocale(lang?: string): string {
  return (lang && OG_LOCALE_BY_LANG[lang]) || "en_IN";
}

/** Build consistent OpenGraph metadata so subpages keep their own url and og:image. */
export function buildOpenGraph({
  title,
  description,
  url,
  type = "website",
  lang,
  publishedTime,
  modifiedTime,
}: {
  title: string;
  description: string;
  url: string;
  type?: "website" | "article";
  lang?: string;
  publishedTime?: string;
  modifiedTime?: string;
}): NonNullable<Metadata["openGraph"]> {
  return {
    type,
    locale: getOgLocale(lang),
    siteName: "LastBerth",
    title,
    description,
    url,
    images: [{ ...DEFAULT_OG_IMAGE }],
    ...(type === "article" && publishedTime ? { publishedTime } : {}),
    ...(type === "article" && modifiedTime ? { modifiedTime } : {}),
  };
}

/** Build consistent Twitter summary_large_image metadata. */
export function buildTwitterCard({
  title,
  description,
}: {
  title: string;
  description: string;
}): NonNullable<Metadata["twitter"]> {
  return {
    card: "summary_large_image",
    title,
    description,
    images: [DEFAULT_TWITTER_IMAGE],
  };
}

function truncateAtWord(
  text: string,
  max: number,
  minBoundary: number,
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sliced = clean.slice(0, max - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > minBoundary ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

/** Cap a page title prefix at a clean word boundary so "%s | LastBerth" stays <= 60 chars. */
export function truncateTitle(text: string, max = 48): string {
  return truncateAtWord(text, max, 20);
}

/** Pick the first non-empty title candidate that fits within `max` chars, avoiding ellipsis truncation. */
export function pickFittingTitle(
  candidates: readonly string[],
  max = 48,
): string {
  const cleaned = candidates
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  for (const candidate of cleaned) {
    if (candidate.length <= max) return candidate;
  }
  return truncateTitle(cleaned[cleaned.length - 1] ?? "", max);
}

/** Compact verbose Indian Railways train-type suffixes when building length-constrained SEO titles. */
export function shortenTrainName(trainName: string): string {
  return trainName
    .replace(/\bVande Bharat Sleeper Express\b/gi, "Vande Bharat Sleeper")
    .replace(/\bVande Bharat Express\b/gi, "Vande Bharat")
    .replace(/\bSuperfast Express\b/gi, "SF Express")
    .replace(/\bExpress\b/gi, "Exp")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cap a meta description at a clean word boundary within SEO display limits. */
export function truncateMetaDescription(text: string, max = 158): string {
  return truncateAtWord(text, max, 80);
}

/**
 * Pick the longest suffix that keeps `base + " " + suffix` within `max` chars
 * (avoiding ellipsis truncation) when `base` is shorter than `minTarget`.
 */
export function composeMetaDescription(
  base: string,
  suffixes: readonly string[] = [],
  max = 158,
  minTarget = 120,
): string {
  const cleanBase = base.replace(/\s+/g, " ").trim();
  if (cleanBase.length > max) {
    return truncateMetaDescription(cleanBase, max);
  }
  if (cleanBase.length < minTarget) {
    for (const suffix of suffixes) {
      const cleanSuffix = suffix.replace(/\s+/g, " ").trim();
      if (!cleanSuffix) continue;
      const combined = `${cleanBase} ${cleanSuffix}`;
      if (combined.length <= max) return combined;
    }
  }
  return cleanBase;
}

export const DEFAULT_GOOGLEBOT_ROBOTS = {
  index: true,
  follow: true,
  "max-video-preview": -1,
  "max-image-preview": "large",
  "max-snippet": -1,
} as const;

function resolveRobots(
  robots: Metadata["robots"] | undefined,
): Metadata["robots"] | undefined {
  if (!robots || typeof robots !== "object" || "googleBot" in robots) {
    return robots;
  }
  if (robots.index === false) {
    return robots;
  }
  return {
    ...robots,
    googleBot: {
      ...DEFAULT_GOOGLEBOT_ROBOTS,
      ...(robots.follow === false ? { follow: false } : {}),
    },
  };
}

/** Build complete Next.js Metadata (canonical, OG, Twitter card) without duplicating boilerplate. */
export function buildPageMetadata({
  title,
  description,
  canonical,
  type = "website",
  lang,
  languages,
  keywords,
  robots,
  maxTitleChars = 48,
}: {
  title: string;
  description: string;
  canonical: string;
  type?: "website" | "article";
  lang?: string;
  languages?: Record<string, string>;
  keywords?: string[];
  robots?: Metadata["robots"];
  maxTitleChars?: number;
}): Metadata {
  const safeTitle = truncateTitle(title, maxTitleChars);
  const safeDescription = truncateMetaDescription(description);
  const socialTitle = `${safeTitle} | LastBerth`;
  const resolvedRobots = resolveRobots(robots);

  return {
    title: safeTitle,
    description: safeDescription,
    ...(keywords ? { keywords } : {}),
    ...(resolvedRobots ? { robots: resolvedRobots } : {}),
    alternates: {
      canonical,
      ...(languages ? { languages } : {}),
    },
    openGraph: buildOpenGraph({
      title: socialTitle,
      description: safeDescription,
      url: canonical,
      type,
      lang,
    }),
    twitter: buildTwitterCard({
      title: socialTitle,
      description: safeDescription,
    }),
  };
}

/** Build consistent hreflang alternates (lang + lang-IN + x-default) from a URL mapper. */
export function buildLocalizedHreflang(
  langs: readonly string[],
  urlForLang: (lang: string) => string,
  defaultLang = "en",
): Record<string, string> {
  const alternates: Record<string, string> = {};
  for (const lang of langs) {
    const u = urlForLang(lang);
    alternates[lang] = u;
    alternates[`${lang}-IN`] = u;
  }
  alternates["x-default"] = urlForLang(defaultLang);
  return alternates;
}

/** Build schema.org FAQPage JSON-LD from question/answer pairs. */
export function buildFaqPageJsonLd(
  faqs: ReadonlyArray<{ question: string; answer: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/** Build schema.org BreadcrumbList JSON-LD from (name, item) pairs. */
export function buildBreadcrumbJsonLd(
  items: ReadonlyArray<{ name: string; item: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((entry, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

/** Build schema.org WebPage / CollectionPage JSON-LD connected to the root #website entity. */
export function buildWebPageJsonLd({
  url,
  name,
  description,
  baseUrl,
  type = "WebPage",
  inLanguage = "en-IN",
  mainEntity,
  breadcrumb,
  dateModified,
}: {
  url: string;
  name: string;
  description: string;
  baseUrl: string;
  type?: "WebPage" | "CollectionPage" | "AboutPage" | "ContactPage";
  inLanguage?: string;
  mainEntity?: Record<string, unknown>;
  breadcrumb?: Record<string, unknown>;
  dateModified?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#webpage`,
    name,
    description,
    url,
    inLanguage,
    isPartOf: { "@id": `${baseUrl}/#website` },
    ...(dateModified ? { dateModified } : {}),
    ...(mainEntity ? { mainEntity } : {}),
    ...(breadcrumb ? { breadcrumb } : {}),
  };
}

/** Build schema.org ItemList JSON-LD for train family hub pages. */
export function buildTrainTripItemListJsonLd({
  name,
  trains,
  baseUrl,
  familyLabel,
  limit = 20,
}: {
  name: string;
  trains: ReadonlyArray<{
    trainName: string;
    trainNumber: string;
    trainDetailUrl: string;
    originStation: { name: string };
    destinationStation: { name: string };
  }>;
  baseUrl: string;
  familyLabel: string;
  limit?: number;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: trains.length,
    itemListElement: trains.slice(0, limit).map((t, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "Trip",
        name: t.trainName,
        identifier: t.trainNumber,
        url: `${baseUrl}${t.trainDetailUrl}`,
        description: `${familyLabel} from ${t.originStation.name} to ${t.destinationStation.name}`,
        provider: {
          "@type": "Organization",
          name: "Indian Railways",
        },
      },
    })),
  };
}
