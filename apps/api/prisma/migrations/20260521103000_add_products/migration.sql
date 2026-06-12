-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "wooProductId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT,
    "sku" TEXT,
    "type" TEXT,
    "status" TEXT NOT NULL,
    "catalogVisibility" TEXT,
    "price" DECIMAL(12,2),
    "regularPrice" DECIMAL(12,2),
    "salePrice" DECIMAL(12,2),
    "stockQuantity" INTEGER,
    "stockStatus" TEXT,
    "manageStock" BOOLEAN NOT NULL DEFAULT false,
    "imageUrl" TEXT,
    "permalink" TEXT,
    "variationCount" INTEGER NOT NULL DEFAULT 0,
    "dateCreated" TIMESTAMP(3),
    "dateModified" TIMESTAMP(3),
    "raw" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Product_wooProductId_key" ON "Product"("wooProductId");

-- CreateIndex
CREATE INDEX "Product_status_idx" ON "Product"("status");

-- CreateIndex
CREATE INDEX "Product_stockStatus_idx" ON "Product"("stockStatus");

-- CreateIndex
CREATE INDEX "Product_sku_idx" ON "Product"("sku");

-- CreateIndex
CREATE INDEX "Product_name_idx" ON "Product"("name");
