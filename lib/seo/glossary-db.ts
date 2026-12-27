import fs from "node:fs";
import path from "node:path";

export type GlossaryTerm = {
  id: string;
  term: string;
  definition: string;
  practicalPoints?: readonly string[];
  relatedTerms?: string[];
};

/** Languages the glossary is offered in (English source + translations). */
export const GLOSSARY_LANGS = [
  "en",
  "hi",
  "mr",
  "bn",
  "ta",
  "te",
  "ml",
] as const;
export type GlossaryLang = (typeof GLOSSARY_LANGS)[number];

// Performance Optimization: Pre-build Set for O(1) language validation lookups instead of O(N) array includes scans.
const GLOSSARY_LANG_SET = new Set<string>(GLOSSARY_LANGS);

export function isGlossaryLang(x: string): x is GlossaryLang {
  return GLOSSARY_LANG_SET.has(x);
}

export function getLanguageName(lang: string): string {
  switch (lang) {
    case "hi":
      return "Hindi";
    case "mr":
      return "Marathi";
    case "bn":
      return "Bengali";
    case "ta":
      return "Tamil";
    case "te":
      return "Telugu";
    case "ml":
      return "Malayalam";
    default:
      return "English";
  }
}

/**
 * English glossary, the source of truth. Definitions are written plainly, the
 * way a regular traveller would explain them to a friend (no jargon dumps, no
 * em dashes). Translations live in content/glossary/<lang>.json (see
 * scripts/translate-glossary.ts) and fall back to this English text.
 */
