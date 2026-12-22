---
name: "Bolna seats-found calls"
overview: "Chart-alert signup will collect a mobile number and optional call consent with the chart-prep time. If seats are found and consent is stored, LastBerth will call from +918064276144 using the Bolna agent variables."
todos:
  - id: "consent-schema"
    content: "Add phoneCallConsent fields to JourneyMonitorContact and persist them from alert signup and paid journeyPayload"
    status: completed
  - id: "signup-ui"
    content: "Restore mobile input and add a chart-prep-time call-consent checkbox on every chart-alert email form"
    status: completed
  - id: "bolna-client"
    content: "Add Bolna POST /call client with retrying axios, env config, and E.164 recipient formatting"
    status: completed
  - id: "notify-user-call"
    content: "Call only consented subscribers when seats are found, with the seven user_data variables, unsubscribe checks, and call-channel dedup"
    status: completed
  - id: "env-docs"
    content: "Document BOLNA_API_KEY / CALL_API_KEY, agent id, and from-number +918064276144 in backend/.env.example"
    status: completed
  - id: "tests-review"
    content: "Add unit/e2e tests for consent, mapping, skips, failures, then run the code-quality review skill"
    status: completed
isProject: false
---

# Bolna seats-found outbound calls

## Goal

When a user creates a chart alert, collect email as today, plus a mobile number and an optional checkbox to receive a phone call around chart preparation. Store that consent in the database. If the chart check later finds bookable seats and consent is true, call the stored mobile with Bolna agent `de72d0a2-66be-4adc-824b-9bc6cebb0f44` from `+918064276144`, injecting the agent variables. Email stays required. Calls fire only for consented `seats_found` alerts, not for no-seats, alternate trains, chart-prepared-only, follow-up legs, or alerts without call consent.

## Call payload

`POST https://api.bolna.ai/call` with Bearer auth:

```json
{
  "agent_id": "de72d0a2-66be-4adc-824b-9bc6cebb0f44",
  "recipient_phone_number": "+91XXXXXXXXXX",
  "from_phone_number": "+918064276144",
  "user_data": {
    "user_name": "...",
    "available_seats": "...",
    "train_name": "...",
    "train_number": "...",
    "journey_date": "...",
    "boarding_station": "...",
    "travel_class": "..."
  }
}
```

- Required: `agent_id`, `recipient_phone_number` in E.164 with `+`. Reuse [`normalizeE164Mobile`](backend/src/notification/notification.helpers.ts) and prefix `+`.
- Always send `from_phone_number: "+918064276144"`. Allow override with `BOLNA_FROM_PHONE_NUMBER`.
- Do not send `agent_data.language`; the agent already defaults to Hindi.
- Dedup with existing [`SentNotificationLog`](backend/prisma/schema.prisma) using channel `call`.

## Signup: mobile + call consent

On every chart-alert form that currently asks for email, restore the mobile field and add a consent checkbox whose label includes the chart preparation time.

Shared UI in a small component under `components/payments/` so the same fields appear on:

- [`app/chart-times/[slug]/ChartTimeAlertCTA.tsx`](app/chart-times/[slug]/ChartTimeAlertCTA.tsx)
- [`app/chart-times/[slug]/RowAlertButton.tsx`](app/chart-times/[slug]/RowAlertButton.tsx)
- [`components/home/TrainChartAlertSection.tsx`](components/home/TrainChartAlertSection.tsx)
- [`components/booking-v2/EntireJourneyAlertCTA.tsx`](components/booking-v2/EntireJourneyAlertCTA.tsx)
- [`components/booking-v2/AlternatePathContent.tsx`](components/booking-v2/AlternatePathContent.tsx)
- [`components/booking-v2/LiveScraperCockpit.tsx`](components/booking-v2/LiveScraperCockpit.tsx)

Rules:

- Email remains required.
- Mobile is optional unless the call checkbox is checked; then a valid 10-digit Indian mobile is required (`isValidIndianMobile`).
- Checkbox copy: `Call me around chart preparation ({formatted chart time} IST) if seats are found`. Use [`formatClock12h`](lib/chartTimeDisplay.ts) when the form already has chart time; otherwise `Call me around chart preparation if seats are found`.
- Prefill mobile from [`useContactFields`](lib/contact.ts).
- Checking the box without a mobile shows a validation error and does not submit.

## Database

Add consent on the per-alert contact, not the user account:

