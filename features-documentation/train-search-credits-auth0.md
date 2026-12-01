# Train Search Credits + Auth0 SMS Login — Design & Implementation Plan

## 1. Agreed product rules

- **3 free ticket searches per IP address, refreshed every 24 hours.** No login required. The refresh happens lazily on the first request after the window (opened by the IP's first settled free search) expires; there is no cron.
- **4th search opens a payment popup**: ₹100 (introductory) for **100 search credits**.
- Credits **never expire**. No monthly cap, no automatic billing. Buy another pack after exhaustion.
- Paid credits belong to the **authenticated account** (Auth0 passwordless SMS), work across devices/IPs after sign-in.
- A credit is consumed by a **completed search**, including valid “no tickets found” and cached results.
- Technical failures/timeouts are **not charged**. Reopening a displayed result or retrying the same request ID is **not charged twice**.
- **Sync**: validate credits + persist a durable PENDING search log before starting.
- **Async**: decrement balances in the background (fire-and-forget + reconciling cron).
- Fully-async debit is a **soft limit**: fast/concurrent requests can exceed the balance; over-limit completions are logged as uncharged, balances never go negative.

## 2. Identity (Auth0)

- Auth0 tenant `dev-51mig3oc34k3n6nu` (`https://dev-51mig3oc34k3n6nu.us.auth0.com`), Regular Web Application.
- Passwordless **SMS OTP** connection (already configured in Auth0).
- Backend API audience: **`https://api.lastberth.com`** (custom API to create in Auth0 dashboard, RS256).
- Frontend uses `@auth0/nextjs-auth0` (session cookies + `/auth/*` via `proxy.ts`).
- NestJS verifies the **access-token JWT** (signature via JWKS, `iss`, `aud`, `exp`) on every paid/balance call.
- `User` links via `auth0Sub` (stable) + verified `phone` (E.164). An IP→account purchase link is attribution only — it never grants the IP access to someone else's wallet.

## 3. Data model (Prisma, PostgreSQL)

| Model                  | Key fields                                                                                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User` (extended)      | `auth0Sub String? @unique`, `phone String?`, `phoneVerifiedAt DateTime?`, `passwordHash String?` (nullable for phone-only), `email String? @unique` (nullable for phone-only)                                                                                                                                        |
| `SearchIpQuota`        | `ipHash String @unique` (sha256 of canonical IP + salt), `ipDisplay String?`, `freeUsed Int @default(0)`, timestamps                                                                                                                                                                                                 |
| `SearchCreditWallet`   | `userId String @unique`, `totalPurchased Int @default(0)`, `balance Int @default(0)`, timestamps                                                                                                                                                                                                                     |
| `SearchCreditPurchase` | `purchaseRef String @unique` (`SC-…`), `userId`, `originIpHash String?`, `amount Int` (100 = ₹100), `creditQuantity Int` (100), `currency`, `status PENDING/PAID/FAILED`, `muzoboxPaymentId @unique?`, `payUrl?`, `razorpayOrderId?`, `razorpayPaymentId?`, `contactEmail?`, `contactMobile?`, `paidAt?`, timestamps |
| `SearchUsageLog`       | `requestId String @unique`, `userId?`, `ipHash`, `trainNumber`, `fromStation`, `toStation`, `journeyDate?`, `classes String[]`, `quota`, `source FREE/PAID`, `outcome PENDING/SUCCESS/FAILED`, `debitStatus PENDING_DEBIT/SETTLED/SKIPPED/OVER_LIMIT_UNCHARGED`, `error?`, timestamps                                |

Invariants: one wallet per user; unique request/payment IDs; `balance >= 0`, `freeUsed >= 0`; duplicate request IDs idempotent; same request ID + different fingerprint → 409.

## 4. Backend flow (`backend/src/search-credits/`)

```text
Click Find Tickets
  → resolve IP (Express req.ip, trusted proxy) + optional Auth0 user
  → read balance (no reservation)
  → none? → HTTP 402 { code: SEARCH_CREDITS_EXHAUSTED, freeRemaining, paidBalance } → popup
  → persist PENDING SearchUsageLog (durable; idempotent on requestId)
  → run search / serve cache
  → mark SUCCESS / FAILED
  → background settle (immediate best-effort + 30s worker cron for crash recovery)
```

- `admitSearch()` throws 402 when `freeUsed >= 3` (anonymous or no paid balance) or paid `balance <= 0` (authenticated, free exhausted).
- Authenticated users consume **paid credits first**, free IP allowance is separate per-IP state.
- `settlePendingLogs()` (transactional): FREE → `ipQuota.freeUsed + 1`; PAID → `wallet.balance - 1` if `> 0` else mark `OVER_LIMIT_UNCHARGED`; FAILED → `SKIPPED`.
- Endpoints: `GET /api/search-credits/balance`, `POST /api/search-credits/admit` (cached-preview path), `POST /api/search-credits/complete`, `POST /api/search-credits/purchases`, `GET /api/search-credits/purchases/:ref`, `POST /api/search-credits/purchases/:ref/verify`, `POST /api/search-credits/muzobox-callback`.
- `BookingV2Controller` admits before streaming headers on `alternate-paths`, `alternate-paths/stream`, `best-trains/stream`; marks outcome after completion.
- Train-list discovery previews (`cachedAlternatePath` shown without a scan request) stay free: no click, no request, no charge. Every Find Tickets scan request — live or cache-hit — is admitted and charged on completion.
- Payment reuses `createMuzoboxClient` + split-booking verify-then-grant pattern (callback = hint; server-to-server verify; atomic purchase-PAID + wallet +100).
- Until the `AUTH0_*` env vars are set, `proxy.ts` skips the Auth0 middleware and the backend treats visitors as guests (free-IP path only).

## 5. Frontend

- `lib/auth0.ts` (`routes: { callback: "/callback" }`, `noContentProfileResponseWhenUnauthenticated: true`) + `proxy.ts` composition (redirects first, `204` + `X-Auth0-Configured: false` on `/auth/profile` when Auth0 env vars are absent, then `auth0.middleware`).
- `lib/search-credits.ts`: Auth0 profile state probe, balance/history/admit/purchase helpers, `X-Search-Request-Id`, Bearer token, `402` parsing, `sessionStorage` resume intents, and admin client helpers.
- `lib/hooks/useSearchCreditsFeatureFlag.ts`: PostHog `search-credits-paywall` kill switch (`flagEnabled !== false && !isAdminUser()`).
- `components/search-credits/SearchCreditsPaywall.tsx`: native `<dialog showModal()>` + Safari `closedby` fallback, Auth0 login preserving full route URL + resume intent, pre-filled receipt contact info, Muzobox payment + polling + manual verify, PostHog funnel telemetry.
- `components/search-credits/HeaderCreditsBadge.tsx` + `/search-credits` dashboard (`purchases` + `searches` history) + `/admin/search-credits` (wallets, grants, IP resets).
- Wired surfaces: `TrainSearchV2Card` (live streams + gated cached previews via `/admit`), `useAlternatePaths` / `HomeClient` (train details modal + `runBestTrainSearch`), `SearchPnrPanel`, and `AutoSearchTrainCard`.
- Tailwind CSS only; reuse `apiClient`, `axios-retry`, Prisma.

## 6. Env (no secrets in repo)

Backend: `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `SEARCH_CREDITS_ENABLED` (optional, default enabled), `SEARCH_CREDITS_IP_SALT` (optional), existing `MUZOBOX_*`.
Frontend: `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET`, `APP_BASE_URL` (loaded via `infra/docker-compose.frontend.yml` `env_file: ../.env.frontend`). `.github/workflows/deploy-aws.yml` merges these keys from the matching repo secrets into `.env.frontend` on each deploy when all four `AUTH0_*` secrets exist; it likewise merges `AUTH0_DOMAIN` + `AUTH0_AUDIENCE` (default `https://api.lastberth.com`) into the backend `.env`.
Auth0 dashboard: allow `http://localhost:3010/callback`, `https://lastberth.com/callback`, `https://v2.lastberth.com/callback` (+ logout URLs).
When the frontend has no `AUTH0_*` env vars, `proxy.ts` skips Auth0, so `/auth/login` does not exist. The paywall and wallet then show a "sign-in temporarily unavailable" notice instead of rendering a link that would 404.

## 7. Tests

- Backend Jest suites: `search-credits.service.spec.ts`, `search-credit-purchases.service.spec.ts`, `search-credits.controller.spec.ts`, `auth0.service.spec.ts`, `ip.util.spec.ts`, and `worker.module.spec.ts` (9 worker crons).
- Frontend unit tests (`npm run test:unit`): `lib/search-credits.test.ts`.
- Playwright E2E (`npm run test:booking:e2e`): `e2e/search-credits.spec.ts` + regression check on `e2e/booking-v2.spec.ts`.
