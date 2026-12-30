import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { deriveStockStatus, getEffectivePrice, normalizeSearchText, STOCK_STATUSES } from './product-pricing.js';

const PRODUCT_TYPES = new Set(['simple', 'variable']);
const PRODUCT_STATUSES = new Set(['publish', 'draft', 'private']);
const OPEN_CAMPAIGN_STATUSES = ['scheduled', 'active'];
const MAX_VARIATIONS_PER_PRODUCT = 200;

export const VARIATION_ORDER_BY = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] satisfies Prisma.ProductVariationOrderByWithRelationInput[];

export type ProductWithVariations = Prisma.ProductGetPayload<{
  include: {
    variations: true;
  };
}>;

export type ListProductsInput = {
  page: number;
  limit: number;
  status?: string;
  stockStatus?: string;
  type?: string;
  category?: string;
  brand?: string;
  createdFrom?: Date;
  createdTo?: Date;
  sort?: 'newest' | 'oldest';
  search?: string;
};

export type VariationAttributeInput = {
  name: string;
  option: string;
};

/** Các trường giá và tồn kho dùng chung cho sản phẩm và biến thể. undefined = giữ nguyên. */
export type StockPriceInput = {
  sku?: string | null;
  barcode?: string | null;
  status?: string;
  regularPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
  salePrice?: number | null;
  dateOnSaleFrom?: Date | null;
  dateOnSaleTo?: Date | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
  imageUrl?: string | null;
};

export type ProductVariationInput = StockPriceInput & {
  /** Có khi sửa sản phẩm và biến thể đã tồn tại; không có id nghĩa là tạo biến thể mới. */
  id?: string;
  weight?: number | null;
  weightUnit?: string;
  attributes?: VariationAttributeInput[];
  sortOrder?: number;
};

export type ProductInput = StockPriceInput & {
  name?: string;
  category?: string | null;
  brand?: string | null;
  unit?: string | null;
  weight?: number | null;
  weightUnit?: string;
  tags?: string[];
  /** Danh sách ảnh theo thứ tự, ảnh đầu tiên là ảnh chính (đồng bộ sang imageUrl). */
  images?: string[];
  slug?: string | null;
  type?: string;
  description?: string | null;
  variations?: ProductVariationInput[];
};

export class ProductOperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export class ProductsService {
  constructor(private readonly prisma: PrismaDb) {}

