-- Browser PostHog person id captured at checkout for experiment attribution.
ALTER TABLE "search_credit_purchase" ADD COLUMN "posthog_distinct_id" TEXT;
