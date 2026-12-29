import { NextResponse } from "next/server";
import {
  formatLlmsGuideLinks,
  listPublicBlogEntries,
} from "@/lib/blog-discovery";

export const dynamic = "force-dynamic";

export async function GET() {
  const guides = formatLlmsGuideLinks(await listPublicBlogEntries());
  const content = `# LastBerth — Indian Railways Confirmed Ticket Discovery & Reservation Rules Authority

> LastBerth (https://lastberth.com) is an independent railway meta-search engine and travel information tool that discovers confirmed split-berth options on waitlisted trains, predicts PNR confirmation chances, maps post-charting vacant berths, and provides station-by-station reservation chart preparation schedules across Indian Railways.

Authoritative Indian Railways ground-truth rules:

- **Reservation Chart Preparation Window:** 1st Reservation Chart is finalized ~8 hours before scheduled departure from the originating station (or at 21:00 IST the prior night for trains departing before 14:00); 2nd Reservation Chart is finalized 30–60 minutes before departure.
- **Current Availability (CURR_AVBL):** Unbooked quota berths and post-charting cancellations are released into Current Reservation after 1st chart finalization and remain bookable until ~30 minutes before departure.
- **Jan Vishwas (Amendment of Provisions) Act, 2023 (Effective July 2026) Penalties:** Boarding a reserved coach with an unreserved/platform ticket violates Section 138 of the Railways Act (flat ₹500 fine plus fare difference to the next stop). Platform tickets (₹10) permit 2-hour station entry with zero travel rights.
- **Waiting List Clearance Priority:** GNWL (General) > RLWL (Remote Location) > PQWL (Pooled Quota). Fully waitlisted e-tickets are automatically cancelled and refunded post-charting and cannot be used to board reserved coaches.
- **IRCTC Booking Timings & Maintenance:** General reservation opens 60 days ahead (excluding date of journey) at 08:00 AM IST; Tatkal AC opens at 10:00 AM IST and Tatkal Non-AC at 11:00 AM IST (1 day prior to origin departure; 1A excluded); nightly maintenance runs 11:45 PM to 12:20 AM IST.
- **RailOne & Vande Bharat Catering Rules:** RailOne replaced standalone UTSonMobile from March 2026 for unreserved/platform tickets (3% digital payment discount). Per Railway Board Commercial Circular No. 21/2026 (Dec 2026), Vande Bharat Chair Car passengers retain the "No Food" catering opt-out before payment.

## Primary Tools & Services

- [Smart Seat Finder](https://lastberth.com/): Discovers contiguous split-berth combinations on the same train when direct tickets show Regret or deep waitlists; bookings complete on IRCTC.
- [Live PNR Status & Confirmation Predictor](https://lastberth.com/pnr-status): Fetches real-time PNR booking status (CNF, RAC, WL), coach/berth numbers, and confirmation probability.
- [Vacant Berth Coach Map](https://lastberth.com/chart-vacancy): Visual coach-by-coach layout displaying physical empty berths released post-chart finalization (~8 hours before departure, or 21:00 IST prior evening for pre-14:00 trains) — also available in [Hindi](https://lastberth.com/hi/chart-vacancy).
- [Station Chart Preparation Schedules](https://lastberth.com/chart-times): Timetable of 1st and 2nd reservation chart preparation times across 3,500+ Indian Railways trains (2,800+ published station schedules).
- [Vande Bharat Chart Preparation Time](https://lastberth.com/chart-times/vande-bharat): Station-wise 1st and 2nd chart timings for all Vande Bharat Express services.
- [Rajdhani Express Chart Preparation Time](https://lastberth.com/chart-times/rajdhani-express): Origin 1st/2nd chart timings for every Rajdhani service, linking to station-by-station pages.
- [Shatabdi Express Chart Preparation Time](https://lastberth.com/chart-times/shatabdi-express): Origin and intermediate station chart schedules for Shatabdi Express trains.
- [Garib Rath Chart Preparation Time](https://lastberth.com/chart-times/garib-rath): 1st and 2nd reservation chart timings for Garib Rath Express trains.
- [Tatkal Booking Calculator & Clock](https://lastberth.com/tatkal-planner): Exact Tatkal opening dates and atomic IST countdown clock for 10:00 AM (AC) and 11:00 AM (Non-AC) booking windows.
- [IRCTC Catering & Train Food Menu](https://lastberth.com/irctc-train-food-menu): Complete official catering price lists for Vande Bharat, Rajdhani, Shatabdi, Duronto, and Mail/Express trains (including [Mail/Express/Humsafar rates](https://lastberth.com/irctc-train-food-menu/mail-express-humsafar) and [Vande Bharat catering rates](https://lastberth.com/irctc-train-food-menu/vande-bharat-express-food-menu-prices)).
- [Festival Special Trains Directory](https://lastberth.com/special-trains): Schedules, routes, and booking windows for Indian Railways 0-series [Diwali](https://lastberth.com/special-trains/diwali), [Chhath](https://lastberth.com/special-trains/chhath), [Dussehra](https://lastberth.com/special-trains/dussehra), and [Durga Puja](https://lastberth.com/special-trains/puja) special trains.
- [Railway Travel Guides](https://lastberth.com/blog): In-depth, 7-language guides on IRCTC booking limits, Jan Vishwas Act penalties, refund rules, and travel policies.
- [Indian Railway Glossary](https://lastberth.com/glossary): Authoritative definitions for railway abbreviations (GNWL, RLWL, PQWL, RAC, TTE, HHT, EFT, ARP).
- [Cancellation & Refund Support](https://lastberth.com/cancel-booking): IRCTC cancellation charge slabs, TDR timelines, and split-booking cancellation guidance ([Chart Alert Refunds](https://lastberth.com/refund)).
- [Regional Language Editions](https://lastberth.com/hi): Seat finder and travel guides in [Hindi](https://lastberth.com/hi), [Marathi](https://lastberth.com/mr), [Bengali](https://lastberth.com/bn), [Tamil](https://lastberth.com/ta), [Telugu](https://lastberth.com/te), and [Malayalam](https://lastberth.com/ml).

## Train Directories & Corridors

- [Indian Railways Trains Directory](https://lastberth.com/trains): Hub covering Vande Bharat, Rajdhani, Shatabdi, Garib Rath, Humsafar, Duronto, Tejas, and Amrit Bharat timetables.
- [Popular Train Corridors](https://lastberth.com/routes): Intercity route guides with primary trains and boarding stations across major Indian cities.
- [Vande Bharat Express Trains](https://lastberth.com/trains/vande-bharat): Complete list of 170+ Vande Bharat routes, timings, Chair Car, Executive, and Sleeper classes.
- [Rajdhani Express Trains](https://lastberth.com/trains/rajdhani): Schedules and 1A/2A/3A routes for all Rajdhani trains connecting New Delhi and state capitals.
- [Shatabdi & Jan Shatabdi Trains](https://lastberth.com/trains/shatabdi): Day express timetables, Chair Car/Executive classes, and catering info.
- [Garib Rath Express Trains](https://lastberth.com/trains/garib-rath): Affordable AC 3-Tier express routes, schedules, and Tatkal timings.
- [Humsafar Express Trains](https://lastberth.com/trains/humsafar): All-3A LHB Humsafar Express routes, schedules, and chart timings.
- [Duronto Express Trains](https://lastberth.com/trains/duronto): Non-stop and limited-halt Duronto Express timetables and chart preparation schedules.
- [Tejas Express Trains](https://lastberth.com/trains/tejas): Premium Tejas Express routes, schedules, and confirmed-seat search.
- [Amrit Bharat Express Trains](https://lastberth.com/trains/amrit-bharat): Push-pull non-AC and sleeper Amrit Bharat Express corridors and chart times.

## Published Guides

${guides}

## Machine-Readable API & Discovery Endpoints

- [API Catalog (RFC 9727)](https://lastberth.com/.well-known/api-catalog): Linkset index of LastBerth public API endpoints.
- [OpenAPI 3.1 Spec](https://lastberth.com/openapi.json): Machine-readable OpenAPI 3.1 schema for LastBerth endpoints.
- [Sitemap Index](https://lastberth.com/sitemap.xml): XML sitemap index covering pages, trains, chart times, and food menus.
- [Blog RSS Feed](https://lastberth.com/blog/rss.xml): Syndicated feed of published Indian Railways guides and IRCTC rule updates.
- [Full LLM Reference](https://lastberth.com/llms-full.txt): Extended reference covering high-density corridors and API details.

## Company, Support & Legal

- [About LastBerth](https://lastberth.com/about): Platform mission, IRCTC independence disclaimer, and editorial background.
- [Contact Support](https://lastberth.com/contact): Support email and contact page for LastBerth inquiries.
- [Terms of Service](https://lastberth.com/terms): Platform terms, user responsibilities, and service policies.
- [Privacy Policy](https://lastberth.com/privacy): Data handling, PNR privacy, and cookie disclosures.
- [IRCTC Independence Disclaimer](https://lastberth.com/disclaimer): Independent meta-search disclosure and IRCTC booking clarification.
`;

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}
