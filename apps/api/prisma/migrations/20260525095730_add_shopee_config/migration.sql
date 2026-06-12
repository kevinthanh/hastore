-- CreateTable
CREATE TABLE "ShopeeConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "partnerId" TEXT NOT NULL,
    "partnerKey" TEXT NOT NULL,
    "isSandbox" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopeeConfig_pkey" PRIMARY KEY ("id")
);
