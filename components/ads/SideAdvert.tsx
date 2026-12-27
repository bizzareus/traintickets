"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { trackAdvertClicked, trackAdvertImpression } from "@/lib/analytics";
import {
  DEFAULT_SIDE_ADVERT_CREATIVE,
  isRemoteAdvertImageSrc,
} from "@/lib/ads/side-advert-creatives";
import { useSideAdvertCreative } from "@/lib/hooks/useSideAdvertCreative";

export type AdvertUtmMedium =
  | "external_website_homepage"
  | "external_website_blog"
  | "external_website_food_menu"
  | "external_website_chart_times"
  | (string & {});

interface SideAdvertProps {
  className?: string;
  utmMedium?: AdvertUtmMedium;
  utmSource?: string;
  utmCampaign?: string;
  /** Full destination URL. When set, UTM params are not appended. */
  href?: string;
  imageSrc?: string;
  imageAlt?: string;
  /** Tailwind aspect utility, e.g. aspect-[220/600] or aspect-[1/3]. */
  aspectClassName?: string;
  imageWidth?: number;
  imageHeight?: number;
  /** Serve the static asset directly (skip `/_next/image`). */
  unoptimized?: boolean;
  creativeId?: string;
  loading?: "lazy" | "eager";
}

interface MobileAdvertProps {
  className?: string;
  utmMedium?: AdvertUtmMedium;
  utmSource?: string;
  utmCampaign?: string;
  href?: string;
  imageSrc?: string;
  imageAlt?: string;
  /** Tailwind aspect utility, e.g. aspect-[4/1] or aspect-[2/1]. */
  aspectClassName?: string;
  imageWidth?: number;
  imageHeight?: number;
  /** Serve the static asset directly (skip `/_next/image`). */
  unoptimized?: boolean;
  creativeId?: string;
  loading?: "lazy" | "eager";
}

const BASE_ADVERT_URL = "https://nariofficial.co/collection/velvet";

export const MAKEMYTRIP_HOTELS_HREF = DEFAULT_SIDE_ADVERT_CREATIVE.href;

export const MAKEMYTRIP_ADVERT = {
  href: DEFAULT_SIDE_ADVERT_CREATIVE.href,
  imageSrc: DEFAULT_SIDE_ADVERT_CREATIVE.imageSrc,
  mobileImageSrc: DEFAULT_SIDE_ADVERT_CREATIVE.mobileImageSrc,
  imageAlt: DEFAULT_SIDE_ADVERT_CREATIVE.imageAlt,
  utmCampaign: DEFAULT_SIDE_ADVERT_CREATIVE.utmCampaign,
  /** Web-optimized 2× sidebar creative (1:3). */
  imageWidth: 440,
  imageHeight: 1320,
  aspectClassName: "aspect-[1/3]",
  /** Web-optimized mobile banner (4:1). */
  mobileImageWidth: 1600,
  mobileImageHeight: 400,
  mobileAspectClassName: "aspect-[4/1]",
} as const;