```prisma
model JourneyMonitorContact {
  ...
  phoneCallConsent   Boolean   @default(false) @map("phone_call_consent")
  phoneCallConsentAt DateTime? @map("phone_call_consent_at")
}
```

- Create a Prisma migration and run `npm run db:migrate`.
- Persist `phoneCallConsent` in [`queueJourneyMonitoring`](backend/src/availability/journey-task.service.ts) / chart-prepared contact create.
- Carry the flag through [`JourneyRequestDto`](backend/src/availability/journey.dto.ts), [`ChartAlertPaymentCreateInput`](lib/chart-alert-payments.ts), and paid `journeyPayload` in [`chart-alert-payments.service.ts`](backend/src/chart-alert-payments/chart-alert-payments.service.ts) so payment confirmation still writes consent after checkout.
- Backend rejects `phoneCallConsent: true` without a valid mobile.

## Variable mapping

Built from the same `notifyUser` context used for WhatsApp/email:

- `user_name`: `User.name` matched by phone/email; fallback `there`
- `available_seats`: formatted seat count from the booking plan (`formatAvailabilitySeats`); for split tickets use the minimum count across filled legs
- `train_name` / `train_number`: from `ChartTimeAvailabilityTask`
- `journey_date`: readable IST date via `formatJourneyDateReadable`
- `boarding_station`: station name when available, else the from-station code
- `travel_class`: `firstPlannedClassCode(result)`, falling back to the task class

## Implementation

```mermaid
flowchart TD
  signup[Chart alert signup] --> consent[Store mobile and phoneCallConsent]
  consent --> chartTask[Chart task finds seats]
  chartTask --> notifyUser[NotificationService.notifyUser]
  notifyUser --> emailWa[Email as today]
  notifyUser --> seats{hasTickets and consent and mobile?}
  seats -->|no| skipCall[Skip call]
  seats -->|yes| unsub{Unsubscribed?}
  unsub -->|yes| skipCall
  unsub -->|no| dedup{Call already logged?}
  dedup -->|yes| skipCall
  dedup -->|no| bolna[POST Bolna /call]
  bolna --> log[Record SentNotificationLog channel call]
```

1. Add a small Bolna client in [`backend/src/notification/`](backend/src/notification/) using [`createRetryingAxiosClient`](backend/src/common/retrying-axios.ts). Keep POST retries off so a timeout cannot double-dial. Treat HTTP 200 + `execution_id` as queued success.

2. Wire the call from [`notifyUser`](backend/src/notification/notification.service.ts) after seats are confirmed:
   - Load `JourneyMonitorContact.phoneCallConsent` for the journey request
   - Skip when consent is false, there is no mobile, the number is unsubscribed, `BOLNA_API_KEY`/`CALL_API_KEY` is missing, or the call was already sent for this train/date
   - Do not fail or suppress email if the call fails
   - If a mobile is stored, keep the existing WhatsApp send path
   - Log `execution_id` on success
   - Extend dedup channel type in [`notification-deduplication.service.ts`](backend/src/notification/notification-deduplication.service.ts) to include `call`

3. Config:
   - Read `BOLNA_API_KEY`, falling back to existing unused `CALL_API_KEY`
   - Default agent id to `de72d0a2-66be-4adc-824b-9bc6cebb0f44`, overridable with `BOLNA_AGENT_ID`
   - Default caller ID to `+918064276144`, overridable with `BOLNA_FROM_PHONE_NUMBER`
   - Document these in [`backend/.env.example`](backend/.env.example)
   - Production/worker already load [`backend/.env`](backend/.env) via [`infra/docker-compose.yml`](infra/docker-compose.yml); the key must be set there before live calls work

4. Leave failed-delivery refunds unchanged. Refunds still require both email and WhatsApp to be `unsend`; a missed call is not a refund trigger.

5. Tests: consent persistence, checkbox/mobile validation, payload mapping, E.164 formatting, skip without consent, dedup/unsubscribe, and that a Bolna failure does not change email results. Update [`e2e/chart-alert-schedule.spec.ts`](e2e/chart-alert-schedule.spec.ts) if the chart-times form labels change. Mock HTTP; do not place a live call in tests. After UI changes, verify the chart-times signup form in the browser.

## Out of scope for this pass

- Retrying failed calls after WhatsApp/email already succeeded
- Fetching transcripts via `GET /executions/{id}`
- Calling on no-seats or alternate-train alerts
- Calling subscribers who did not check the consent box
- Live test dial until the Bolna API key is present in backend env
