import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { WooCommerceClient } from '../woocommerce/woocommerce.client.js';
import type { WooProductUpdatePayload, WooProductVariationUpdatePayload } from '../woocommerce/woocommerce.types.js';
import { upsertWooProduct, upsertWooProductVariation } from './products.repository.js';

const PRODUCT_VARIATION_PAGE_SIZE = 100;
const MANAGED_PRODUCT_STATUSES = new Set(['publish', 'draft', 'pending', 'private']);
const MANAGED_VARIATION_STATUSES = new Set(['publish', 'draft', 'private']);
const STOCK_STATUSES = new Set(['instock', 'outofstock', 'onbackorder']);
const STOCK_HOLD_ORDER_STATUSES = ['pending', 'on-hold', 'processing'];
const DEFAULT_IN_STOCK_QUANTITY = 1;

type ProductWithVariations = Prisma.ProductGetPayload<{
  include: {
    variations: true;
  };
}>;

type ProductVariationWithAvailability = ProductWithVariations['variations'][number] & {
  availableToSellQuantity: number | null;
  reservedQuantity: number;
};

type ProductWithAvailability = Omit<ProductWithVariations, 'variations'> & {
  availableToSellQuantity: number | null;
  reservedQuantity: number;
  variations: ProductVariationWithAvailability[];
};

export type SyncProductsInput = {
  page?: number;
  perPage?: number;
  status?: string;
  search?: string;
  sku?: string;
};

export type ListProductsInput = {
  page: number;
  limit: number;
  status?: string;
  stockStatus?: string;
  search?: string;
};

export type UpdateProductInput = {
  sku?: string | null;
  status?: string;
  regularPrice?: string | null;
  salePrice?: string | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
};

export type UpdateProductVariationInput = UpdateProductInput;

export class ProductOperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export class ProductsService {
  constructor(
    private readonly prisma: PrismaDb,
    private readonly wooCommerce: WooCommerceClient,
  ) {}

