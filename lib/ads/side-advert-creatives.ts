/**
 * Side / mobile banner creatives from the PostHog `side-adverts` flag payload.
 *
 * Payload shape (JSON):
 * {
 *   "creatives": [
 *     {
 *       "id": "makemytrip-hotels",
 *       "href": "https://…",
 *       "imageSrc": "/advert-makemytrip.jpg",
 *       "mobileImageSrc": "/advert-makemytrip-mobile.jpg",
 *       "imageAlt": "Book hotels with MakeMyTrip…",
 *       "utmCampaign": "makemytrip_hotels"
 *     }
 *   ]
 * }
 *
 * A bare creatives array is also accepted. When the flag is off / loading /
 * malformed, callers fall back to DEFAULT_SIDE_ADVERT_CREATIVE.
 */

export const SIDE_ADVERTS_FLAG_KEY = "side-adverts";

export const SIDE_ADVERT_PICK_STORAGE_KEY = "lb:side-advert-creative-id";

export type SideAdvertCreative = {
  id: string;
  href: string;
  imageSrc: string;
  mobileImageSrc: string;
  imageAlt: string;
  utmCampaign: string;
};

export const DEFAULT_SIDE_ADVERT_CREATIVE: SideAdvertCreative = {
  id: "makemytrip-hotels",
  href: "https://www.gopaisa.com/go2store/id/639?utm_retailer=makemytrip-hotels-coupons-offers-on-booking-today&utm_category=getcashback&wetype=Retailer%20Cashback%20Rate&wecaption=Get%20Cashback",
  imageSrc: "/advert-makemytrip.jpg",
  mobileImageSrc: "/advert-makemytrip-mobile.jpg",
  imageAlt: "Book hotels with MakeMyTrip and save up to ₹5,000",
  utmCampaign: "makemytrip_hotels",
};

function nonEmptyString(value: unknown, max = 2048): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function creativeList(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "object" || raw === null || !("creatives" in raw)) {
    return null;
  }
  return Array.isArray(raw.creatives) ? raw.creatives : null;
}

function parseCreative(raw: unknown): SideAdvertCreative | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const id = nonEmptyString(record.id, 80);
  const href = nonEmptyString(record.href);
  const imageSrc = nonEmptyString(record.imageSrc);
  const mobileImageSrc =
    nonEmptyString(record.mobileImageSrc) ?? nonEmptyString(record.imageSrc);
  const imageAlt =
    nonEmptyString(record.imageAlt, 200) ??
    DEFAULT_SIDE_ADVERT_CREATIVE.imageAlt;
  const utmCampaign =
    nonEmptyString(record.utmCampaign, 80) ??
    DEFAULT_SIDE_ADVERT_CREATIVE.utmCampaign;
  if (!id || !href || !imageSrc || !mobileImageSrc) return null;
  if (!/^https?:\/\//i.test(href)) return null;
  if (!/^https?:\/\//i.test(imageSrc) && !imageSrc.startsWith("/")) {
    return null;
  }
  if (
    !/^https?:\/\//i.test(mobileImageSrc) &&
    !mobileImageSrc.startsWith("/")
  ) {
    return null;
  }
  return { id, href, imageSrc, mobileImageSrc, imageAlt, utmCampaign };
}

/** Parse a PostHog payload into creatives, or null when absent/malformed. */
export function parseSideAdvertCreatives(
  payload: unknown,
): SideAdvertCreative[] | null {
  let raw: unknown = payload;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }

  const list = creativeList(raw);
  if (!list) return null;

  const creatives: SideAdvertCreative[] = [];
  for (const item of list) {
    const creative = parseCreative(item);
    if (!creative) return null;
    creatives.push(creative);
  }
  return creatives.length > 0 ? creatives : null;
}

function readStoredCreativeId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SIDE_ADVERT_PICK_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredCreativeId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SIDE_ADVERT_PICK_STORAGE_KEY, id);
  } catch {
    // Ignore quota / private-mode failures — pick still works in-memory.
  }
}

/**
 * Pick one creative for this browser session. Reuses the sessionStorage id when
 * it still exists in `creatives`; otherwise chooses uniformly at random.
 */
export function pickSideAdvertCreative(
  creatives: SideAdvertCreative[],
  random: () => number = Math.random,
): SideAdvertCreative {
  if (creatives.length === 0) return DEFAULT_SIDE_ADVERT_CREATIVE;
  if (creatives.length === 1) {
    writeStoredCreativeId(creatives[0]!.id);
    return creatives[0]!;
  }

  const storedId = readStoredCreativeId();
  const stored = storedId
    ? creatives.find((creative) => creative.id === storedId)
    : undefined;
  if (stored) return stored;

  const index = Math.min(
    creatives.length - 1,
    Math.max(0, Math.floor(random() * creatives.length)),
  );
  const picked = creatives[index]!;
  writeStoredCreativeId(picked.id);
  return picked;
}

export function isRemoteAdvertImageSrc(src: string): boolean {
  return /^https?:\/\//i.test(src);
}
