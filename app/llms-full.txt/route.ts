import { NextResponse } from "next/server";
import { getRouteData, getTopRoutes } from "@/lib/seo/routes-db";

export const dynamic = "force-static";

export async function GET() {
  const routePairs = await getTopRoutes();
  const routeDataList = (
    await Promise.all(routePairs.map((r) => getRouteData(r.origin, r.dest)))
  ).filter((r): r is NonNullable<typeof r> => r !== null);

  const routeList = routeDataList
    .map(
      (r) =>
        `- [${r.originCity} to ${r.destinationCity}](https://lastberth.com/routes/${r.origin.slug}-to-${r.destination.slug}): Primary trains ${r.trainNumbers.join(", ")}`,
    )
    .join("\n");

  const content = `# LastBerth — Comprehensive Indian Railways Information & Discovery Protocol

> LastBerth (https://lastberth.com) is an independent railway meta-search platform and travel decision engine.
> Disclaimer: LastBerth is NOT IRCTC and NOT Indian Railways. All train tickets discovered on LastBerth are finalized and issued on the official IRCTC portal (https://www.irctc.co.in).

## Core Capabilities & Services

1. **[Smart Seat Split-Booking](https://lastberth.com/):**
   When end-to-end seats between Station A and Station B are completely sold out (REGRET or high Waitlist), LastBerth evaluates intermediate commercial halts (Station X) on the same train rake to locate contiguous vacant segments (A ➔ X in Coach S3 + X ➔ B in Coach S4), ensuring a confirmed journey on a single train.

2. **[Station-by-Station Chart Preparation Time Table](https://lastberth.com/chart-times):**
   Provides historic and empirical chart preparation schedules for 3,500+ Indian Railways trains across all operational zonal railways (Northern, Western, Central, Eastern, Southern, South Central, East Central, North Western, etc.).

3. **[Vacant Berth Coach Map](https://lastberth.com/chart-vacancy):**
   Post-charting graphical vacancy explorer allowing passengers to identify empty berths and unbooked quotas released into Current Reservation (CURR_AVBL).

4. **[Tatkal Date & Clock Protocol](https://lastberth.com/tatkal-planner):**
   Calculates precise booking dates based on originating departure date and provides atomic-synchronized countdown clocks for AC Tatkal (10:00 AM IST) and Non-AC Tatkal (11:00 AM IST).

5. **[Train Food Menu & Catering Rates](https://lastberth.com/irctc-train-food-menu):**
   Authoritative catering price tables for Vande Bharat, Rajdhani, Shatabdi, Duronto, and standard Mail/Express trains, covering standard meals, breakfast, tea, and optional catering opt-out rules.

6. **[Live PNR Status & Confirmation Predictor](https://lastberth.com/pnr-status):**
   Fetches real-time PNR booking status (CNF, RAC, WL), coach/berth assignments, and historical confirmation probability.

7. **[Indian Railway Glossary](https://lastberth.com/glossary) & [Trains Directory](https://lastberth.com/trains):**
   Plain-language definitions for railway reservation terms (GNWL, RLWL, PQWL, TQWL, RAC, EFT, ARP) and train directories ([Vande Bharat](https://lastberth.com/trains/vande-bharat), [Rajdhani](https://lastberth.com/trains/rajdhani), [Shatabdi](https://lastberth.com/trains/shatabdi), [Garib Rath](https://lastberth.com/trains/garib-rath), [Special Trains](https://lastberth.com/special-trains)).

## Canonical Rules & Policies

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

## High-Density Train Corridors

${routeList}

## API Endpoints

- API Catalog (RFC 9727): GET https://lastberth.com/.well-known/api-catalog
- OpenAPI 3.1 Spec: GET https://lastberth.com/openapi.json
- Station Autocomplete API: GET https://lastberth.com/api/booking-v2/stations/suggest?q={query}
- Train Search API: GET https://lastberth.com/api/booking-v2/trains/search?from={code}&to={code}&date={YYYY-MM-DD}
- Train Chart Times API: GET https://lastberth.com/api/chart-times-data/{trainNumber}
- PNR Status API: GET https://lastberth.com/api/booking-v2/pnr/{pnr}
- Search Alternate Paths API: POST https://lastberth.com/api/booking-v2/alternate-paths
- Health Check: GET https://lastberth.com/api/health
`;

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}