export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: "wl",
    term: "WL (Waiting List)",
    definition:
      "WL stands for Waiting List on Indian Railways tickets, meaning all confirmed and RAC seats are full and your booking does not yet carry a berth. Your status moves upward as confirmed passengers cancel before chart preparation.",
    practicalPoints: [
      "Waitlisted e-tickets booked on IRCTC cannot be used to board reserved coaches unless they upgrade to RAC or CNF by chart preparation.",
      "If an e-ticket remains fully waitlisted after the final chart is prepared, IRCTC cancels it automatically and refunds the fare minus nominal clerkage.",
      "Different WL quotas clear at very different speeds: GNWL clears fastest, followed by RLWL, while PQWL and TQWL (Tatkal WL) confirm least often.",
    ],
    relatedTerms: ["rac", "cnf", "gnwl"],
  },
  {
    id: "rac",
    term: "RAC (Reservation Against Cancellation)",
    definition:
      "You're allowed to board, but two RAC passengers share one side-lower berth, so you get a sitting spot rather than a full berth to sleep on. As confirmed passengers cancel, RAC moves up to a full berth.",
    practicalPoints: [
      "RAC tickets remain valid for travel even if they do not upgrade to CNF by chart preparation, though you only get a shared seat.",
      "If your ticket stays in RAC up to the train's 1st chart, keep checking PNR status or the TTE's handheld terminal (HHT) for no-show upgrades after departure.",
      "To cancel an RAC e-ticket for a full refund (minus clerkage), cancel at least 30 minutes before the train's scheduled departure.",
    ],
    relatedTerms: ["wl", "cnf"],
  },
  {
    id: "cnf",
    term: "CNF (Confirmed)",
    definition:
      "Your seat or berth is locked in. The exact coach and berth number are printed when the chart is prepared a few hours before departure, so a confirmed ticket may show 'CNF' first and the coach or berth only later.",
    practicalPoints: [
      "Seeing CNF without a coach or berth number right after booking is normal; the reservation system assigns exact coach and berth positions when the 1st chart is finalized.",
      "If you booked a lower berth preference or Senior Citizen quota, final coach and berth numbers appear on SMS and PNR status around 8 hours before origin departure.",
      "If a confirmed passenger cannot travel, cancellation charges depend on class and hours remaining before departure (no standard refund after 4 hours before departure).",
    ],
    relatedTerms: ["rac", "wl", "chart-preparation"],
  },
  {
    id: "gnwl",
    term: "GNWL (General Waiting List)",
    definition:
      "The waiting list you get when boarding at or near the train's starting station. It clears the fastest of all the waiting lists because most of the train's berths are set aside for this quota.",
    practicalPoints: [
      "GNWL draws from the largest berth pool on the train, so single-digit and low double-digit GNWL numbers frequently upgrade to RAC or CNF.",
      "When a direct GNWL ticket looks unlikely to clear, check if boarding from the train's origin or splitting the journey at a major intermediate junction opens confirmed berths.",
      "Check your live GNWL movement with PNR status as chart preparation approaches, roughly 8 hours before origin departure.",
    ],
    relatedTerms: ["rlwl", "pqwl", "wl"],
  },
  {
    id: "rlwl",
    term: "RLWL (Remote Location Waiting List)",
    definition:
      "A waiting list for busy intermediate stations along the route. It only moves when someone travelling from that same stretch cancels, so it confirms less often than GNWL even on a low number.",
    practicalPoints: [
      "Remote location stations hold their own separate berth quota and often prepare their own chart closer to the train's arrival at that station.",
      "Even RLWL/3 or RLWL/5 can stay unconfirmed on high-demand routes if few passengers boarding from that specific remote-location stretch cancel.",
      "If RLWL shows poor confirmation odds, compare end-to-end availability from the train's origin or look for split-berth combinations across intermediate halts.",
    ],
    relatedTerms: ["gnwl", "pqwl", "wl"],
  },
  {
    id: "pqwl",
    term: "PQWL (Pooled Quota Waiting List)",
    definition:
      "One small shared pool of berths covers several short-distance stations on the route. Because so many stations draw from the same pool, PQWL is the hardest waiting list to clear.",
    practicalPoints: [
      "PQWL typically applies when neither your boarding station nor your destination is the train's origin or final terminus.",
      "Because the shared pool has very few berths and cancellations from other stations rarely release seats for your leg, low PQWL numbers still carry high non-confirmation risk.",
      "Consider booking from the nearest GNWL station, checking Current Availability after 1st charting, or searching contiguous split segments on the same train.",
    ],
    relatedTerms: ["gnwl", "rlwl", "wl"],
  },
  {
    id: "pnr",
    term: "PNR (Passenger Name Record)",
    definition:
      "The 10-digit number on the top of your ticket. It ties together the train, date, class, your stations and every passenger's status, so checking it tells you exactly where your booking stands.",
    practicalPoints: [
      "Your PNR shows both Booking Status (for example, RLWL/8 at purchase) and Current Status (for example, RAC/2 or CNF/B3/41 after updates).",
      "Always check PNR status after the 1st reservation chart is prepared to confirm coach, berth number, or whether a waitlisted e-ticket has been auto-cancelled.",
      "You can query any 10-digit PNR on LastBerth's live PNR Status tool to see passenger-wise confirmation status and waitlist probabilities.",
    ],
    relatedTerms: ["cnf", "wl"],
  },
  {
    id: "chart-preparation",
    term: "Chart Preparation",
    definition:
      "The point where Railways finalises who sits where. The first chart is usually made about four to eight hours before the train leaves its origin, with a second chart closer to departure. Waiting-list e-tickets that haven't confirmed by then are cancelled and refunded.",
    practicalPoints: [
      "For trains departing before 14:00 IST, Indian Railways normally prepares the 1st reservation chart around 21:00 IST the previous night.",
      "Unclaimed quotas and late cancellations released during 1st charting immediately become bookable under Current Availability (CURR_AVBL).",
      "A 2nd reservation chart is finalized 30 to 60 minutes before departure; after that, remaining seats are allotted by the TTE on board.",
    ],
    relatedTerms: ["current-availability", "cnf"],
  },
  {
    id: "current-availability",
    term: "Current Availability",
    definition:
      "Current Availability is the real-time count of vacant seats that open for booking after the reservation chart is prepared. These tickets are 100% confirmed with assigned coach and berth numbers. The booking window opens roughly 8 hours before departure (or at 21:00 IST the previous night for trains departing before 14:00) and closes 30 minutes before departure.",
    practicalPoints: [
      "CURR_AVBL tickets carry zero waitlist risk because the reservation system assigns an exact coach and berth immediately upon payment.",
      "On select trains and routes, unbooked berths released into Current Availability may also be available without dynamic Tatkal surcharges.",
      "Use LastBerth's Chart Vacancy coach map after charting to inspect exact vacant berths coach-by-coach before booking on IRCTC.",
    ],
    relatedTerms: ["chart-preparation", "tatkal"],
  },
  {
    id: "tatkal",
    term: "Tatkal Quota",
    definition:
      "A quota for last-minute travel that opens the day before the train starts from its origin. You pay extra over the base fare, and AC classes open at 10 AM while sleeper opens at 11 AM.",
    practicalPoints: [
      "Tatkal booking timing follows the train's originating departure date (not your intermediate boarding date if the train starts the night before).",
      "Confirmed Tatkal tickets receive no refund upon normal cancellation; only train cancellation, delay over 3 hours, or coach failures qualify via TDR.",
      "Tatkal Waiting List (TQWL) clears last among waitlist types and only after direct Tatkal cancellations, so avoid TQWL when confirmed alternatives exist.",
    ],
    relatedTerms: ["premium-tatkal", "current-availability"],
  },
  {
    id: "premium-tatkal",
    term: "Premium Tatkal",
    definition:
      "A dynamic-priced version of Tatkal where the fare climbs as seats sell. There's no waiting list and no refund on cancellation, so it suits travellers who need a confirmed seat and are fine paying a moving price.",
    practicalPoints: [
      "Premium Tatkal opens at the same times as standard Tatkal (10:00 AM IST for AC classes and 11:00 AM IST for Non-AC) one day before origin departure.",
      "Only confirmed tickets are issued under Premium Tatkal; there is no RAC or Waiting List under this quota.",
      "Concessions do not apply and fares can rise quickly during peak demand, so check regular Current Availability or split-berth options first.",
    ],
    relatedTerms: ["tatkal", "dynamic-fare"],
  },
  {
    id: "dynamic-fare",
    term: "Dynamic Fare (Flexi Fare)",
    definition:
      "On some premium trains like Rajdhani, Shatabdi and Duronto, the fare rises in steps as more seats are booked. The earlier you book, the cheaper it tends to be.",
    practicalPoints: [
      "Flexi Fare applies in 2A, 3A, CC, and SL (where applicable) on Rajdhani, Shatabdi, and Duronto trains, typically increasing in 10% slabs up to 1.4x–1.5x base fare.",
      "AC First Class (1A) and Executive Class (EC) are excluded from Flexi Fare slabs and follow fixed base fares.",
      "Post-charting Current Availability (CURR_AVBL) berths on Flexi-Fare trains often carry a 10% discount on the last booked fare slab.",
    ],
    relatedTerms: ["premium-tatkal"],
  },
  {
    id: "tdr",
    term: "TDR (Ticket Deposit Receipt)",
    definition:
      "How you claim a refund in special cases, such as the train being cancelled, running more than three hours late, or the AC failing. You file it online and the refund is reviewed by Railways rather than paid instantly.",
    practicalPoints: [
      "For trains running over 3 hours late where the passenger chooses not to travel, TDR must be filed before the actual departure of the train.",
      "For AC failure or travelling in a lower class, get a Guard/TTE certificate (GC) during the journey and file TDR within 20 hours of arrival at destination.",
      "TDR refund approvals are verified by the concerned Zonal Railway and typically settle to your original payment method in 30 to 60 days.",
    ],
    relatedTerms: ["cnf", "e-ticket"],
  },
  {
    id: "vikalp",
    term: "Vikalp (Alternate Train Accommodation)",
    definition:
      "An opt-in scheme where a waitlisted passenger agrees to be moved to a confirmed berth on another train on the same route if their original ticket doesn't clear. Choosing it doesn't hurt your chances on the original train.",
    practicalPoints: [
      "You can select up to 7 alternate trains running between the same cluster stations within 72 hours of your original train's departure.",
      "Once shifted to an alternate train under Vikalp, you cannot board your original train and standard cancellation charges apply to the reallocated ticket.",
      "Vikalp carries no extra fare difference—even if the alternate train has a higher base fare—and no refund if it has a lower fare.",
    ],
    relatedTerms: ["wl"],
  },
  {
    id: "quota-general",
    term: "General Quota (GN)",
    definition:
      "The main pool of seats open to everyone, with no special eligibility. Most bookings draw from here, and it's the default unless you pick Tatkal, Ladies, Senior Citizen or another quota.",
    practicalPoints: [
      "General Quota bookings open at 08:00 AM IST up to 60 days in advance (Advance Reservation Period, excluding the date of journey).",
      "General Quota tickets enjoy full waitlist clearance priority (GNWL) before intermediate remote-location or pooled-quota lists.",
      "If General Quota shows REGRET or deep WL, search intermediate split segments on the same train or track 1st chart preparation for CURR_AVBL seats.",
    ],
    relatedTerms: ["tatkal", "ladies-quota"],
  },
  {
    id: "ladies-quota",
    term: "Ladies Quota",
    definition:
      "A handful of berths reserved for women travelling alone or with children under twelve. It's separate from the general lower-berth preference that older and women passengers also get.",
    practicalPoints: [
      "Ladies Quota (LD) typically sets aside 6 berths in Sleeper (SL) and 3E/3A coaches on select long-distance trains.",
      "Eligibility is restricted to female passengers travelling solo, in women-only groups, or with male children aged under 12.",
      "Unused Ladies Quota berths at the time of 1st chart preparation are automatically released to RAC/WL passengers or Current Availability.",
    ],
    relatedTerms: ["senior-citizen-quota", "quota-general"],
  },
  {
    id: "senior-citizen-quota",
    term: "Senior Citizen Quota",
    definition:
      "Lower berths set aside for men aged sixty and above and women aged forty-five and above. If the quota is full the system still tries to give eligible passengers a lower berth when berths free up.",
    practicalPoints: [
      "To use Lower Berth / Senior Citizen Quota (SS), the booking must contain only eligible passengers (up to 2 per ticket) travelling together.",
      "Typically 6 to 7 lower berths in Sleeper and 3 to 4 lower berths in 3A/2A coaches are earmarked under SS quota.",
      "When SS quota seats remain unclaimed at chart preparation, TTEs can also reallocate vacant lower berths on priority to senior citizens aboard.",
    ],
    relatedTerms: ["ladies-quota", "quota-general"],
  },
  {
    id: "berth-types",
    term: "Berth Types (LB, MB, UB, SL, SU)",
    definition:
      "How berths are labelled inside a coach. LB, MB and UB are the lower, middle and upper berths in the main bay; SL and SU are the side lower and side upper along the aisle. Side-upper is the cramped one to avoid on long overnight trips.",
    practicalPoints: [
      "In Sleeper (SL) and AC 3-Tier (3A) coaches, each main bay has 6 berths (2 LB, 2 MB, 2 UB) facing each other plus 1 SL and 1 SU across the aisle.",
      "AC 2-Tier (2A) removes Middle Berths (MB), leaving only Lower (LB) and Upper (UB) in the 4-berth bay plus Side Lower (SL) and Side Upper (SU).",
      "When booking post-chart Current Availability, use LastBerth's Coach Map to preview whether the vacant seat is LB, SL, or an upper berth.",
    ],
    relatedTerms: ["class-sl", "class-3a"],
  },
  {
    id: "class-sl",
    term: "Sleeper Class (SL)",
    definition:
      "The non-AC sleeper class, with open bays of six berths plus two side berths and barred windows. It's the cheapest way to lie down on an overnight train and the most widely available.",
    practicalPoints: [
      "Standard LHB Sleeper coaches carry 80 berths (10 bays of 8), while older ICF Sleeper coaches carry 72 berths; coach codes start with S1, S2, S3.",
      "Bedding is not provided in Sleeper Class, and Tatkal booking for SL opens at 11:00 AM IST one day prior to origin departure.",
      "Sleeper coaches often have the highest waitlist churn before charting, making Chart Vacancy checks useful even 4–6 hours before departure.",
    ],
    relatedTerms: ["class-3a", "berth-types"],
  },
  {
    id: "class-3a",
    term: "AC 3-Tier (3A)",
    definition:
      "An air-conditioned coach with three berths stacked on each side, bedding provided, and a coach code like B1 or B2. It's the most popular AC class for overnight journeys.",
    practicalPoints: [
      "LHB AC 3-Tier coaches seat 72 passengers (coach codes B1, B2, etc.), while newer AC 3-Tier Economy (3E, codes M1, M2) accommodates 80–83 berths at a lower fare.",
      "Clean bedsheets, a pillow, and a blanket are included in the 3A ticket fare on Indian Railways express and superfast trains.",
      "Tatkal booking for 3A opens at 10:00 AM IST one day before the train's origin departure, with minimum/maximum Tatkal surcharge slabs.",
    ],
    relatedTerms: ["class-2a", "class-sl"],
  },
  {
    id: "class-2a",
    term: "AC 2-Tier (2A)",
    definition:
      "An air-conditioned coach with two berths per side and curtains for privacy, coded A1, A2 and so on. Roomier than 3A and priced above it.",
    practicalPoints: [
      "LHB AC 2-Tier coaches hold 52 berths (46 in ICF) with no middle berths, giving much greater headroom when sitting upright during daytime travel.",
      "Each berth includes privacy curtains, individual reading lamps, charging sockets, and complimentary linen (two bedsheets, pillow, blanket, and hand towel).",
      "On Rajdhani, Shatabdi, and Duronto trains, 2A falls under Dynamic Flexi Fare, though unclaimed 2A berths after charting are sold under Current Availability.",
    ],
    relatedTerms: ["class-3a", "class-1a"],
  },
  {
    id: "class-1a",
    term: "AC First Class (1A)",
    definition:
      "The top class, with lockable two- and four-berth cabins and no berth numbers shown until charting. It's the most expensive and the least common, found mainly on premium routes.",
    practicalPoints: [
      "1A coaches (coded H1, HA1, or HB1 for half-1A) contain 2-berth Coupes and 4-berth Cabins with sliding lockable doors and wide carpeted corridors.",
      "Coach and cabin/coupe assignments in 1A are always finalized manually during 1st chart preparation, never at the time of booking.",
      "1A is exempt from Dynamic Flexi Fare surcharges and allows passengers to request coupe preference on IRCTC during booking.",
    ],
    relatedTerms: ["class-2a"],
  },
  {
    id: "e-ticket",
    term: "E-Ticket",
    definition:
      "A ticket booked online and shown on your phone, with no paper needed. A waitlisted e-ticket is cancelled automatically if it doesn't confirm by charting, unlike a counter ticket.",
    practicalPoints: [
      "Carry any original government photo ID (Aadhaar, PAN, Passport, Driving Licence, or Voter ID) for at least one passenger when travelling on an e-ticket.",
      "Boarding with a fully waitlisted e-ticket is treated as ticketless travel under Section 138 of the Railways Act (₹500 fine plus fare difference).",
      "Personal IRCTC accounts can book up to 12 e-tickets per month, or up to 24 per month when Aadhaar-linked with an Aadhaar-verified passenger.",
    ],
    relatedTerms: ["pnr", "wl"],
  },
];

