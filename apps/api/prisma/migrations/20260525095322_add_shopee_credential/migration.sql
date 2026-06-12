-- DropIndex
DROP INDEX "Order_dateCreated_idx";

-- DropIndex
DROP INDEX "Order_status_idx";

-- CreateTable
CREATE TABLE "ShopeeCredential" (
    "id" TEXT NOT NULL,
    "shopId" BIGINT NOT NULL,
    "shopName" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopeeCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopeeCredential_shopId_key" ON "ShopeeCredential"("shopId");

-- CreateIndex
CREATE INDEX "Order_status_dateCreated_idx" ON "Order"("status", "dateCreated");

-- CreateIndex
CREATE INDEX "Order_number_idx" ON "Order"("number");
