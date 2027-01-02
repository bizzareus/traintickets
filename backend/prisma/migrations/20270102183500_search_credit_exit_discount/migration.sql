-- Track one-time 20% paywall exit discount purchases server-side and enforce
-- at most one active/paid exit-discount purchase per user atomically.
ALTER TABLE "search_credit_purchase"
  ADD COLUMN "exit_discount_applied" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "search_credit_purchase_one_exit_discount_per_user"
  ON "search_credit_purchase" ("user_id")
  WHERE "exit_discount_applied" = true AND "status" IN ('PENDING', 'PAID');
