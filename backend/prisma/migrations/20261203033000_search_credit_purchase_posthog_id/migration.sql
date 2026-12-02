-- Remember which browser saw the credit-pack price so the paid event joins that experiment exposure.
ALTER TABLE "search_credit_purchase" ADD COLUMN "posthog_distinct_id" VARCHAR(200);
ALTER TABLE "search_credit_purchase" ADD COLUMN "pricing_variant" VARCHAR(64);
