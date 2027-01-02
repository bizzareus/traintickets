-- Track one-time 20% paywall exit discount purchases server-side and prevent
-- double-discounting in credit retargeting or repeated claims per user/IP.
ALTER TABLE "search_credit_purchase"
  ADD COLUMN "exit_discount_applied" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "search_credit_purchase_origin_ip_hash_exit_discount_applied_status_idx"
  ON "search_credit_purchase" ("origin_ip_hash", "exit_discount_applied", "status");

CREATE UNIQUE INDEX "search_credit_purchase_one_exit_discount_per_user"
  ON "search_credit_purchase" ("user_id")
  WHERE "exit_discount_applied" = true AND "status" IN ('PENDING', 'PAID');
