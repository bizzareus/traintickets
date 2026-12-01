-- CreateTable
CREATE TABLE "credit_retargeting" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "anchor_purchase_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "reminder_sent_at" TIMESTAMP(3) NOT NULL,
    "quota_extended_at" TIMESTAMP(3),
    "discount_offered_at" TIMESTAMP(3),
    "offer_purchase_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_retargeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_retargeting_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_retargeting_config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_retargeting_user_id_key" ON "credit_retargeting"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_retargeting_anchor_purchase_id_key" ON "credit_retargeting"("anchor_purchase_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_retargeting_offer_purchase_id_key" ON "credit_retargeting"("offer_purchase_id");

-- AddForeignKey
ALTER TABLE "credit_retargeting" ADD CONSTRAINT "credit_retargeting_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_retargeting" ADD CONSTRAINT "credit_retargeting_anchor_purchase_id_fkey" FOREIGN KEY ("anchor_purchase_id") REFERENCES "search_credit_purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_retargeting" ADD CONSTRAINT "credit_retargeting_offer_purchase_id_fkey" FOREIGN KEY ("offer_purchase_id") REFERENCES "search_credit_purchase"("id") ON DELETE SET NULL ON UPDATE CASCADE;
