-- One-time banner counter for admin-granted bonus search credits.
ALTER TABLE "search_credit_wallet" ADD COLUMN "pending_bonus_credits" INTEGER NOT NULL DEFAULT 0;