  async listProducts(input: ListProductsInput) {
    const where = buildProductWhere(input);
    const page = Math.max(input.page, 1);
    const limit = Math.max(input.limit, 1);
    const skip = (page - 1) * limit;

    if (input.search?.trim()) {
      // Tìm kiếm không dấu được lọc trong bộ nhớ vì Postgres mặc định không có unaccent.
      const products = await this.prisma.product.findMany({
        where,
        include: { variations: { orderBy: VARIATION_ORDER_BY } },
        orderBy: buildProductOrderBy(input.sort),
      });
      const filteredProducts = filterProductsBySearch(products, input.search);

      return {
        items: filteredProducts.slice(skip, skip + limit).map(toProductPayload),
        pagination: buildPagination(page, limit, filteredProducts.length),
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: { variations: { orderBy: VARIATION_ORDER_BY } },
        orderBy: buildProductOrderBy(input.sort),
        skip,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: items.map(toProductPayload),
      pagination: buildPagination(page, limit, total),
    };
  }

  async getProduct(id: string) {
    const product = await this.findProduct(id);

    if (!product) {
      return null;
    }

    return { ...toProductPayload(product), stockActivity: await this.readStockActivity(product) };
  }

  /**
   * Số lượng nằm trong các đơn đang xử lý của sản phẩm, theo từng biến thể (hoặc theo sản phẩm nếu không có biến thể).
   * `committed` là đơn chờ xác nhận hoặc đã xác nhận, `shipping` là đơn đang giao.
   */
  private async readStockActivity(product: ProductWithVariations) {
    const items = await this.prisma.orderItem.findMany({
      where: { productId: product.id, order: { status: { in: ['pending', 'confirmed', 'shipping'] } } },
      select: { variationId: true, quantity: true, order: { select: { status: true } } },
    });
    const activity: Record<string, { committed: number; shipping: number }> = {};

    for (const item of items) {
      const key = item.variationId ?? product.id;
      const row = (activity[key] ??= { committed: 0, shipping: 0 });

      if (item.order.status === 'shipping') {
        row.shipping += item.quantity;
      } else {
        row.committed += item.quantity;
      }
    }

    return activity;
  }

  /** Sao chép sản phẩm thành bản nháp: bỏ SKU và mã vạch (phải duy nhất) và đưa tồn kho về 0. */
  async duplicateProduct(id: string) {
    const source = await this.requireProduct(id);
    const stockQuantity = source.manageStock ? 0 : null;

    const copy = await this.prisma.product.create({
      data: {
        name: `${source.name} (bản sao)`.slice(0, 300),
        slug: await this.resolveSlug(`${source.name} ban sao`),
        type: source.type,
        status: 'draft',
        description: source.description,
        category: source.category,
        brand: source.brand,
        unit: source.unit,
        weight: source.weight,
        weightUnit: source.weightUnit,
        tags: source.tags,
        regularPrice: source.regularPrice,
        wholesalePrice: source.wholesalePrice,
        costPrice: source.costPrice,
        salePrice: source.salePrice,
        dateOnSaleFrom: source.dateOnSaleFrom,
        dateOnSaleTo: source.dateOnSaleTo,
        manageStock: source.manageStock,
        stockQuantity,
        stockStatus: deriveStockStatus(source.manageStock, stockQuantity, source.stockStatus),
        imageUrl: source.imageUrl,
        images: source.images,
        variations: {
          create: source.variations.map((variation) => ({
            attributes: variation.attributes as Prisma.InputJsonValue,
            weight: variation.weight,
            weightUnit: variation.weightUnit,
            regularPrice: variation.regularPrice,
            wholesalePrice: variation.wholesalePrice,
            costPrice: variation.costPrice,
            salePrice: variation.salePrice,
            dateOnSaleFrom: variation.dateOnSaleFrom,
            dateOnSaleTo: variation.dateOnSaleTo,
            manageStock: variation.manageStock,
            stockQuantity: variation.manageStock ? 0 : null,
            stockStatus: deriveStockStatus(variation.manageStock, variation.manageStock ? 0 : null, variation.stockStatus),
            imageUrl: variation.imageUrl,
            status: variation.status,
            sortOrder: variation.sortOrder,
          })),
        },
      },
      include: { variations: { orderBy: VARIATION_ORDER_BY } },
    });

    return toProductPayload(copy);
  }

  /** Danh mục của web và các loại, nhãn hiệu đang dùng, để gợi ý khi nhập và lọc. */
  async getFacets() {
    const [categories, usedCategories, brands] = await Promise.all([
      this.prisma.category.findMany({ select: { name: true }, orderBy: { name: 'asc' } }),
      this.prisma.product.findMany({ where: { category: { not: null } }, distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' } }),
      this.prisma.product.findMany({ where: { brand: { not: null } }, distinct: ['brand'], select: { brand: true }, orderBy: { brand: 'asc' } }),
    ]);

    return {
      categories: [
        ...new Set([
          ...categories.map((row) => row.name),
          ...usedCategories.map((row) => row.category).filter((value): value is string => Boolean(value)),
        ]),
      ],
      brands: brands.map((row) => row.brand).filter((value): value is string => Boolean(value)),
    };
  }

  async createProduct(input: ProductInput) {
    const name = input.name?.trim();

    if (!name) {
      throw new ProductOperationError('Tên sản phẩm không được để trống.', 400);
    }

    const type = input.type ?? (input.variations?.length ? 'variable' : 'simple');
    validateProductType(type);

    if (type === 'simple' && input.variations?.length) {
      throw new ProductOperationError('Sản phẩm đơn giản không có biến thể.', 400);
    }

    const variations = input.variations ?? [];
    validateVariationCount(variations.length);

    const productData = buildStockPriceData(input, PRODUCT_STATUSES, null);
    const variationData = variations.map((variation, index) => ({
      ...buildStockPriceData(variation, PRODUCT_STATUSES, null),
      ...normalizeWeightFields(variation),
      attributes: normalizeAttributes(variation.attributes) as Prisma.InputJsonValue,
      sortOrder: variation.sortOrder ?? index,
    }));

    await this.ensureSkusAvailable([productData.sku, ...variationData.map((variation) => variation.sku)]);

    try {
      const product = await this.prisma.product.create({
        data: {
          ...productData,
          name,
          slug: await this.resolveSlug(input.slug ?? name),
          type,
          description: input.description ?? null,
          category: normalizeLabel(input.category),
          brand: normalizeLabel(input.brand),
          ...normalizeProductExtras(input),
          variations: {
            create: variationData,
          },
        },
        include: { variations: { orderBy: VARIATION_ORDER_BY } },
      });

      return toProductPayload(product);
    } catch (error) {
      throw mapUniqueError(error);
    }
  }

  /**
   * Sửa sản phẩm. Khi `variations` được gửi lên, danh sách biến thể được đồng bộ theo đúng danh sách đó:
   * biến thể có id thì cập nhật, không có id thì tạo mới, biến thể không còn trong danh sách thì bị xóa.
   */
  async updateProduct(id: string, input: ProductInput) {
    const current = await this.requireProduct(id);

    if (input.name !== undefined && !input.name.trim()) {
      throw new ProductOperationError('Tên sản phẩm không được để trống.', 400);
    }

    const syncedVariations = input.variations;
    const effectiveType = input.type ?? current.type;

    if (input.type !== undefined) {
      validateProductType(input.type);

      if (input.type === 'simple' && current.variations.length > 0 && !(syncedVariations && syncedVariations.length === 0)) {
        throw new ProductOperationError('Xóa hết biến thể trước khi chuyển sang sản phẩm đơn giản.', 409);
      }
    }

    if (syncedVariations) {
      validateVariationCount(syncedVariations.length);

      if (effectiveType === 'variable' && syncedVariations.length === 0) {
        throw new ProductOperationError('Sản phẩm có biến thể cần ít nhất một biến thể.', 400);
      }

      if (effectiveType === 'simple' && syncedVariations.length > 0) {
        throw new ProductOperationError('Sản phẩm đơn giản không có biến thể.', 400);
      }
    }

    const data = buildStockPriceData(input, PRODUCT_STATUSES, current);
    await this.ensureSkusAvailable([input.sku === undefined ? null : data.sku], { productId: id });

    const variationPlan = syncedVariations ? await this.planVariationSync(current, syncedVariations) : null;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id },
          data: {
            ...data,
            name: input.name?.trim(),
            slug: input.slug === undefined ? undefined : await this.resolveSlug(input.slug ?? input.name ?? current.name, id),
            type: input.type,
            description: input.description,
            category: normalizeLabel(input.category),
            brand: normalizeLabel(input.brand),
            ...normalizeProductExtras(input),
          },
        });

        if (variationPlan) {
          if (variationPlan.deleteIds.length > 0) {
            await tx.productVariation.deleteMany({ where: { id: { in: variationPlan.deleteIds }, productId: id } });
          }

          for (const item of variationPlan.updates) {
            await tx.productVariation.update({ where: { id: item.id }, data: item.data });
          }

          for (const item of variationPlan.creates) {
            await tx.productVariation.create({ data: { ...item, productId: id } });
          }
        }
      });
    } catch (error) {
      throw mapUniqueError(error);
    }

    return this.getProduct(id);
  }

  /** Kiểm tra và chuẩn bị các thao tác đồng bộ biến thể (chưa ghi gì vào DB). */
  private async planVariationSync(product: ProductWithVariations, items: ProductVariationInput[]) {
    const existingById = new Map(product.variations.map((variation) => [variation.id, variation]));
    const keptIds = new Set<string>();
    const updates: Array<{ id: string; data: Prisma.ProductVariationUncheckedUpdateInput }> = [];
    const creates: Array<Omit<Prisma.ProductVariationUncheckedCreateInput, 'productId'>> = [];
    const skus: string[] = [];

    items.forEach((item, index) => {
      const existing = item.id ? existingById.get(item.id) : undefined;

      if (item.id && !existing) {
        throw new ProductOperationError('Không tìm thấy biến thể của sản phẩm.', 404);
      }

      if (item.id && keptIds.has(item.id)) {
        throw new ProductOperationError('Một biến thể bị gửi lặp trong cùng yêu cầu.', 400);
      }

      const data = {
        ...buildStockPriceData(item, PRODUCT_STATUSES, existing ?? null),
        ...normalizeWeightFields(item),
        attributes: normalizeAttributes(item.attributes) as Prisma.InputJsonValue,
        sortOrder: index,
      };

      if (data.sku) {
        skus.push(data.sku);
      }

      if (existing) {
        keptIds.add(existing.id);
        updates.push({ id: existing.id, data });
      } else {
        creates.push(data);
      }
    });

    if (new Set(skus).size !== skus.length) {
      throw new ProductOperationError('Có SKU bị trùng giữa các biến thể.', 400);
    }

    if (skus.length > 0) {
      const [productWithSku, otherVariationWithSku] = await Promise.all([
        this.prisma.product.findFirst({ where: { sku: { in: skus } }, select: { sku: true } }),
        this.prisma.productVariation.findFirst({ where: { sku: { in: skus }, productId: { not: product.id } }, select: { sku: true } }),
      ]);
      const duplicate = productWithSku?.sku ?? otherVariationWithSku?.sku;

      if (duplicate) {
        throw new ProductOperationError(`SKU "${duplicate}" đã được sử dụng.`, 409);
      }
    }

    const deleteIds = product.variations.filter((variation) => !keptIds.has(variation.id)).map((variation) => variation.id);

    for (const variationId of deleteIds) {
      await this.ensureNotInOpenCampaign({ variationId });
    }

    return { creates, deleteIds, updates };
  }

  async deleteProduct(id: string) {
    await this.requireProduct(id);
    await this.ensureNotInOpenCampaign({ productId: id });
    await this.prisma.product.delete({ where: { id } });
  }

  async createVariation(productId: string, input: ProductVariationInput) {
    const product = await this.requireProduct(productId);

    if (product.type !== 'variable') {
      throw new ProductOperationError('Chỉ sản phẩm có biến thể mới thêm được biến thể.', 409);
    }

    validateVariationCount(product.variations.length + 1);

    const data = buildStockPriceData(input, PRODUCT_STATUSES, null);
    await this.ensureSkusAvailable([data.sku]);

    try {
      await this.prisma.productVariation.create({
        data: {
          ...data,
          ...normalizeWeightFields(input),
          productId,
          attributes: normalizeAttributes(input.attributes) as Prisma.InputJsonValue,
          sortOrder: input.sortOrder ?? product.variations.length,
        },
      });
    } catch (error) {
      throw mapUniqueError(error);
    }

    await this.touchProduct(productId);
    return this.getProduct(productId);
  }

  async updateVariation(productId: string, variationId: string, input: ProductVariationInput) {
    const variation = await this.requireVariation(productId, variationId);
    const data = buildStockPriceData(input, PRODUCT_STATUSES, variation);
    await this.ensureSkusAvailable([input.sku === undefined ? null : data.sku], { variationId });

    try {
      await this.prisma.productVariation.update({
        where: { id: variationId },
        data: {
          ...data,
          ...normalizeWeightFields(input),
          attributes: input.attributes === undefined ? undefined : (normalizeAttributes(input.attributes) as Prisma.InputJsonValue),
          sortOrder: input.sortOrder,
        },
      });
    } catch (error) {
      throw mapUniqueError(error);
    }

    await this.touchProduct(productId);
    return this.getProduct(productId);
  }

  async deleteVariation(productId: string, variationId: string) {
    await this.requireVariation(productId, variationId);
    await this.ensureNotInOpenCampaign({ variationId });
    await this.prisma.productVariation.delete({ where: { id: variationId } });
    await this.touchProduct(productId);
    return this.getProduct(productId);
  }

  private async findProduct(id: string) {
    return this.prisma.product.findUnique({
      where: { id },
      include: { variations: { orderBy: VARIATION_ORDER_BY } },
    });
  }

  private async requireProduct(id: string) {
    const product = await this.findProduct(id);

    if (!product) {
      throw new ProductOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    return product;
  }

  private async requireVariation(productId: string, variationId: string) {
    const variation = await this.prisma.productVariation.findFirst({
      where: { id: variationId, productId },
    });

    if (!variation) {
      throw new ProductOperationError('Không tìm thấy biến thể của sản phẩm.', 404);
    }

    return variation;
  }

  /** Cập nhật updatedAt của sản phẩm cha để danh sách sắp xếp đúng sau khi sửa biến thể. */
  private async touchProduct(productId: string) {
    await this.prisma.product.update({
      where: { id: productId },
      data: { updatedAt: new Date() },
    });
  }

  /** SKU là duy nhất trên cả sản phẩm và biến thể. */
  private async ensureSkusAvailable(skus: Array<string | null | undefined>, exclude: { productId?: string; variationId?: string } = {}) {
    const values = skus.filter((sku): sku is string => Boolean(sku));

    if (new Set(values).size !== values.length) {
      throw new ProductOperationError('Có SKU bị trùng trong cùng yêu cầu.', 400);
    }

    if (!values.length) {
      return;
    }

    const [product, variation] = await Promise.all([
      this.prisma.product.findFirst({
        where: { sku: { in: values }, id: exclude.productId ? { not: exclude.productId } : undefined },
        select: { sku: true },
      }),
      this.prisma.productVariation.findFirst({
        where: { sku: { in: values }, id: exclude.variationId ? { not: exclude.variationId } : undefined },
        select: { sku: true },
      }),
    ]);
    const duplicate = product?.sku ?? variation?.sku;

    if (duplicate) {
      throw new ProductOperationError(`SKU "${duplicate}" đã được sử dụng.`, 409);
    }
  }

  private async ensureNotInOpenCampaign(target: { productId?: string; variationId?: string }) {
    const item = await this.prisma.flashSaleItem.findFirst({
      where: {
        ...target,
        campaign: { status: { in: OPEN_CAMPAIGN_STATUSES } },
      },
      include: { campaign: true },
    });

    if (item) {
      throw new ProductOperationError(`Sản phẩm đang nằm trong chiến dịch Flash Sale "${item.campaign.name}".`, 409);
    }
  }

  private async resolveSlug(source: string, excludeId?: string) {
    const base = slugify(source) || 'san-pham';
    let candidate = base;

    for (let suffix = 2; ; suffix += 1) {
      const existing = await this.prisma.product.findFirst({
        where: { slug: candidate, id: excludeId ? { not: excludeId } : undefined },
        select: { id: true },
      });

      if (!existing) {
        return candidate;
      }

      candidate = `${base}-${suffix}`;
    }
  }
}