function AdvertImage({
  src,
  alt,
  width,
  height,
  className,
  sizes,
  unoptimized,
  loading = "lazy",
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  sizes?: string;
  unoptimized?: boolean;
  loading?: "lazy" | "eager";
}) {
  // Remote URLs from PostHog may not be on an allowlisted host — use <img>.
  if (isRemoteAdvertImageSrc(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- arbitrary PostHog CDN hosts
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={className}
        loading={loading}
        decoding="async"
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      className={className}
      loading={loading}
      priority={false}
      unoptimized={unoptimized}
    />
  );
}

/**
 * Vertical advert driven by PostHog `side-adverts` (random sticky creative),
 * falling back to the hardcoded MakeMyTrip creative.
 */
export function MakeMyTripSideAdvert({
  className,
  utmMedium = "external_website_homepage",
}: {
  className?: string;
  utmMedium?: AdvertUtmMedium;
} = {}) {
  const creative = useSideAdvertCreative();
  return (
    <SideAdvert
      className={className}
      utmMedium={utmMedium}
      utmCampaign={creative.utmCampaign}
      href={creative.href}
      imageSrc={creative.imageSrc}
      imageAlt={creative.imageAlt}
      aspectClassName={MAKEMYTRIP_ADVERT.aspectClassName}
      imageWidth={MAKEMYTRIP_ADVERT.imageWidth}
      imageHeight={MAKEMYTRIP_ADVERT.imageHeight}
      creativeId={creative.id}
      unoptimized
    />
  );
}

/**
 * Mobile banner driven by the same PostHog creative as the vertical ad.
 */
export function MakeMyTripMobileAdvert({
  className,
  utmMedium = "external_website_homepage",
  loading = "eager",
}: {
  className?: string;
  utmMedium?: AdvertUtmMedium;
  loading?: "lazy" | "eager";
} = {}) {
  const creative = useSideAdvertCreative();
  return (
    <MobileAdvert
      className={className}
      utmMedium={utmMedium}
      utmCampaign={creative.utmCampaign}
      href={creative.href}
      imageSrc={creative.mobileImageSrc}
      imageAlt={creative.imageAlt}
      aspectClassName={MAKEMYTRIP_ADVERT.mobileAspectClassName}
      imageWidth={MAKEMYTRIP_ADVERT.mobileImageWidth}
      imageHeight={MAKEMYTRIP_ADVERT.mobileImageHeight}
      creativeId={creative.id}
      loading={loading}
      unoptimized
    />
  );
}

export function getAdvertHref({
  utmMedium = "external_website_homepage",
  utmSource = "lastberth",
  utmCampaign = "velvet",
}: {
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
} = {}) {
  const url = new URL(BASE_ADVERT_URL);
  if (utmSource) url.searchParams.set("utm_source", utmSource);
  if (utmMedium) url.searchParams.set("utm_medium", utmMedium);
  if (utmCampaign) url.searchParams.set("utm_campaign", utmCampaign);
  return url.toString();
}

function resolveAdvertHref({
  href,
  utmMedium,
  utmSource,
  utmCampaign,
}: {
  href?: string;
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
}) {
  if (href) return href;
  return getAdvertHref({ utmMedium, utmSource, utmCampaign });
}

function useAdvertImpression({
  ref,
  href,
  format,
  utmMedium,
  utmSource,
  utmCampaign,
  creativeId,
}: {
  ref: React.RefObject<HTMLElement | null>;
  href: string;
  format: "vertical" | "mobile";
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
  creativeId?: string;
}) {
  const pathname = usePathname();
  const lastTrackedPageRef = useRef<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const page =
      pathname ||
      (typeof window !== "undefined" ? window.location.pathname : "");

    // Only fire once per page view
    if (lastTrackedPageRef.current === page) return;

    const recordImpression = () => {
      if (lastTrackedPageRef.current === page) return;
      lastTrackedPageRef.current = page;
      trackAdvertImpression({
        link: href,
        page,
        format,
        utmMedium,
        utmSource,
        utmCampaign,
        creativeId,
      });
    };

    if (typeof IntersectionObserver === "undefined") {
      if (el.offsetParent !== null) recordImpression();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect();
          recordImpression();
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [
    ref,
    href,
    format,
    pathname,
    utmMedium,
    utmSource,
    utmCampaign,
    creativeId,
  ]);
}

/**
 * Vertical skyscraper side advertisement banner (220x600).
 * Defaults to the Nari Velvet creative; pass overrides for other sponsors.
 */
export function SideAdvert({
  className,
  utmMedium = "external_website_homepage",
  utmSource = "lastberth",
  utmCampaign = "velvet",
  href: hrefOverride,
  imageSrc = "/advert.png",
  imageAlt = "Nāri Velvet Collection — A jacket, worth keeping",
  aspectClassName = "aspect-[220/600]",
  imageWidth = 220,
  imageHeight = 600,
  unoptimized = false,
  creativeId,
}: SideAdvertProps) {
  const adRef = useRef<HTMLElement>(null);
  const href = resolveAdvertHref({
    href: hrefOverride,
    utmMedium,
    utmSource,
    utmCampaign,
  });

  useAdvertImpression({
    ref: adRef,
    href,
    format: "vertical",
    utmMedium,
    utmSource,
    utmCampaign,
    creativeId,
  });

  const handleClick = () => {
    trackAdvertClicked({
      link: href,
      format: "vertical",
      utmMedium,
      utmSource,
      utmCampaign,
      creativeId,
    });
  };

  return (
    <aside
      ref={adRef}
      aria-label="Advertisement"
      className={cn("w-[220px] shrink-0", className)}
    >
      <div className="flex flex-col items-center">
        <span className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Advertisement
        </span>
        <a
          href={href}
          onClick={handleClick}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className={cn(
            "shadow-xs group block w-[220px] overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1 transition-all duration-200 hover:border-slate-300 hover:shadow-md",
            aspectClassName,
          )}
        >
          <AdvertImage
            src={imageSrc}
            alt={imageAlt}
            width={imageWidth}
            height={imageHeight}
            className="h-full w-full rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.01]"
            unoptimized={unoptimized}
          />
        </a>
      </div>
    </aside>
  );
}

/**
 * Horizontal banner advertisement for mobile devices (1600x400 / 4:1 ratio).
 * Defaults to the Nari Velvet creative; pass overrides for other sponsors.
 */
export function MobileAdvert({
  className,
  utmMedium = "external_website_homepage",
  utmSource = "lastberth",
  utmCampaign = "velvet",
  href: hrefOverride,
  imageSrc = "/advert_mobile.png",
  imageAlt = "Nāri Velvet Collection — A jacket, worth keeping",
  aspectClassName = "aspect-[4/1]",
  imageWidth = 1600,
  imageHeight = 400,
  unoptimized = false,
  creativeId,
  loading = "eager",
}: MobileAdvertProps) {
  const adRef = useRef<HTMLDivElement>(null);
  const href = resolveAdvertHref({
    href: hrefOverride,
    utmMedium,
    utmSource,
    utmCampaign,
  });

  useAdvertImpression({
    ref: adRef,
    href,
    format: "mobile",
    utmMedium,
    utmSource,
    utmCampaign,
    creativeId,
  });

  const handleClick = () => {
    trackAdvertClicked({
      link: href,
      format: "mobile",
      utmMedium,
      utmSource,
      utmCampaign,
      creativeId,
    });
  };

  return (
    <div
      ref={adRef}
      aria-label="Advertisement"
      className={cn("mt-3 block xl:hidden", className)}
    >
      <div className="flex flex-col items-center">
        <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Advertisement
        </span>
        <a
          href={href}
          onClick={handleClick}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className={cn(
            "shadow-2xs hover:shadow-xs group block w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 p-1 transition-all duration-200 hover:border-slate-300",
            aspectClassName,
          )}
        >
          <AdvertImage
            src={imageSrc}
            alt={imageAlt}
            width={imageWidth}
            height={imageHeight}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 768px, 1200px"
            className="h-full w-full rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.005]"
            loading={loading}
            unoptimized={unoptimized}
          />
        </a>
      </div>
    </div>
  );
}
