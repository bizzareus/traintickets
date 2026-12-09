-- Unverified email/phone sign-in for search credits (no OTP).
ALTER TABLE "User" ADD COLUMN "contact_session_hash" VARCHAR(64);

CREATE UNIQUE INDEX "User_contact_session_hash_key" ON "User"("contact_session_hash");