type StockPriceState = {
  regularPrice: Prisma.Decimal | null;
  salePrice: Prisma.Decimal | null;
  manageStock: boolean;
  stockQuantity: number | null;
  stockStatus: string;
};

/** Chuẩn hóa và kiểm tra trường giá/tồn kho. `current` là bản ghi hiện có khi cập nhật, null khi tạo mới. */
function buildStockPriceData(input: StockPriceInput, validStatuses: Set<string>, current: StockPriceState | null) {
  if (input.status !== undefined && !validStatuses.has(input.status)) {
    throw new ProductOperationError('Trạng thái sản phẩm không hợp lệ.', 400);
  }

  if (input.stockStatus !== undefined && !STOCK_STATUSES.has(input.stockStatus)) {
    throw new ProductOperationError('Trạng thái tồn kho không hợp lệ.', 400);
  }

  const regularPrice = validateMoney(input.regularPrice, 'Giá gốc');
  const wholesalePrice = validateMoney(input.wholesalePrice, 'Giá bán buôn');
  const costPrice = validateMoney(input.costPrice, 'Giá nhập');
  const salePrice = validateMoney(input.salePrice, 'Giá khuyến mãi');
  const nextRegularPrice = regularPrice === undefined ? toNumberOrNull(current?.regularPrice) : regularPrice;
  const nextSalePrice = salePrice === undefined ? toNumberOrNull(current?.salePrice) : salePrice;

  if (nextSalePrice !== null && nextRegularPrice !== null && nextSalePrice >= nextRegularPrice) {
    throw new ProductOperationError('Giá khuyến mãi phải nhỏ hơn giá gốc.', 400);
  }

  if (input.dateOnSaleFrom && input.dateOnSaleTo && input.dateOnSaleTo <= input.dateOnSaleFrom) {
    throw new ProductOperationError('Thời gian kết thúc khuyến mãi phải sau thời gian bắt đầu.', 400);
  }

  if (input.stockQuantity !== undefined && input.stockQuantity !== null && (!Number.isInteger(input.stockQuantity) || input.stockQuantity < 0)) {
    throw new ProductOperationError('Số lượng tồn kho phải là số nguyên không âm.', 400);
  }

  const manageStock = input.manageStock ?? current?.manageStock ?? true;
  const stockQuantity = input.stockQuantity === undefined ? (current?.stockQuantity ?? (current ? null : 0)) : input.stockQuantity;
  const stockStatus = deriveStockStatus(manageStock, stockQuantity, input.stockStatus ?? current?.stockStatus ?? 'instock');

  return {
    sku: input.sku === undefined ? undefined : input.sku?.trim() || null,
    barcode: normalizeLabel(input.barcode),
    status: input.status,
    regularPrice,
    wholesalePrice,
    costPrice,
    salePrice,
    dateOnSaleFrom: input.dateOnSaleFrom,
    dateOnSaleTo: input.dateOnSaleTo,
    manageStock,
    stockQuantity,
    stockStatus,
    imageUrl: input.imageUrl,
  };
}

