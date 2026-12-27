import { NextResponse } from "next/server";
import {
  formatLlmsGuideBodies,
  listPublicBlogEntries,
} from "@/lib/blog-discovery";
import { listIndexedRoutes } from "@/lib/seo/route-timetable";
import { getApiBaseUrl, getBaseUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function GET() {
  const baseUrl = getBaseUrl();
  const apiBaseUrl = getApiBaseUrl();
  const guides = formatLlmsGuideBodies(await listPublicBlogEntries());
  const routeList = listIndexedRoutes()
    .map(
      (r) =>
        `- [${r.originCity} to ${r.destinationCity}](https://lastberth.com/routes/${r.slug}): ${r.trainCount} timetable trains`,
    )
    .join("\n");

  const content = `# LastBerth — Comprehensive Indian Railways Information & Discovery Protocol

> LastBerth (https://lastberth.com) is an independent railway meta-search platform and travel decision engine.
> Disclaimer: LastBerth is NOT IRCTC and NOT Indian Railways. All train tickets discovered on LastBerth are finalized and issued on the official IRCTC portal (https://www.irctc.co.in).

## Core Capabilities & Services

1. **[Smart Seat Split-Booking](https://lastberth.com/):**
   When end-to-end seats between Station A and Station B are completely sold out (REGRET or high Waitlist), LastBerth evaluates intermediate commercial halts (Station X) on the same train rake to locate contiguous vacant segments (A ➔ X in Coach S3 + X ➔ B in Coach S4), ensuring a confirmed journey on a single train.

2. **[Station-by-Station Chart Preparation Time Table](https://lastberth.com/chart-times):**
   Provides historic and empirical chart preparation schedules across 3,500+ Indian Railways trains (2,800+ published schedules) across all operational zonal railways (Northern, Western, Central, Eastern, Southern, South Central, East Central, North Western, etc.), including dedicated family hubs for [Vande Bharat](https://lastberth.com/chart-times/vande-bharat), [Rajdhani Express](https://lastberth.com/chart-times/rajdhani-express), [Shatabdi Express](https://lastberth.com/chart-times/shatabdi-express), and [Garib Rath](https://lastberth.com/chart-times/garib-rath).

3. **[Vacant Berth Coach Map](https://lastberth.com/chart-vacancy):**
   Post-charting graphical vacancy explorer allowing passengers to identify empty berths and unbooked quotas released into Current Reservation (CURR_AVBL).

4. **[Tatkal Date & Clock Protocol](https://lastberth.com/tatkal-planner):**
   Calculates precise booking dates based on originating departure date and provides atomic-synchronized countdown clocks for AC Tatkal (10:00 AM IST) and Non-AC Tatkal (11:00 AM IST).

5. **[Train Food Menu & Catering Rates](https://lastberth.com/irctc-train-food-menu):**
   Authoritative catering price tables for Vande Bharat, Rajdhani, Shatabdi, Duronto, and standard Mail/Express trains, covering standard meals, breakfast, tea, and optional catering opt-out rules.

6. **[Live PNR Status & Confirmation Predictor](https://lastberth.com/pnr-status):**
   Fetches real-time PNR booking status (CNF, RAC, WL), coach/berth assignments, and historical confirmation probability.

7. **[Indian Railway Glossary](https://lastberth.com/glossary) & [Trains Directory](https://lastberth.com/trains):**
   Plain-language definitions for railway reservation terms (GNWL, RLWL, PQWL, TQWL, RAC, EFT, ARP) and train directories ([Vande Bharat](https://lastberth.com/trains/vande-bharat), [Rajdhani](https://lastberth.com/trains/rajdhani), [Shatabdi](https://lastberth.com/trains/shatabdi), [Garib Rath](https://lastberth.com/trains/garib-rath), [Humsafar](https://lastberth.com/trains/humsafar), [Duronto](https://lastberth.com/trains/duronto), [Tejas](https://lastberth.com/trains/tejas), [Amrit Bharat](https://lastberth.com/trains/amrit-bharat), and Festival Specials for [Diwali](https://lastberth.com/special-trains/diwali), [Chhath](https://lastberth.com/special-trains/chhath), [Dussehra](https://lastberth.com/special-trains/dussehra), and [Durga Puja](https://lastberth.com/special-trains/puja)).

8. **Support, Policies & Multilingual Access:**
   [About LastBerth](https://lastberth.com/about), [Contact Support](https://lastberth.com/contact), [Cancel Split Booking](https://lastberth.com/cancel-booking), [Request Chart Alert Refund](https://lastberth.com/refund), [Hindi Chart Vacancy](https://lastberth.com/hi/chart-vacancy), and 7-language home/guide editions ([Hindi](https://lastberth.com/hi), [Marathi](https://lastberth.com/mr), [Bengali](https://lastberth.com/bn), [Tamil](https://lastberth.com/ta), [Telugu](https://lastberth.com/te), [Malayalam](https://lastberth.com/ml)).

## Canonical Rules & Policies

- **Advance Reservation Period (ARP) & Tatkal Windows:**
  - General reservation opens 60 days ahead (excluding date of journey) at 08:00 AM IST.
  - Tatkal opens 1 day before origin departure at 10:00 AM IST for AC classes (1A excluded) and 11:00 AM IST for Non-AC (SL, 2S); Aadhaar OTP authentication is mandatory.
- **RailOne & Vande Bharat Catering Rules:**
  - RailOne replaced standalone UTSonMobile from March 2026 for unreserved, season, and platform tickets (3% digital payment discount).
  - Per Railway Board Commercial Circular No. 21/2026 (Dec 17, 2026), Vande Bharat Chair Car passengers retain the "No Food" catering opt-out option before payment.
- **Chart Preparation Timings:**
  - 1st Chart: Prepared roughly 8 hours before originating departure (or at 21:00 IST the previous evening for trains departing before 14:00).
  - 2nd Chart: Prepared 30 to 60 minutes before departure for current booking.
- **Jan Vishwas (Amendment of Provisions) Act, 2023 (Effective July 2026) Penalties:**
  - Section 138 fine: Flat ₹500 penalty + fare difference from origin.
  - Platform tickets: ₹10, station entry only for 2 hours, no travel authorization.
- **Night Maintenance Window:**
  - Daily 11:45 PM to 12:20 AM IST (23:45 to 00:20), all railway booking systems offline.
- **Waiting List Priority Order:**
  - GNWL (General) > RLWL (Remote Location) > PQWL (Pooled Quota) > TQWL (Tatkal Waitlist).

## Published Guides

${guides}

## High-Density Train Corridors

${routeList}

## API Endpoints

- API Catalog (RFC 9727): GET ${baseUrl}/.well-known/api-catalog
- OpenAPI 3.1 Spec: GET ${baseUrl}/openapi.json
- Station Autocomplete API: GET ${apiBaseUrl}/api/booking-v2/stations/suggest?q={query}
- Train Search API: GET ${apiBaseUrl}/api/booking-v2/trains/search?from={code}&to={code}&date={YYYY-MM-DD}
- Train Chart Times API: GET ${baseUrl}/api/chart-times-data/{trainNumber}
- PNR Status API: GET ${apiBaseUrl}/api/booking-v2/pnr/{pnr}
- Search Alternate Paths API (POST JSON): POST ${apiBaseUrl}/api/booking-v2/alternate-paths (body: {trainNumber, from, to, date, quota})
- Stream Alternate Paths API (POST NDJSON): POST ${apiBaseUrl}/api/booking-v2/alternate-paths/stream
- Stream Best Trains API (POST NDJSON): POST ${apiBaseUrl}/api/booking-v2/best-trains/stream
- Search Credit Balance API: GET ${apiBaseUrl}/api/search-credits/balance
- Health Check (Web): GET ${baseUrl}/api/health
- Health Check (Backend API): GET ${apiBaseUrl}/api/health
`;

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}
