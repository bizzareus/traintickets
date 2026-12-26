-- CreateEnum
CREATE TYPE "RefundRequestKind" AS ENUM ('CHART_ALERT', 'SEARCH_CREDITS');

-- AlterTable
ALTER TABLE "refund_request"
  ADD COLUMN "kind" "RefundRequestKind" NOT NULL DEFAULT 'CHART_ALERT',
  ADD COLUMN "phone" TEXT,
  ALTER COLUMN "email" DROP NOT NULL,
  ALTER COLUMN "train_number" DROP NOT NULL,
  ALTER COLUMN "journey_date" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "refund_request_kind_status_created_at_idx" ON "refund_request"("kind", "status", "created_at");
CREATE INDEX "refund_request_phone_idx" ON "refund_request"("phone");