function validateMoney(value: number | null | undefined, label: string) {
  if (value === undefined || value === null) {
    return value;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new ProductOperationError(`${label} không hợp lệ.`, 400);
  }

  return value;
}

function toNumberOrNull(value: Prisma.Decimal | null | undefined) {
  return value === null || value === undefined ? null : Number(value);
}

function validateProductType(type: string) {
  if (!PRODUCT_TYPES.has(type)) {
    throw new ProductOperationError('Loại sản phẩm không hợp lệ.', 400);
  }
}

function validateVariationCount(count: number) {
  if (count > MAX_VARIATIONS_PER_PRODUCT) {
    throw new ProductOperationError(`Mỗi sản phẩm chỉ được tối đa ${MAX_VARIATIONS_PER_PRODUCT} biến thể.`, 400);
  }
}

function normalizeAttributes(attributes: VariationAttributeInput[] | undefined) {
  const normalized = (attributes ?? [])
    .map((attribute) => ({ name: attribute.name.trim(), option: attribute.option.trim() }))
    .filter((attribute) => attribute.name && attribute.option);

  if (!normalized.length) {
    throw new ProductOperationError('Biến thể cần ít nhất một thuộc tính (ví dụ Màu: Đỏ).', 400);
  }

  return normalized;
}

function mapUniqueError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new ProductOperationError('SKU hoặc slug đã được sử dụng.', 409);
  }

  return error;
}

