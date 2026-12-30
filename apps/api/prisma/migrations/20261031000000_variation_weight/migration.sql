-- AlterTable
ALTER TABLE "ProductVariation" ADD COLUMN     "weight" DECIMAL(12,2),
ADD COLUMN     "weightUnit" TEXT NOT NULL DEFAULT 'g';