  async syncProducts(input: SyncProductsInput = {}) {
    const syncLog = await this.prisma.syncLog.create({
      data: {
        source: 'woocommerce-products',
        status: 'running',
      },
    });

    try {
      const products = await this.wooCommerce.listProducts({
        page: input.page,
        perPage: input.perPage,
        status: input.status,
        search: input.search,
        sku: input.sku,
      });

      let variationSavedCount = 0;

      for (const product of products) {
        const savedProduct = await upsertWooProduct(this.prisma, product);

        if (hasProductVariations(product.type, product.variations?.length ?? 0)) {
          variationSavedCount += await this.syncVariationsForProduct(savedProduct.id, product.id);
        } else {
          await this.prisma.productVariation.deleteMany({ where: { productId: savedProduct.id } });
        }
      }

      await this.prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'success',
          fetchedCount: products.length,
          savedCount: products.length,
          message: variationSavedCount > 0 ? `Synced ${variationSavedCount} product variations.` : undefined,
          finishedAt: new Date(),
        },
      });

      return { fetchedCount: products.length, savedCount: products.length, variationSavedCount };
    } catch (error) {
      await this.prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'failed',
          message: error instanceof Error ? error.message : 'Unknown product sync error',
          finishedAt: new Date(),
        },
      });

      throw error;
    }
  }

  async syncProductVariations(wooProductId: number) {
    const product = await this.prisma.product.findUnique({
      where: { wooProductId },
      select: { id: true },
    });

    if (!product) {
      throw new ProductOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    const savedCount = await this.syncVariationsForProduct(product.id, wooProductId);

    await this.prisma.product.update({
      where: { id: product.id },
      data: { variationCount: savedCount },
    });

    return {
      savedCount,
      product: await this.getProductByWooId(wooProductId),
    };
  }

  async listProducts(input: ListProductsInput) {
    if (input.search?.trim()) {
      return this.listProductsByNormalizedSearch(input);
    }

    const where = buildProductWhere(input);
    const skip = (input.page - 1) * input.limit;

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          variations: {
            orderBy: [{ sku: 'asc' }, { wooVariationId: 'asc' }],
          },
        },
        orderBy: { dateModified: 'desc' },
        skip,
        take: input.limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: await this.attachStockAvailability(items),
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.ceil(total / input.limit),
      },
    };
  }

  async getProductByWooId(wooProductId: number) {
    const product = await this.prisma.product.findUnique({
      where: { wooProductId },
      include: {
        variations: {
          orderBy: [{ sku: 'asc' }, { wooVariationId: 'asc' }],
        },
      },
    });

    if (!product) {
      return null;
    }

    const [item] = await this.attachStockAvailability([product]);
    return item;
  }

  private async listProductsByNormalizedSearch(input: ListProductsInput) {
    const where = buildProductBaseWhere(input);
    const normalizedQuery = normalizeSearchText(input.search ?? '');
    const compactQuery = compactSearchText(input.search ?? '');
    const queryTokens = normalizedQuery.split(' ').filter(Boolean);
    const page = Math.max(input.page, 1);
    const limit = Math.max(input.limit, 1);

    const products = await this.prisma.product.findMany({
      where,
      include: {
        variations: {
          orderBy: [{ sku: 'asc' }, { wooVariationId: 'asc' }],
        },
      },
      orderBy: { dateModified: 'desc' },
    });

    const filteredProducts = products.filter((product) => {
      const searchText = buildProductSearchText(product);
      const compactText = compactSearchText(searchText);

      if (compactQuery && compactText.includes(compactQuery)) {
        return true;
      }

      return queryTokens.every((token) => searchText.includes(token));
    });

    const skip = (page - 1) * limit;

    const items = filteredProducts.slice(skip, skip + limit);

    return {
      items: await this.attachStockAvailability(items),
      pagination: {
        page,
        limit,
        total: filteredProducts.length,
        totalPages: Math.ceil(filteredProducts.length / limit),
      },
    };
  }

  async updateProduct(wooProductId: number, input: UpdateProductInput) {
    const currentProduct = await this.prisma.product.findUnique({
      where: { wooProductId },
      select: { id: true },
    });

    if (!currentProduct) {
      throw new ProductOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    const payload = buildWooProductUpdatePayload(input, MANAGED_PRODUCT_STATUSES);

    if (Object.keys(payload).length > 0) {
      const updatedProduct = await this.wooCommerce.updateProduct(wooProductId, payload);
      const savedProduct = await upsertWooProduct(this.prisma, updatedProduct);

      if (hasProductVariations(updatedProduct.type, updatedProduct.variations?.length ?? 0)) {
        await this.syncVariationsForProduct(savedProduct.id, wooProductId);
      }
    }

    return this.getProductByWooId(wooProductId);
  }

  async updateProductVariation(wooProductId: number, wooVariationId: number, input: UpdateProductVariationInput) {
    const currentProduct = await this.prisma.product.findUnique({
      where: { wooProductId },
      select: { id: true },
    });

    if (!currentProduct) {
      throw new ProductOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    const payload = buildWooProductVariationUpdatePayload(input);

    if (Object.keys(payload).length > 0) {
      const updatedVariation = await this.wooCommerce.updateProductVariation(wooProductId, wooVariationId, payload);
      await upsertWooProductVariation(this.prisma, currentProduct.id, wooProductId, updatedVariation);
    }

    return this.getProductByWooId(wooProductId);
  }

  private async syncVariationsForProduct(productId: string, wooProductId: number) {
    let page = 1;
    let savedCount = 0;
    const syncedVariationIds: number[] = [];

    while (true) {
      const variations = await this.wooCommerce.listProductVariations(wooProductId, {
        page,
        perPage: PRODUCT_VARIATION_PAGE_SIZE,
      });

      for (const variation of variations) {
        await upsertWooProductVariation(this.prisma, productId, wooProductId, variation);
        syncedVariationIds.push(variation.id);
      }

      savedCount += variations.length;

      if (variations.length < PRODUCT_VARIATION_PAGE_SIZE) {
        break;
      }

      page += 1;
    }

    await this.prisma.productVariation.deleteMany({
      where: {
        productId,
        wooVariationId: syncedVariationIds.length > 0 ? { notIn: syncedVariationIds } : undefined,
      },
    });

    await this.prisma.product.update({
      where: { id: productId },
      data: { variationCount: savedCount },
    });

    return savedCount;
  }

  private async attachStockAvailability(products: ProductWithVariations[]): Promise<ProductWithAvailability[]> {
    if (!products.length) {
      return [];
    }

    const productIds = products.map((product) => product.wooProductId);
    const variationIds = products.flatMap((product) => product.variations.map((variation) => variation.wooVariationId));
    const [directProductReserved, allProductReserved, variationReserved] = await Promise.all([
      this.getReservedQuantitiesByProductId(productIds, false),
      this.getReservedQuantitiesByProductId(productIds, true),
      this.getReservedQuantitiesByVariationId(variationIds),
    ]);

    return products.map((product) => {
      const variations = product.variations.map((variation) => {
        const reservedQuantity = variationReserved.get(variation.wooVariationId) ?? 0;
        const stockQuantity = getDisplayStockQuantity(variation.stockQuantity, variation.stockStatus);

        return {
          ...variation,
          reservedQuantity,
          availableToSellQuantity: calculateAvailableToSellQuantity(stockQuantity, reservedQuantity),
        };
      });
      const productStockQuantity = getDisplayStockQuantity(product.stockQuantity, product.stockStatus);
      const usesVariationStock = product.type === 'variable' && !product.manageStock && variations.length > 0;
      const usesProductWideReservations = product.manageStock || (product.type === 'variable' && variations.length === 0);
      const reservedQuantity = usesVariationStock
        ? sumKnownQuantities(variations.map((variation) => variation.reservedQuantity)) ?? 0
        : (usesProductWideReservations ? allProductReserved : directProductReserved).get(product.wooProductId) ?? 0;
      const availableToSellQuantity = usesVariationStock
        ? sumKnownQuantities(variations.map((variation) => variation.availableToSellQuantity))
        : calculateAvailableToSellQuantity(productStockQuantity, reservedQuantity);

      return {
        ...product,
        variations,
        reservedQuantity,
        availableToSellQuantity,
      };
    });
  }

  private async getReservedQuantitiesByProductId(productIds: number[], includeVariationItems: boolean) {
    const reservedQuantities = new Map<number, number>();

    if (!productIds.length) {
      return reservedQuantities;
    }

    const rows = await this.prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        productId: { in: productIds },
        order: {
          status: { in: STOCK_HOLD_ORDER_STATUSES },
        },
        ...(includeVariationItems ? {} : { OR: [{ variationId: null }, { variationId: 0 }] }),
      },
      _sum: {
        quantity: true,
      },
    });

    for (const row of rows) {
      if (row.productId !== null) {
        reservedQuantities.set(row.productId, row._sum.quantity ?? 0);
      }
    }

    return reservedQuantities;
  }

  private async getReservedQuantitiesByVariationId(variationIds: number[]) {
    const reservedQuantities = new Map<number, number>();

    if (!variationIds.length) {
      return reservedQuantities;
    }

    const rows = await this.prisma.orderItem.groupBy({
      by: ['variationId'],
      where: {
        variationId: { in: variationIds },
        order: {
          status: { in: STOCK_HOLD_ORDER_STATUSES },
        },
      },
      _sum: {
        quantity: true,
      },
    });

    for (const row of rows) {
      if (row.variationId !== null) {
        reservedQuantities.set(row.variationId, row._sum.quantity ?? 0);
      }
    }

    return reservedQuantities;
  }
}