/** Thêm giá đang bán (`price`) và tổng tồn kho của các biến thể vào dữ liệu trả về. */
function toProductPayload(product: ProductWithVariations) {
  const now = new Date();
  const variations = product.variations.map((variation) => ({
    ...variation,
    price: getEffectivePrice(variation, now),
  }));
  const usesVariationStock = product.type === 'variable' && variations.length > 0;

  return {
    ...product,
    price: getEffectivePrice(product, now),
    totalStockQuantity: usesVariationStock
      ? variations.reduce((total, variation) => total + (variation.manageStock ? (variation.stockQuantity ?? 0) : 0), 0)
      : product.stockQuantity,
    variations,
  };
}

/** Chuỗi rỗng hoặc chỉ có khoảng trắng được coi là không có giá trị. undefined = giữ nguyên khi cập nhật. */
function normalizeLabel(value: string | null | undefined) {
  if (value === undefined) {
    return undefined;
  }

  return value?.trim().slice(0, 100) || null;
}

const WEIGHT_UNITS = new Set(['g', 'kg']);
const MAX_PRODUCT_IMAGES = 10;
const MAX_PRODUCT_TAGS = 20;
const MAX_PRODUCT_TAG_LENGTH = 50;

/** Kiểm tra khối lượng và đơn vị khối lượng (g hoặc kg). Trường không gửi lên (undefined) được giữ nguyên khi cập nhật. */
function normalizeWeightFields(input: { weight?: number | null; weightUnit?: string }) {
  if (input.weightUnit !== undefined && !WEIGHT_UNITS.has(input.weightUnit)) {
    throw new ProductOperationError('Đơn vị khối lượng không hợp lệ.', 400);
  }

  if (input.weight !== undefined && input.weight !== null && (!Number.isFinite(input.weight) || input.weight < 0)) {
    throw new ProductOperationError('Khối lượng không hợp lệ.', 400);
  }

  return { weight: input.weight, weightUnit: input.weightUnit };
}