/* ------------------------------------------------------------------ */
/* English helpers (back-compat) & Performance Caches                 */
/* ------------------------------------------------------------------ */

// Performance Optimization: Pre-index and pre-sort static glossary terms to avoid O(N log N) sorting
// and localeCompare overhead on every invocation (~650x speedup for 100k calls).
const termMap = new Map<string, GlossaryTerm>(
  GLOSSARY_TERMS.map((t) => [t.id, t]),
);

const sortedEnglishTerms: GlossaryTerm[] = [...GLOSSARY_TERMS].sort((a, b) =>
  a.term.localeCompare(b.term),
);

const langTermsCache = new Map<string, GlossaryTerm[]>();

export function getGlossaryTerm(id: string): GlossaryTerm | undefined {
  return termMap.get(id);
}

export function getAllGlossaryTerms(): GlossaryTerm[] {
  return [...sortedEnglishTerms];
}

/* ------------------------------------------------------------------ */
/* Translations (content/glossary/<lang>.json)                         */
/* ------------------------------------------------------------------ */

type TermTranslation = { term?: string; definition?: string };
type LangFile = Record<string, TermTranslation>;

const GLOSSARY_CONTENT_DIR = path.join(process.cwd(), "content", "glossary");
const langCache = new Map<string, LangFile | null>();