function getDisplayStockQuantity(quantity: number | null, stockStatus: string | null) {
  if (stockStatus === 'outofstock') {
    return 0;
  }

  if (stockStatus === 'instock' && (quantity === null || quantity <= 0)) {
    return DEFAULT_IN_STOCK_QUANTITY;
  }

  return quantity;
}

function calculateAvailableToSellQuantity(stockQuantity: number | null, reservedQuantity: number) {
  if (stockQuantity === null) {
    return null;
  }

  return Math.max(stockQuantity - reservedQuantity, 0);
}

function sumKnownQuantities(quantities: Array<number | null>) {
  const knownQuantities = quantities.filter((quantity): quantity is number => quantity !== null);

  if (!knownQuantities.length) {
    return null;
  }

  return knownQuantities.reduce((total, quantity) => total + quantity, 0);
}

function buildProductWhere(input: ListProductsInput): Prisma.ProductWhereInput {
  const where = buildProductBaseWhere(input);

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: 'insensitive' } },
      { sku: { contains: input.search, mode: 'insensitive' } },
      { slug: { contains: input.search, mode: 'insensitive' } },
      {
        variations: {
          some: {
            OR: [
              { sku: { contains: input.search, mode: 'insensitive' } },
              { stockStatus: { contains: input.search, mode: 'insensitive' } },
            ],
          },
        },
      },
    ];
  }

  return where;
}

function buildProductBaseWhere(input: ListProductsInput): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};

  if (input.status) {
    where.status = input.status;
  }

  if (input.stockStatus) {
    where.stockStatus = input.stockStatus;
  }

  return where;
}

