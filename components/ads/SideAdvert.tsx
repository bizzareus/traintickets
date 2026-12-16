"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { trackAdvertClicked, trackAdvertImpression } from "@/lib/analytics";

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
}

const BASE_ADVERT_URL = "https://nariofficial.co/collection/velvet";

export const MAKEMYTRIP_HOTELS_HREF =
  "https://www.gopaisa.com/go2store/id/639?utm_retailer=makemytrip-hotels-coupons-offers-on-booking-today&utm_category=getcashback&wetype=Retailer%20Cashback%20Rate&wecaption=Get%20Cashback";

export const MAKEMYTRIP_ADVERT = {
  href: MAKEMYTRIP_HOTELS_HREF,
  imageSrc: "/advert-makemytrip.jpg",
  mobileImageSrc: "/advert-makemytrip-mobile.jpg",
  imageAlt: "Book hotels with MakeMyTrip and save up to ₹5,000",
  utmCampaign: "makemytrip_hotels",
  /** Web-optimized 2× sidebar creative (1:3). */
  imageWidth: 440,
  imageHeight: 1320,
  aspectClassName: "aspect-[1/3]",
  /** Web-optimized mobile banner (4:1). */
  mobileImageWidth: 1600,
  mobileImageHeight: 400,
  mobileAspectClassName: "aspect-[4/1]",
} as const;

/** MakeMyTrip hotels vertical advert with PostHog impression/click tracking. */
export function MakeMyTripSideAdvert({
  className,
  utmMedium = "external_website_homepage",
}: {
  className?: string;
  utmMedium?: AdvertUtmMedium;
} = {}) {
  return (
    <SideAdvert
      className={className}
      utmMedium={utmMedium}
      utmCampaign={MAKEMYTRIP_ADVERT.utmCampaign}
      href={MAKEMYTRIP_ADVERT.href}
      imageSrc={MAKEMYTRIP_ADVERT.imageSrc}
      imageAlt={MAKEMYTRIP_ADVERT.imageAlt}
      aspectClassName={MAKEMYTRIP_ADVERT.aspectClassName}
      imageWidth={MAKEMYTRIP_ADVERT.imageWidth}
      imageHeight={MAKEMYTRIP_ADVERT.imageHeight}
      unoptimized
    />
  );
}

/** MakeMyTrip hotels horizontal mobile banner (native creative). */
export function MakeMyTripMobileAdvert({
  className,
  utmMedium = "external_website_homepage",
}: {
  className?: string;
  utmMedium?: AdvertUtmMedium;
} = {}) {
  return (
    <MobileAdvert
      className={className}
      utmMedium={utmMedium}
      utmCampaign={MAKEMYTRIP_ADVERT.utmCampaign}
      href={MAKEMYTRIP_ADVERT.href}
      imageSrc={MAKEMYTRIP_ADVERT.mobileImageSrc}
      imageAlt={MAKEMYTRIP_ADVERT.imageAlt}
      aspectClassName={MAKEMYTRIP_ADVERT.mobileAspectClassName}
      imageWidth={MAKEMYTRIP_ADVERT.mobileImageWidth}
      imageHeight={MAKEMYTRIP_ADVERT.mobileImageHeight}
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
}: {
  ref: React.RefObject<HTMLElement | null>;
  href: string;
  format: "vertical" | "mobile";
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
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
  }, [ref, href, format, pathname, utmMedium, utmSource, utmCampaign]);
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
  });

  const handleClick = () => {
    trackAdvertClicked({
      link: href,
      format: "vertical",
      utmMedium,
      utmSource,
      utmCampaign,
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
          <Image
            src={imageSrc}
            alt={imageAlt}
            width={imageWidth}
            height={imageHeight}
            className="h-full w-full rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.01]"
            priority={false}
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
  });

  const handleClick = () => {
    trackAdvertClicked({
      link: href,
      format: "mobile",
      utmMedium,
      utmSource,
      utmCampaign,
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
          <Image
            src={imageSrc}
            alt={imageAlt}
            width={imageWidth}
            height={imageHeight}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 768px, 1200px"
            className="h-full w-full rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.005]"
            priority={false}
            unoptimized={unoptimized}
          />
        </a>
      </div>
    </div>
  );
}
