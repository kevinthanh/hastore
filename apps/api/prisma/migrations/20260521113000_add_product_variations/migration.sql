CREATE TABLE "ProductVariation" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "wooProductId" INTEGER NOT NULL,
  "wooVariationId" INTEGER NOT NULL,
  "sku" TEXT,
  "price" DECIMAL(12, 2),
  "regularPrice" DECIMAL(12, 2),
  "salePrice" DECIMAL(12, 2),
  "stockQuantity" INTEGER,
  "stockStatus" TEXT,
  "manageStock" BOOLEAN NOT NULL DEFAULT false,
  "attributes" JSONB NOT NULL,
  "imageUrl" TEXT,
  "status" TEXT,
  "dateCreated" TIMESTAMP(3),
  "dateModified" TIMESTAMP(3),
  "raw" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ProductVariation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductVariation_wooVariationId_key" ON "ProductVariation"("wooVariationId");
CREATE INDEX "ProductVariation_productId_idx" ON "ProductVariation"("productId");
CREATE INDEX "ProductVariation_wooProductId_idx" ON "ProductVariation"("wooProductId");
CREATE INDEX "ProductVariation_sku_idx" ON "ProductVariation"("sku");
CREATE INDEX "ProductVariation_stockStatus_idx" ON "ProductVariation"("stockStatus");

ALTER TABLE "ProductVariation"
  ADD CONSTRAINT "ProductVariation_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