function buildProductSearchText(
  product: Prisma.ProductGetPayload<{
    include: {
      variations: true;
    };
  }>,
) {
  const chunks: string[] = [
    product.name,
    product.slug,
    product.sku,
    product.type,
    product.status,
    product.stockStatus,
    String(product.wooProductId),
  ].filter(isPresentString);

  collectRawProductSearchChunks(product.raw, chunks);

  for (const variation of product.variations) {
    chunks.push(
      String(variation.wooVariationId),
      ...[variation.sku, variation.status, variation.stockStatus].filter(isPresentString),
    );
    collectVariationAttributeSearchChunks(variation.attributes, chunks);
  }

  return normalizeSearchText(chunks.join(' '));
}

function collectRawProductSearchChunks(raw: Prisma.JsonValue, chunks: string[]) {
  const record = toObjectRecord(raw);
  const categories = toArray(record?.categories);
  const attributes = toArray(record?.attributes);

  for (const category of categories) {
    const categoryRecord = toObjectRecord(category);
    pushKnownStringFields(categoryRecord, chunks, ['name', 'slug']);
  }

  for (const attribute of attributes) {
    const attributeRecord = toObjectRecord(attribute);
    pushKnownStringFields(attributeRecord, chunks, ['name', 'slug', 'option']);

    for (const option of toArray(attributeRecord?.options)) {
      if (typeof option === 'string') {
        chunks.push(option);
      }
    }
  }
}

function collectVariationAttributeSearchChunks(attributes: Prisma.JsonValue, chunks: string[]) {
  for (const attribute of toArray(attributes)) {
    const attributeRecord = toObjectRecord(attribute);
    pushKnownStringFields(attributeRecord, chunks, ['name', 'slug', 'option']);

    for (const option of toArray(attributeRecord?.options)) {
      if (typeof option === 'string') {
        chunks.push(option);
      }
    }
  }
}

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function compactSearchText(value: string) {
  return normalizeSearchText(value).replace(/\s+/g, '');
}

function pushKnownStringFields(record: Record<string, unknown> | null, chunks: string[], fields: string[]) {
  if (!record) {
    return;
  }

  for (const field of fields) {
    const value = record[field];

    if (typeof value === 'string' && value.trim()) {
      chunks.push(value);
    }
  }
}

function toObjectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isPresentString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function buildWooProductUpdatePayload(input: UpdateProductInput, validStatuses: Set<string>): WooProductUpdatePayload {
  const payload: WooProductUpdatePayload = {};

  assignSku(payload, input.sku);
  assignStatus(payload, input.status, validStatuses);
  assignPrices(payload, input);
  assignStock(payload, input);

  return payload;
}

function buildWooProductVariationUpdatePayload(input: UpdateProductVariationInput): WooProductVariationUpdatePayload {
  const payload: WooProductVariationUpdatePayload = {};

  assignSku(payload, input.sku);
  assignStatus(payload, input.status, MANAGED_VARIATION_STATUSES);
  assignPrices(payload, input);
  assignStock(payload, input);

  return payload;
}

function assignSku(payload: WooProductUpdatePayload, sku: string | null | undefined) {
  if (sku !== undefined) {
    payload.sku = sku ?? '';
  }
}

function assignStatus(payload: WooProductUpdatePayload, status: string | undefined, validStatuses: Set<string>) {
  if (status === undefined) {
    return;
  }

  if (!validStatuses.has(status)) {
    throw new ProductOperationError('Trạng thái sản phẩm không hợp lệ.', 400);
  }

  payload.status = status;
}

function assignPrices(payload: WooProductUpdatePayload, input: UpdateProductInput) {
  if (input.regularPrice !== undefined) {
    payload.regular_price = input.regularPrice ?? '';
  }

  if (input.salePrice !== undefined) {
    payload.sale_price = input.salePrice ?? '';
  }
}

function assignStock(payload: WooProductUpdatePayload, input: UpdateProductInput) {
  if (input.manageStock !== undefined) {
    payload.manage_stock = input.manageStock;
  }

  if (input.stockQuantity !== undefined) {
    payload.stock_quantity = input.stockQuantity;
  }

  if (input.stockStatus !== undefined) {
    if (!STOCK_STATUSES.has(input.stockStatus)) {
      throw new ProductOperationError('Trạng thái tồn kho không hợp lệ.', 400);
    }

    payload.stock_status = input.stockStatus;
  }
}

function hasProductVariations(type?: string | null, variationCount = 0) {
  return type === 'variable' || variationCount > 0;
}