/** Đơn vị tính, khối lượng và tags của sản phẩm. Trường không gửi lên (undefined) được giữ nguyên khi cập nhật. */
function normalizeProductExtras(input: ProductInput) {
  let tags: string[] | undefined;

  if (input.tags !== undefined) {
    tags = [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))];

    if (tags.length > MAX_PRODUCT_TAGS || tags.some((tag) => tag.length > MAX_PRODUCT_TAG_LENGTH)) {
      throw new ProductOperationError(`Tối đa ${MAX_PRODUCT_TAGS} tag, mỗi tag không quá ${MAX_PRODUCT_TAG_LENGTH} ký tự.`, 400);
    }
  }

  let imageFields: { images: string[]; imageUrl: string | null } | undefined;

  if (input.images !== undefined) {
    const images = [...new Set(input.images.map((image) => image.trim()).filter(Boolean))];

    if (images.length > MAX_PRODUCT_IMAGES || images.some((image) => image.length > 500)) {
      throw new ProductOperationError(`Mỗi sản phẩm chỉ được tối đa ${MAX_PRODUCT_IMAGES} ảnh.`, 400);
    }

    imageFields = { images, imageUrl: images[0] ?? null };
  }

  return {
    unit: normalizeLabel(input.unit),
    ...normalizeWeightFields(input),
    tags,
    // Chỉ thêm khi có gửi ảnh, để không ghi đè imageUrl bằng undefined khi trộn vào dữ liệu khác.
    ...imageFields,
  };
}

