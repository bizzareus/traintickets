-- Bonus credits locked in from the PostHog search-credits-bonus flag at checkout.
ALTER TABLE "search_credit_purchase" ADD COLUMN "bonus_credits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "search_credit_purchase" ADD COLUMN "bonus_reason" TEXT;
