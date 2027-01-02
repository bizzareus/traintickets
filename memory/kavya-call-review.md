# Kavya call review

Cadence: once every 2 days. Agent id `de72d0a2-66be-4adc-824b-9bc6cebb0f44`. Editor: `https://platform.bolna.ai/agent/de72d0a2-66be-4adc-824b-9bc6cebb0f44`. Executions: `https://platform.bolna.ai/agent-executions/de72d0a2-66be-4adc-824b-9bc6cebb0f44`.

Do not store phone numbers, emails, or raw customer transcripts in this note.

## How to review

1. Use the logged-in Chrome profile, not the automated Chrome instance.
2. Select agent Kavya, export executions CSV, and review transcripts since the last review date.
3. List questions customers asked that Kavya did not answer, or answered with a loop, a blank field, or an invented fact.
4. Update the welcome and prompt only with facts already true for LastBerth: IRCTC booking, chart-vacancy, chart timing from the canonical facts table, refund page.
5. Save the agent and reload the editor to confirm the welcome and a distinctive new prompt sentence persisted.
6. If call payload fields change, update `backend/src/notification/bolna-call.helpers.ts` and its tests. Those backend changes reach live calls only after deploy.

Local `BOLNA_API_KEY` / `CALL_API_KEY` may be empty, so the dashboard CSV is the transcript source.

## Chart facts to keep

- First chart: about 8 hours before departure from the originating station. If the train leaves before 14:00, first chart is usually the previous evening around 21:00.
- Second chart: about 30 minutes before departure.
- Do not invent a train-specific clock time. Point to `lastberth.com/chart-times`.
- Booking is on IRCTC, not LastBerth.
- Coach map: `lastberth.com/chart-vacancy`.
- Refund: `lastberth.com/refund`.

## Review 2027-01-02

Window: 2026-12-26 through 2027-01-02. 65 executions. After the Dec 29 prompt update, welcomes spoke train, chart, date, stations, class, and seat count.

Answered poorly or not at all:

- How to book the last-minute seat, including train number, date, from, to, and class.
- IRCTC not showing the seat, booking not working, or the customer saying the chart is not prepared. The old reply repeated the same refresh line.
- When the second or next chart prepares.
- Coach or dabba. `coach_details` was not spoken on later calls.
- Another class than the subscribed class. Do not invent a count.
- Hello after the welcome already delivered the alert was treated as a new identity check, and the alert was repeated.
- Two calls spoke blank welcome fields.
- Seat wording `1 Seat last-minute berth`.
- One call claimed seat details had been sent by email.

Agent updates saved 2027-01-02: welcome now says last-minute vacant berth count and that it is not a confirmed ticket. Prompt now covers booking steps, chart timing, coach questions, other-class checks, IRCTC lag, Hello-as-acknowledgement, and no email claim.

Backend updates prepared locally, not deployed: call seat count is the number only; a call is skipped unless train name, number, date, boarding, destination, class, chart label, and a numeric seat count are present.

Still open: one earlier welcome spoke 540 seats. Do not cap that count until the production availability source is checked.
