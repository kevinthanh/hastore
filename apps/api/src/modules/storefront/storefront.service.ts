import type { Category, Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { getEffectivePrice, moneyToNumber, type PricedStockItem } from '../products/product-pricing.js';
import {
  filterProductsBySearch,
  VARIATION_ORDER_BY,
  type ProductWithVariations,
} from '../products/products.service.js';

const SOLD_ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'completed'];

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'bestselling'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export type ListPublicProductsInput = {
  page: number;
  limit: number;
  sort: ProductSort;
  category?: string;
  brands: string[];
  minPrice?: number;
  maxPrice?: number;
  onSale: boolean;
  /** Chỉ lấy sản phẩm đã có người mua. */
  sold: boolean;
  search?: string;
};

type CategoryLink = { name: string; slug: string };
type CategoryNode = CategoryLink & { children: CategoryNode[] };

/**
 * Dữ liệu cho web bán hàng, không cần đăng nhập. Mọi payload ở đây liệt kê từng trường được phép công khai,
 * không trả nguyên bản ghi, để không lộ giá vốn, giá sỉ và số lượng tồn.
 */
export class StorefrontService {
  constructor(private readonly prisma: PrismaDb) {}

  async getCategoryTree() {
    const categories = await this.readCategories();
    return { items: buildTree(categories, null) };
  }

  /** Trả về null khi slug danh mục không tồn tại. */
  async listProducts(input: ListPublicProductsInput) {
    const categories = await this.readCategories();
    const category = input.category ? categories.find((candidate) => candidate.slug === input.category) : undefined;

    if (input.category && !category) {
      return null;
    }

    const where: Prisma.ProductWhereInput = { status: 'publish', slug: { not: null } };

    if (category) {
      where.category = { in: readBranchNames(categories, category) };
    }

    // Giá bán phụ thuộc thời gian khuyến mãi và biến thể nên lọc, sắp xếp trong bộ nhớ giống trang quản trị.
    const products = await this.prisma.product.findMany({
      where,
      include: { variations: { where: { status: 'publish' }, orderBy: VARIATION_ORDER_BY } },
      orderBy: { createdAt: 'desc' },
    });
    const scopedProducts = input.search ? filterProductsBySearch(products, input.search) : products;
    const brands = [...new Set(scopedProducts.map((product) => product.brand).filter((brand) => brand !== null))].sort(
      (a, b) => a.localeCompare(b, 'vi'),
    );

    const soldQuantities = input.sold || input.sort === 'bestselling' ? await this.readSoldQuantities() : new Map();
    const now = new Date();
    const items = scopedProducts
      .filter((product) => !input.brands.length || (product.brand !== null && input.brands.includes(product.brand)))
      .map((product) => toCardPayload(product, now))
      .filter((item) => {
        if (input.sold && !soldQuantities.has(item.id)) return false;
        if (input.onSale && item.originalPrice === null) return false;
        if (input.minPrice !== undefined && (item.price === null || item.price < input.minPrice)) return false;
        if (input.maxPrice !== undefined && (item.price === null || item.price > input.maxPrice)) return false;
        return true;
      });

    if (input.sort === 'price_asc') {
      items.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    } else if (input.sort === 'price_desc') {
      items.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    } else if (input.sort === 'bestselling') {
      items.sort((a, b) => (soldQuantities.get(b.id) ?? 0) - (soldQuantities.get(a.id) ?? 0));
    }

    const skip = (input.page - 1) * input.limit;

    return {
      breadcrumb: category ? readBranchPath(categories, category) : [],
      brands,
      items: items.slice(skip, skip + input.limit),
      pagination: {
        page: input.page,
        limit: input.limit,
        total: items.length,
        totalPages: Math.ceil(items.length / input.limit),
      },
    };
  }

  async getProduct(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, status: 'publish' },
      include: { variations: { where: { status: 'publish' }, orderBy: VARIATION_ORDER_BY } },
    });

    if (!product) {
      return null;
    }

    const now = new Date();
    const categories = await this.readCategories();
    const category = categories.find((candidate) => candidate.name === product.category);

    return {
      ...toCardPayload(product, now),
      description: product.description,
      unit: product.unit,
      images: product.images,
      breadcrumb: category ? readBranchPath(categories, category) : [],
      variations: product.variations.map((variation) => ({
        id: variation.id,
        attributes: variation.attributes,
        imageUrl: variation.imageUrl,
        ...readOffer(variation, now),
      })),
    };
  }

  private readCategories() {
    return this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  }

  private async readSoldQuantities() {
    const rows = await this.prisma.orderItem.groupBy({
      by: ['productId'],
      where: { productId: { not: null }, order: { status: { in: SOLD_ORDER_STATUSES } } },
      _sum: { quantity: true },
    });

    return new Map(rows.map((row) => [row.productId, row._sum.quantity ?? 0]));
  }
}

function toCardPayload(product: ProductWithVariations, now: Date) {
  // Sản phẩm có biến thể hiển thị giá của biến thể rẻ nhất còn hàng, hết hàng hết thì lấy biến thể rẻ nhất.
  const offers = (product.type === 'variable' ? product.variations : [product]).map((source) => readOffer(source, now));
  const [offer] = offers.sort(
    (a, b) => Number(b.inStock) - Number(a.inStock) || (a.price ?? Infinity) - (b.price ?? Infinity),
  );

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    imageUrl: product.imageUrl,
    ...(offer ?? { price: null, originalPrice: null, inStock: false }),
  };
}

/** originalPrice chỉ có giá trị khi sản phẩm đang được giảm giá. */
function readOffer(source: PricedStockItem & { stockStatus: string }, now: Date) {
  const price = moneyToNumber(getEffectivePrice(source, now));
  const regularPrice = moneyToNumber(source.regularPrice);

  return {
    price,
    originalPrice: price !== null && regularPrice !== null && regularPrice > price ? regularPrice : null,
    inStock: price !== null && source.stockStatus !== 'outofstock',
  };
}

function buildTree(categories: Category[], parentId: string | null): CategoryNode[] {
  return categories
    .filter((category) => category.parentId === parentId)
    .map((category) => ({ name: category.name, slug: category.slug, children: buildTree(categories, category.id) }));
}

/** Tên của danh mục và mọi danh mục con. */
function readBranchNames(categories: Category[], root: Category): string[] {
  const children = categories.filter((category) => category.parentId === root.id);
  return [root.name, ...children.flatMap((child) => readBranchNames(categories, child))];
}

/** Đường dẫn từ danh mục gốc đến danh mục hiện tại. */
function readBranchPath(categories: Category[], category: Category): CategoryLink[] {
  const parent = categories.find((candidate) => candidate.id === category.parentId);
  return [...(parent ? readBranchPath(categories, parent) : []), { name: category.name, slug: category.slug }];
}
