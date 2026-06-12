import type { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import type { WooProduct, WooProductVariation } from '../woocommerce/woocommerce.types.js';
import { mapWooProduct, mapWooProductVariation } from './product-mapper.js';

export type UpsertWooProductResult = {
  created: boolean;
  id: string;
  wooProductId: number;
};

export async function upsertWooProduct(prisma: PrismaDb, wooProduct: WooProduct): Promise<UpsertWooProductResult> {
  const mappedProduct = mapWooProduct(wooProduct);
  const existingProduct = await prisma.product.findUnique({
    where: { wooProductId: mappedProduct.wooProductId },
    select: { id: true },
  });

  const product = await prisma.product.upsert({
    where: { wooProductId: mappedProduct.wooProductId },
    update: buildProductWriteData(mappedProduct, wooProduct),
    create: buildProductWriteData(mappedProduct, wooProduct),
    select: { id: true },
  });

  return {
    created: !existingProduct,
    id: product.id,
    wooProductId: mappedProduct.wooProductId,
  };
}

export async function upsertWooProductVariation(
  prisma: PrismaDb,
  productId: string,
  wooProductId: number,
  wooVariation: WooProductVariation,
) {
  const mappedVariation = mapWooProductVariation(wooProductId, wooVariation);

  return prisma.productVariation.upsert({
    where: { wooVariationId: mappedVariation.wooVariationId },
    update: buildProductVariationWriteData(productId, mappedVariation, wooVariation),
    create: buildProductVariationWriteData(productId, mappedVariation, wooVariation),
  });
}

function buildProductWriteData(mappedProduct: ReturnType<typeof mapWooProduct>, wooProduct: WooProduct): Prisma.ProductUncheckedCreateInput {
  return {
    wooProductId: mappedProduct.wooProductId,
    name: mappedProduct.name,
    slug: mappedProduct.slug,
    sku: mappedProduct.sku,
    type: mappedProduct.type,
    status: mappedProduct.status,
    catalogVisibility: mappedProduct.catalogVisibility,
    price: mappedProduct.price,
    regularPrice: mappedProduct.regularPrice,
    salePrice: mappedProduct.salePrice,
    dateOnSaleFrom: mappedProduct.dateOnSaleFrom,
    dateOnSaleTo: mappedProduct.dateOnSaleTo,
    stockQuantity: mappedProduct.stockQuantity,
    stockStatus: mappedProduct.stockStatus,
    manageStock: mappedProduct.manageStock,
    imageUrl: mappedProduct.imageUrl,
    permalink: mappedProduct.permalink,
    variationCount: mappedProduct.variationCount,
    dateCreated: mappedProduct.dateCreated,
    dateModified: mappedProduct.dateModified,
    raw: wooProduct as unknown as object,
  };
}

function buildProductVariationWriteData(
  productId: string,
  mappedVariation: ReturnType<typeof mapWooProductVariation>,
  wooVariation: WooProductVariation,
): Prisma.ProductVariationUncheckedCreateInput {
  return {
    productId,
    wooProductId: mappedVariation.wooProductId,
    wooVariationId: mappedVariation.wooVariationId,
    sku: mappedVariation.sku,
    price: mappedVariation.price,
    regularPrice: mappedVariation.regularPrice,
    salePrice: mappedVariation.salePrice,
    dateOnSaleFrom: mappedVariation.dateOnSaleFrom,
    dateOnSaleTo: mappedVariation.dateOnSaleTo,
    stockQuantity: mappedVariation.stockQuantity,
    stockStatus: mappedVariation.stockStatus,
    manageStock: mappedVariation.manageStock,
    attributes: mappedVariation.attributes as unknown as object,
    imageUrl: mappedVariation.imageUrl,
    status: mappedVariation.status,
    dateCreated: mappedVariation.dateCreated,
    dateModified: mappedVariation.dateModified,
    raw: wooVariation as unknown as object,
  };
}