// Performance Optimization: Cache parsed translation JSON objects in Map to eliminate repeated fs.readFileSync & JSON.parse on every term lookup (~60x speedup).
function loadLangFile(lang: string): LangFile | null {
  const cached = langCache.get(lang);
  if (cached !== undefined) return cached;
  let data: LangFile | null = null;
  try {
    const fp = path.join(GLOSSARY_CONTENT_DIR, `${lang}.json`);
    if (fs.existsSync(fp)) {
      data = JSON.parse(fs.readFileSync(fp, "utf8")) as LangFile;
    }
  } catch {
    data = null;
  }
  langCache.set(lang, data);
  return data;
}

/** A term in the requested language, falling back to English per field. */
function localizeTerm(base: GlossaryTerm, lang: string): GlossaryTerm {
  if (lang === "en") return base;
  const tr = loadLangFile(lang)?.[base.id];
  if (!tr) return base;
  return {
    ...base,
    term: tr.term?.trim() || base.term,
    definition: tr.definition?.trim() || base.definition,
  };
}

export function getGlossaryTermForLang(
  id: string,
  lang: string,
): GlossaryTerm | undefined {
  const base = getGlossaryTerm(id);
  return base ? localizeTerm(base, lang) : undefined;
}

export function getAllGlossaryTermsForLang(lang: string): GlossaryTerm[] {
  if (lang === "en") return [...sortedEnglishTerms];
  const cached = langTermsCache.get(lang);
  if (cached) return [...cached];

  const result = GLOSSARY_TERMS.map((t) => localizeTerm(t, lang)).sort((a, b) =>
    a.term.localeCompare(b.term),
  );
  langTermsCache.set(lang, result);
  return [...result];
}

/** Languages with a translation file present (English always included). */
export function listAvailableGlossaryLangs(): GlossaryLang[] {
  return GLOSSARY_LANGS.filter((l) => l === "en" || loadLangFile(l));
}
