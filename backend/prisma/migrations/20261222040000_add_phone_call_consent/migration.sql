-- Store opt-in for a seats-found phone call on each chart-alert contact.
ALTER TABLE "JourneyMonitorContact" ADD COLUMN "phone_call_consent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "JourneyMonitorContact" ADD COLUMN "phone_call_consent_at" TIMESTAMP(3);
