import type { WooProduct, WooProductVariation } from '../woocommerce/woocommerce.types.js';

export type MappedProduct = {
  wooProductId: number;
  name: string;
  slug: string | null;
  sku: string | null;
  type: string | null;
  status: string;
  catalogVisibility: string | null;
  price: string | null;
  regularPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom: Date | null;
  dateOnSaleTo: Date | null;
  stockQuantity: number | null;
  stockStatus: string | null;
  manageStock: boolean;
  imageUrl: string | null;
  permalink: string | null;
  variationCount: number;
  dateCreated: Date | null;
  dateModified: Date | null;
};

export type MappedProductVariation = {
  wooProductId: number;
  wooVariationId: number;
  sku: string | null;
  price: string | null;
  regularPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom: Date | null;
  dateOnSaleTo: Date | null;
  stockQuantity: number | null;
  stockStatus: string | null;
  manageStock: boolean;
  attributes: NonNullable<WooProductVariation['attributes']>;
  imageUrl: string | null;
  status: string | null;
  dateCreated: Date | null;
  dateModified: Date | null;
};

export function mapWooProduct(product: WooProduct): MappedProduct {
  return {
    wooProductId: product.id,
    name: product.name,
    slug: product.slug ?? null,
    sku: product.sku || null,
    type: product.type ?? null,
    status: product.status,
    catalogVisibility: product.catalog_visibility ?? null,
    price: normalizeMoney(product.price),
    regularPrice: normalizeMoney(product.regular_price),
    salePrice: normalizeMoney(product.sale_price),
    dateOnSaleFrom: parseDate(product.date_on_sale_from_gmt ?? product.date_on_sale_from),
    dateOnSaleTo: parseDate(product.date_on_sale_to_gmt ?? product.date_on_sale_to),
    stockQuantity: product.stock_quantity ?? null,
    stockStatus: product.stock_status ?? null,
    manageStock: Boolean(product.manage_stock),
    imageUrl: product.images?.[0]?.src ?? null,
    permalink: product.permalink ?? null,
    variationCount: product.variations?.length ?? 0,
    dateCreated: parseDate(product.date_created),
    dateModified: parseDate(product.date_modified),
  };
}

export function mapWooProductVariation(wooProductId: number, variation: WooProductVariation): MappedProductVariation {
  return {
    wooProductId,
    wooVariationId: variation.id,
    sku: variation.sku || null,
    price: normalizeMoney(variation.price),
    regularPrice: normalizeMoney(variation.regular_price),
    salePrice: normalizeMoney(variation.sale_price),
    dateOnSaleFrom: parseDate(variation.date_on_sale_from_gmt ?? variation.date_on_sale_from),
    dateOnSaleTo: parseDate(variation.date_on_sale_to_gmt ?? variation.date_on_sale_to),
    stockQuantity: variation.stock_quantity ?? null,
    stockStatus: variation.stock_status ?? null,
    manageStock: Boolean(variation.manage_stock),
    attributes: variation.attributes ?? [],
    imageUrl: variation.image?.src ?? null,
    status: variation.status ?? null,
    dateCreated: parseDate(variation.date_created),
    dateModified: parseDate(variation.date_modified),
  };
}

function normalizeMoney(value?: string) {
  return value && value.trim() ? value : null;
}

function parseDate(value?: string | null): Date | null {
  return value ? new Date(value) : null;
}
