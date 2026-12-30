-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "costPrice" DECIMAL(12,2),
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "unit" TEXT,
ADD COLUMN     "weight" DECIMAL(12,2),
ADD COLUMN     "weightUnit" TEXT NOT NULL DEFAULT 'g',
ADD COLUMN     "wholesalePrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "ProductVariation" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "costPrice" DECIMAL(12,2),
ADD COLUMN     "wholesalePrice" DECIMAL(12,2);

-- CreateIndex
CREATE INDEX "Product_barcode_idx" ON "Product"("barcode");

