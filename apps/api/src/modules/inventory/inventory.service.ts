import type { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { normalizeSearchText } from '../products/product-pricing.js';

/** Từ ngưỡng này trở xuống (và còn hàng) được coi là sắp hết. */
export const LOW_STOCK_THRESHOLD = 5;

export type InventorySortField = 'createdAt' | 'sellable' | 'stock' | 'name';

export type ListInventoryInput = {
  page: number;
  limit: number;
  search?: string;
  category?: string;
  brand?: string;
  status?: string;
  type?: string;
  /** instock, outofstock, onbackorder hoặc low (sắp hết). */
  stockStatus?: string;
  sort: InventorySortField;
  order: 'asc' | 'desc';
};

/** Một dòng tồn kho: sản phẩm đơn giản hoặc một biến thể của sản phẩm có biến thể. */
export type InventoryRow = {
  key: string;
  productId: string;
  variationId: string | null;
  name: string;
  variationName: string | null;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  category: string | null;
  brand: string | null;
  type: string;
  status: string;
  manageStock: boolean;
  /** Số lượng tồn, null khi không theo dõi theo số lượng. */
  stockQuantity: number | null;
  stockStatus: string;
  regularPrice: string | null;
  wholesalePrice: string | null;
  costPrice: string | null;
  createdAt: Date;
};

type ProductWithVariations = Prisma.ProductGetPayload<{ include: { variations: true } }>;

export class InventoryService {
  constructor(private readonly prisma: PrismaDb) {}

  async listInventory(input: ListInventoryInput) {
    const where: Prisma.ProductWhereInput = {};

    if (input.category) where.category = input.category;
    if (input.brand) where.brand = input.brand;
    if (input.status) where.status = input.status;
    if (input.type) where.type = input.type;

    const products = await this.prisma.product.findMany({
      where,
      include: { variations: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
    });

    // Lọc, sắp xếp và phân trang trong bộ nhớ vì danh sách là phép gộp sản phẩm với biến thể và tìm kiếm không dấu.
    const rows = products.flatMap(toInventoryRows).filter((row) => matchesFilters(row, input));
    rows.sort(compareRows(input.sort, input.order));

    const page = Math.max(input.page, 1);
    const limit = Math.max(input.limit, 1);
    const start = (page - 1) * limit;

    return {
      items: rows.slice(start, start + limit),
      pagination: {
        page,
        limit,
        total: rows.length,
        totalPages: Math.ceil(rows.length / limit),
      },
      summary: summarize(rows),
    };
  }
}

function toInventoryRows(product: ProductWithVariations): InventoryRow[] {
  const base = {
    productId: product.id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    type: product.type,
    status: product.status,
    createdAt: product.createdAt,
  };

  if (product.type === 'variable' && product.variations.length > 0) {
    return product.variations.map((variation) => ({
      ...base,
      key: variation.id,
      variationId: variation.id,
      variationName: formatAttributes(variation.attributes),
      sku: variation.sku,
      barcode: variation.barcode,
      imageUrl: variation.imageUrl ?? product.images[0] ?? product.imageUrl,
      manageStock: variation.manageStock,
      stockQuantity: variation.manageStock ? (variation.stockQuantity ?? 0) : null,
      stockStatus: variation.stockStatus,
      regularPrice: variation.regularPrice?.toString() ?? null,
      wholesalePrice: variation.wholesalePrice?.toString() ?? null,
      costPrice: variation.costPrice?.toString() ?? null,
    }));
  }

  return [
    {
      ...base,
      key: product.id,
      variationId: null,
      variationName: null,
      sku: product.sku,
      barcode: product.barcode,
      imageUrl: product.images[0] ?? product.imageUrl,
      manageStock: product.manageStock,
      stockQuantity: product.manageStock ? (product.stockQuantity ?? 0) : null,
      stockStatus: product.stockStatus,
      regularPrice: product.regularPrice?.toString() ?? null,
      wholesalePrice: product.wholesalePrice?.toString() ?? null,
      costPrice: product.costPrice?.toString() ?? null,
    },
  ];
}

function formatAttributes(attributes: Prisma.JsonValue) {
  const items = Array.isArray(attributes) ? attributes : [];

  return items
    .map((attribute) => {
      if (!attribute || typeof attribute !== 'object' || Array.isArray(attribute)) return null;
      const option = (attribute as Record<string, unknown>).option;
      return typeof option === 'string' && option.trim() ? option.trim() : null;
    })
    .filter((value): value is string => Boolean(value))
    .join(' / ');
}

function matchesFilters(row: InventoryRow, input: ListInventoryInput) {
  if (input.stockStatus) {
    const isLow = row.stockQuantity !== null && row.stockQuantity > 0 && row.stockQuantity <= LOW_STOCK_THRESHOLD;

    if (input.stockStatus === 'low' ? !isLow : row.stockStatus !== input.stockStatus) {
      return false;
    }
  }

  if (!input.search?.trim()) {
    return true;
  }

  const haystack = normalizeSearchText([row.name, row.variationName, row.sku, row.barcode, row.category, row.brand].filter(Boolean).join(' '));
  const query = normalizeSearchText(input.search);
  const tokens = query.split(' ').filter(Boolean);

  return haystack.replace(/\s+/g, '').includes(query.replace(/\s+/g, '')) || tokens.every((token) => haystack.includes(token));
}

function compareRows(sort: InventorySortField, order: 'asc' | 'desc') {
  const direction = order === 'asc' ? 1 : -1;

  return (first: InventoryRow, second: InventoryRow) => {
    if (sort === 'name') {
      return direction * `${first.name} ${first.variationName ?? ''}`.localeCompare(`${second.name} ${second.variationName ?? ''}`, 'vi');
    }

    if (sort === 'sellable' || sort === 'stock') {
      // Sản phẩm không theo dõi số lượng luôn xếp cuối, bất kể chiều sắp xếp.
      if (first.stockQuantity === null || second.stockQuantity === null) {
        return Number(first.stockQuantity === null) - Number(second.stockQuantity === null);
      }

      return direction * (first.stockQuantity - second.stockQuantity);
    }

    return direction * (first.createdAt.getTime() - second.createdAt.getTime());
  };
}

function summarize(rows: InventoryRow[]) {
  let totalQuantity = 0;
  let inventoryValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const row of rows) {
    if (row.stockQuantity !== null) {
      totalQuantity += row.stockQuantity;
      inventoryValue += row.stockQuantity * Number(row.costPrice ?? 0);

      if (row.stockQuantity > 0 && row.stockQuantity <= LOW_STOCK_THRESHOLD) lowStockCount += 1;
    }

    if (row.stockStatus === 'outofstock') outOfStockCount += 1;
  }

  return {
    totalRows: rows.length,
    totalQuantity,
    inventoryValue: Math.round(inventoryValue * 100) / 100,
    lowStockCount,
    outOfStockCount,
  };
}