function buildProductOrderBy(sort: ListProductsInput['sort']): Prisma.ProductOrderByWithRelationInput {
  return { createdAt: sort === 'oldest' ? 'asc' : 'desc' };
}

function buildPagination(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

function buildProductWhere(input: ListProductsInput): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};

  if (input.status) {
    where.status = input.status;
  }

  if (input.stockStatus) {
    where.stockStatus = input.stockStatus;
  }

  if (input.type) {
    where.type = input.type;
  }

  if (input.category) {
    where.category = input.category;
  }

  if (input.brand) {
    where.brand = input.brand;
  }

  if (input.createdFrom || input.createdTo) {
    where.createdAt = { gte: input.createdFrom, lte: input.createdTo };
  }

  return where;
}

export function filterProductsBySearch(products: ProductWithVariations[], search: string) {
  const normalizedQuery = normalizeSearchText(search);
  const compactQuery = normalizedQuery.replace(/\s+/g, '');
  const queryTokens = normalizedQuery.split(' ').filter(Boolean);

  return products.filter((product) => {
    const searchText = buildProductSearchText(product);

    if (compactQuery && searchText.replace(/\s+/g, '').includes(compactQuery)) {
      return true;
    }

    return queryTokens.every((token) => searchText.includes(token));
  });
}

function buildProductSearchText(product: ProductWithVariations) {
  const chunks: string[] = [product.name, product.slug, product.sku, product.category, product.brand, product.barcode].filter(isPresentString);

  for (const variation of product.variations) {
    if (variation.sku) {
      chunks.push(variation.sku);
    }

    for (const attribute of Array.isArray(variation.attributes) ? variation.attributes : []) {
      if (attribute && typeof attribute === 'object' && !Array.isArray(attribute)) {
        const record = attribute as Record<string, unknown>;
        chunks.push(...[record.name, record.option].filter(isPresentString));
      }
    }
  }

  return normalizeSearchText(chunks.join(' '));
}

function slugify(value: string) {
  return normalizeSearchText(value).replace(/\s+/g, '-');
}

function isPresentString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
