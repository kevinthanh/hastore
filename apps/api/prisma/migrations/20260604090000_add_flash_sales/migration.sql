ALTER TABLE "Product"
  ADD COLUMN "dateOnSaleFrom" TIMESTAMP(3),
  ADD COLUMN "dateOnSaleTo" TIMESTAMP(3);

ALTER TABLE "ProductVariation"
  ADD COLUMN "dateOnSaleFrom" TIMESTAMP(3),
  ADD COLUMN "dateOnSaleTo" TIMESTAMP(3);

CREATE TABLE "FlashSaleCampaign" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "canceledAt" TIMESTAMP(3),
  "lastAppliedAt" TIMESTAMP(3),
  "lastExpiredAt" TIMESTAMP(3),
  "createdById" TEXT,
  "createdByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "FlashSaleCampaign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlashSaleItem" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetKey" TEXT NOT NULL,
  "wooProductId" INTEGER NOT NULL,
  "wooVariationId" INTEGER,
  "productName" TEXT NOT NULL,
  "variationName" TEXT,
  "sku" TEXT,
  "imageUrl" TEXT,
  "regularPrice" DECIMAL(12,2),
  "originalSalePrice" DECIMAL(12,2),
  "originalDateOnSaleFrom" TIMESTAMP(3),
  "originalDateOnSaleTo" TIMESTAMP(3),
  "flashSalePrice" DECIMAL(12,2) NOT NULL,
  "applyStatus" TEXT NOT NULL DEFAULT 'pending',
  "applyMessage" TEXT,
  "appliedAt" TIMESTAMP(3),
  "revertedAt" TIMESTAMP(3),
  "lastSyncedAt" TIMESTAMP(3),
  "rawSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "FlashSaleItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FlashSaleCampaign_status_idx" ON "FlashSaleCampaign"("status");
CREATE INDEX "FlashSaleCampaign_startsAt_idx" ON "FlashSaleCampaign"("startsAt");
CREATE INDEX "FlashSaleCampaign_endsAt_idx" ON "FlashSaleCampaign"("endsAt");
CREATE UNIQUE INDEX "FlashSaleItem_campaignId_targetKey_key" ON "FlashSaleItem"("campaignId", "targetKey");
CREATE INDEX "FlashSaleItem_campaignId_idx" ON "FlashSaleItem"("campaignId");
CREATE INDEX "FlashSaleItem_wooProductId_idx" ON "FlashSaleItem"("wooProductId");
CREATE INDEX "FlashSaleItem_wooVariationId_idx" ON "FlashSaleItem"("wooVariationId");
CREATE INDEX "FlashSaleItem_applyStatus_idx" ON "FlashSaleItem"("applyStatus");

ALTER TABLE "FlashSaleItem"
  ADD CONSTRAINT "FlashSaleItem_campaignId_fkey"
  FOREIGN KEY ("campaignId") REFERENCES "FlashSaleCampaign"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
