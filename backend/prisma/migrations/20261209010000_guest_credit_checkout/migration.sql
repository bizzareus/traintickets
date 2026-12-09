-- Guest checkout attaches a purchase to a phone before Auth0 sign-in.
CREATE INDEX "User_phone_idx" ON "User"("phone");

ALTER TABLE "search_credit_purchase" ADD COLUMN "guest_token_hash" VARCHAR(64);

CREATE UNIQUE INDEX "search_credit_purchase_guest_token_hash_key" ON "search_credit_purchase"("guest_token_hash");
