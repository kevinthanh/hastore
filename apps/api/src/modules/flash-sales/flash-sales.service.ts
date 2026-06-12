import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { WooCommerceClient } from '../woocommerce/woocommerce.client.js';
import type { WooProductUpdatePayload } from '../woocommerce/woocommerce.types.js';
import { upsertWooProduct, upsertWooProductVariation } from '../products/products.repository.js';

const CAMPAIGN_STATUSES = {
  draft: 'draft',
  scheduled: 'scheduled',
  active: 'active',
  ended: 'ended',
  canceled: 'canceled',
} as const;

const APPLY_STATUSES = {
  pending: 'pending',
  applied: 'applied',
  failed: 'failed',
  reverted: 'reverted',
  rollbackFailed: 'rollback_failed',
} as const;

const TARGET_TYPES = {
  product: 'product',
  variation: 'variation',
} as const;

const OPEN_CAMPAIGN_STATUSES = [CAMPAIGN_STATUSES.scheduled, CAMPAIGN_STATUSES.active];
const MAX_ITEMS_PER_CAMPAIGN = 100;
const FLASH_SALE_QUOTA_ORDER_STATUSES = ['pending', 'processing', 'on-hold', 'completed'];

type FlashSaleItemInput = {
  wooProductId: number;
  wooVariationId?: number | null;
  flashSalePrice: string;
  campaignStockQuantity?: number | null;
  purchaseLimit?: number | null;
};

export type CreateFlashSaleCampaignInput = {
  name: string;
  startsAt: Date;
  endsAt: Date;
  items: FlashSaleItemInput[];
  createdById?: string | null;
  createdByName?: string | null;
};

export type ListFlashSaleCampaignsInput = {
  page: number;
  limit: number;
  status?: string;
};

type CampaignWithItems = Prisma.FlashSaleCampaignGetPayload<{
  include: {
    items: true;
  };
}>;

type FlashSaleItem = CampaignWithItems['items'][number];

type ProductWithVariations = Prisma.ProductGetPayload<{
  include: {
    variations: true;
  };
}>;

type PreparedFlashSaleItem = Prisma.FlashSaleItemCreateWithoutCampaignInput;

export class FlashSaleOperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export class FlashSalesService {
  constructor(
    private readonly prisma: PrismaDb,
    private readonly wooCommerce: WooCommerceClient,
  ) {}

  async listCampaigns(input: ListFlashSaleCampaignsInput) {
    const page = Math.max(input.page, 1);
    const limit = Math.min(Math.max(input.limit, 1), 100);
    const where: Prisma.FlashSaleCampaignWhereInput = {};

    if (input.status) {
      where.status = input.status;
    }

    const [items, total] = await Promise.all([
      this.prisma.flashSaleCampaign.findMany({
        where,
        include: {
          items: {
            orderBy: [{ createdAt: 'asc' }],
          },
        },
        orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.flashSaleCampaign.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCampaign(id: string) {
    return this.prisma.flashSaleCampaign.findUnique({
      where: { id },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
  }

  async getPublicActiveFlashSales() {
    const now = new Date();
    const campaigns = await this.prisma.flashSaleCampaign.findMany({
      where: {
        status: CAMPAIGN_STATUSES.active,
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
      include: {
        items: {
          where: {
            applyStatus: APPLY_STATUSES.applied,
          },
          orderBy: [{ createdAt: 'asc' }],
        },
      },
      orderBy: [{ endsAt: 'asc' }, { startsAt: 'asc' }],
    });

    const campaignsWithItems = campaigns.filter((campaign) => campaign.items.length > 0);
    const soldQuantityByCampaignItem = await this.readSoldQuantityByCampaignItem(campaignsWithItems);

    return {
      serverTime: now.toISOString(),
      campaigns: campaignsWithItems.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        items: campaign.items.map((item) => {
          const soldQuantity = soldQuantityByCampaignItem.get(item.id) ?? 0;
          const campaignStockQuantity = item.campaignStockQuantity;
          const remainingQuantity = campaignStockQuantity === null ? null : Math.max(campaignStockQuantity - soldQuantity, 0);

          return {
            id: item.id,
            targetType: item.targetType,
            targetKey: item.targetKey,
            wooProductId: item.wooProductId,
            wooVariationId: item.wooVariationId,
            productName: item.productName,
            variationName: item.variationName,
            sku: item.sku,
            imageUrl: item.imageUrl,
            regularPrice: moneyToPayload(item.regularPrice),
            flashSalePrice: moneyToPayload(item.flashSalePrice),
            campaignStockQuantity,
            purchaseLimit: item.purchaseLimit,
            soldQuantity,
            remainingQuantity,
            isSoldOut: remainingQuantity !== null && remainingQuantity <= 0,
          };
        }),
      })),
    };
  }

  async createCampaign(input: CreateFlashSaleCampaignInput) {
    this.validateCampaignInput(input);
    const preparedItems = await this.prepareItems(input.items);

    return this.prisma.flashSaleCampaign.create({
      data: {
        name: input.name.trim(),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        createdById: input.createdById ?? null,
        createdByName: input.createdByName ?? null,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
  }

  async publishCampaign(id: string) {
    const campaign = await this.requireCampaign(id);
    const now = new Date();

    if (campaign.status === CAMPAIGN_STATUSES.canceled || campaign.status === CAMPAIGN_STATUSES.ended) {
      throw new FlashSaleOperationError('Chiến dịch đã kết thúc hoặc đã hủy, không thể publish lại.', 409);
    }

    if (campaign.endsAt <= now) {
      throw new FlashSaleOperationError('Không thể publish chiến dịch đã quá thời gian kết thúc.', 400);
    }

    const nextStatus = campaign.startsAt <= now ? CAMPAIGN_STATUSES.active : CAMPAIGN_STATUSES.scheduled;
    const publishedCampaign = await this.prisma.flashSaleCampaign.update({
      where: { id },
      data: {
        status: nextStatus,
        publishedAt: campaign.publishedAt ?? now,
      },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });

    await this.applyCampaignSchedule(publishedCampaign);

    return this.prisma.flashSaleCampaign.update({
      where: { id },
      data: {
        lastAppliedAt: now,
      },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
  }

  async cancelCampaign(id: string) {
    const campaign = await this.requireCampaign(id);

    if (campaign.status === CAMPAIGN_STATUSES.canceled) {
      return campaign;
    }

    if (campaign.status === CAMPAIGN_STATUSES.ended) {
      throw new FlashSaleOperationError('Chiến dịch đã kết thúc, không thể hủy.', 409);
    }

    if (campaign.status !== CAMPAIGN_STATUSES.draft || campaign.items.some((item) => item.applyStatus === APPLY_STATUSES.applied)) {
      await this.rollbackCampaignSchedule(campaign);
    }

    return this.prisma.flashSaleCampaign.update({
      where: { id },
      data: {
        status: CAMPAIGN_STATUSES.canceled,
        canceledAt: new Date(),
      },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
  }

  async syncCampaign(id: string) {
    const campaign = await this.requireCampaign(id);

    if (campaign.status === CAMPAIGN_STATUSES.draft) {
      throw new FlashSaleOperationError('Hãy publish chiến dịch trước khi đồng bộ WooCommerce.', 409);
    }

    if (campaign.status === CAMPAIGN_STATUSES.canceled || campaign.status === CAMPAIGN_STATUSES.ended) {
      return campaign;
    }

    const now = new Date();

    if (campaign.endsAt <= now) {
      await this.expireCampaign(campaign);
    } else {
      await this.applyCampaignSchedule(campaign);
      await this.prisma.flashSaleCampaign.update({
        where: { id: campaign.id },
        data: {
          status: campaign.startsAt <= now ? CAMPAIGN_STATUSES.active : CAMPAIGN_STATUSES.scheduled,
          lastAppliedAt: now,
        },
      });
    }

    return this.requireCampaign(id);
  }

  async syncDueCampaigns() {
    const now = new Date();
    const campaigns = await this.prisma.flashSaleCampaign.findMany({
      where: {
        status: { in: OPEN_CAMPAIGN_STATUSES },
      },
      include: {
        items: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });

    for (const campaign of campaigns) {
      try {
        if (campaign.endsAt <= now) {
          await this.expireCampaign(campaign);
        } else if (campaign.startsAt <= now && campaign.status !== CAMPAIGN_STATUSES.active) {
          await this.prisma.flashSaleCampaign.update({
            where: { id: campaign.id },
            data: { status: CAMPAIGN_STATUSES.active },
          });
        }
      } catch {
        // Route handlers and the scheduler caller log errors with request/app context.
      }
    }
  }

  private async readSoldQuantityByCampaignItem(campaigns: CampaignWithItems[]) {
    const soldQuantityByItemId = new Map<string, number>();

    for (const campaign of campaigns) {
      const wooProductIds = [...new Set(campaign.items.map((item) => item.wooProductId))];
      if (!wooProductIds.length) {
        continue;
      }

      const orderItems = await this.prisma.orderItem.findMany({
        where: {
          productId: { in: wooProductIds },
          order: {
            status: { in: FLASH_SALE_QUOTA_ORDER_STATUSES },
            dateCreated: {
              gte: campaign.startsAt,
              lt: campaign.endsAt,
            },
          },
        },
        select: {
          productId: true,
          variationId: true,
          quantity: true,
        },
      });

      for (const campaignItem of campaign.items) {
        const soldQuantity = orderItems.reduce((total, orderItem) => {
          if (campaignItem.wooVariationId) {
            return orderItem.variationId === campaignItem.wooVariationId ? total + orderItem.quantity : total;
          }

          const isMatchingProduct = orderItem.productId === campaignItem.wooProductId && (!orderItem.variationId || orderItem.variationId === 0);
          return isMatchingProduct ? total + orderItem.quantity : total;
        }, 0);

        soldQuantityByItemId.set(campaignItem.id, soldQuantity);
      }
    }

    return soldQuantityByItemId;
  }

  private validateCampaignInput(input: CreateFlashSaleCampaignInput) {
    if (!input.name.trim()) {
      throw new FlashSaleOperationError('Tên chiến dịch không được để trống.', 400);
    }

    if (!isValidDate(input.startsAt) || !isValidDate(input.endsAt)) {
      throw new FlashSaleOperationError('Thời gian bắt đầu/kết thúc không hợp lệ.', 400);
    }

    if (input.endsAt <= input.startsAt) {
      throw new FlashSaleOperationError('Thời gian kết thúc phải sau thời gian bắt đầu.', 400);
    }

    if (!input.items.length) {
      throw new FlashSaleOperationError('Chiến dịch cần ít nhất một sản phẩm.', 400);
    }

    if (input.items.length > MAX_ITEMS_PER_CAMPAIGN) {
      throw new FlashSaleOperationError(`Mỗi chiến dịch chỉ nên có tối đa ${MAX_ITEMS_PER_CAMPAIGN} sản phẩm.`, 400);
    }
  }

  private async prepareItems(items: FlashSaleItemInput[]): Promise<PreparedFlashSaleItem[]> {
    const preparedItems: PreparedFlashSaleItem[] = [];
    const seenTargetKeys = new Set<string>();

    for (const item of items) {
      const preparedItem = await this.prepareItem(item);

      if (seenTargetKeys.has(preparedItem.targetKey)) {
        throw new FlashSaleOperationError('Một sản phẩm/biến thể bị chọn lặp trong cùng chiến dịch.', 400);
      }

      seenTargetKeys.add(preparedItem.targetKey);
      preparedItems.push(preparedItem);
    }

    return preparedItems;
  }

  private async prepareItem(item: FlashSaleItemInput): Promise<PreparedFlashSaleItem> {
    if (!Number.isInteger(item.wooProductId) || item.wooProductId <= 0) {
      throw new FlashSaleOperationError('WooCommerce product id không hợp lệ.', 400);
    }

    const flashSalePrice = normalizeMoneyInput(item.flashSalePrice);
    if (!flashSalePrice) {
      throw new FlashSaleOperationError('Giá Flash Sale phải lớn hơn 0.', 400);
    }

    const product = await this.prisma.product.findUnique({
      where: { wooProductId: item.wooProductId },
      include: {
        variations: {
          orderBy: [{ sku: 'asc' }, { wooVariationId: 'asc' }],
        },
      },
    });

    if (!product) {
      throw new FlashSaleOperationError('Sản phẩm chưa có trong DB. Hãy đồng bộ sản phẩm từ WooCommerce trước.', 404);
    }

    const wooVariationId = normalizeOptionalPositiveInt(item.wooVariationId);
    const variation = (wooVariationId ? product.variations.find((candidate) => candidate.wooVariationId === wooVariationId) : null) ?? null;

    if (wooVariationId && !variation) {
      throw new FlashSaleOperationError('Biến thể chưa có trong DB. Hãy đồng bộ biến thể sản phẩm trước.', 404);
    }

    if (!variation && product.type === 'variable') {
      throw new FlashSaleOperationError('Sản phẩm biến thể cần chọn từng biến thể để chạy Flash Sale.', 400);
    }

    const targetKey = buildTargetKey(product.wooProductId, variation?.wooVariationId ?? null);
    await this.ensureNoOpenCampaignConflict(targetKey);

    const source = variation ?? product;
    const comparePrice = moneyToNumber(source.price ?? source.regularPrice);

    if (comparePrice !== null && Number(flashSalePrice) >= comparePrice) {
      throw new FlashSaleOperationError('Giá Flash Sale phải nhỏ hơn giá hiện tại đang bán của sản phẩm.', 400);
    }

    const campaignStockQuantity = normalizeOptionalPositiveInt(item.campaignStockQuantity);
    if (!campaignStockQuantity) {
      throw new FlashSaleOperationError('Tồn kho Flash Sale phải là số nguyên lớn hơn 0.', 400);
    }

    if (source.stockQuantity !== null && campaignStockQuantity > source.stockQuantity) {
      throw new FlashSaleOperationError('Tồn kho Flash Sale không được lớn hơn tồn kho hiện tại của sản phẩm.', 400);
    }

    const purchaseLimit = normalizeOptionalPositiveInt(item.purchaseLimit);
    if (hasOptionalValue(item.purchaseLimit) && !purchaseLimit) {
      throw new FlashSaleOperationError('Giới hạn mua phải là số nguyên lớn hơn 0.', 400);
    }

    if (purchaseLimit !== null && purchaseLimit > campaignStockQuantity) {
      throw new FlashSaleOperationError('Giới hạn mua không được lớn hơn tồn kho Flash Sale.', 400);
    }

    return {
      targetType: variation ? TARGET_TYPES.variation : TARGET_TYPES.product,
      targetKey,
      wooProductId: product.wooProductId,
      wooVariationId: variation?.wooVariationId ?? null,
      productName: product.name,
      variationName: variation ? formatVariationName(variation.attributes) : null,
      sku: source.sku,
      imageUrl: variation?.imageUrl ?? product.imageUrl,
      regularPrice: source.price ?? source.regularPrice,
      originalSalePrice: source.salePrice,
      originalDateOnSaleFrom: source.dateOnSaleFrom,
      originalDateOnSaleTo: source.dateOnSaleTo,
      flashSalePrice,
      campaignStockQuantity,
      purchaseLimit,
      rawSnapshot: buildRawSnapshot(product, variation) as Prisma.InputJsonValue,
    };
  }

  private async ensureNoOpenCampaignConflict(targetKey: string) {
    const existingItem = await this.prisma.flashSaleItem.findFirst({
      where: {
        targetKey,
        campaign: {
          status: { in: OPEN_CAMPAIGN_STATUSES },
        },
      },
      include: {
        campaign: true,
      },
    });

    if (existingItem) {
      throw new FlashSaleOperationError(`Sản phẩm đã nằm trong chiến dịch "${existingItem.campaign.name}" đang mở.`, 409);
    }
  }

  private async requireCampaign(id: string): Promise<CampaignWithItems> {
    const campaign = await this.getCampaign(id);

    if (!campaign) {
      throw new FlashSaleOperationError('Không tìm thấy chiến dịch Flash Sale.', 404);
    }

    return campaign;
  }

  private async applyCampaignSchedule(campaign: CampaignWithItems) {
    const results = await Promise.all(campaign.items.map((item) => this.applyItemSchedule(campaign, item)));
    const failedCount = results.filter((result) => !result).length;

    if (failedCount > 0) {
      throw new FlashSaleOperationError(`${failedCount} sản phẩm không đồng bộ được sang WooCommerce.`, 502);
    }
  }

  private async applyItemSchedule(campaign: CampaignWithItems, item: FlashSaleItem) {
    try {
      const payload: WooProductUpdatePayload = {
        sale_price: moneyToPayload(item.flashSalePrice) ?? '',
        date_on_sale_from_gmt: toWooGmtDate(campaign.startsAt),
        date_on_sale_to_gmt: toWooGmtDate(campaign.endsAt),
      };

      if (item.wooVariationId) {
        const updatedVariation = await this.wooCommerce.updateProductVariation(item.wooProductId, item.wooVariationId, payload);
        const product = await this.prisma.product.findUnique({ where: { wooProductId: item.wooProductId }, select: { id: true } });

        if (product) {
          await upsertWooProductVariation(this.prisma, product.id, item.wooProductId, updatedVariation);
        }
      } else {
        const updatedProduct = await this.wooCommerce.updateProduct(item.wooProductId, payload);
        await upsertWooProduct(this.prisma, updatedProduct);
      }

      await this.prisma.flashSaleItem.update({
        where: { id: item.id },
        data: {
          applyStatus: APPLY_STATUSES.applied,
          applyMessage: null,
          appliedAt: new Date(),
          lastSyncedAt: new Date(),
        },
      });

      return true;
    } catch (error) {
      await this.prisma.flashSaleItem.update({
        where: { id: item.id },
        data: {
          applyStatus: APPLY_STATUSES.failed,
          applyMessage: readErrorMessage(error),
          lastSyncedAt: new Date(),
        },
      });

      return false;
    }
  }

  private async expireCampaign(campaign: CampaignWithItems) {
    await this.rollbackCampaignSchedule(campaign);
    await this.prisma.flashSaleCampaign.update({
      where: { id: campaign.id },
      data: {
        status: CAMPAIGN_STATUSES.ended,
        lastExpiredAt: new Date(),
      },
    });
  }

  private async rollbackCampaignSchedule(campaign: CampaignWithItems) {
    const appliedItems = campaign.items.filter((item) => item.applyStatus === APPLY_STATUSES.applied);
    const results = await Promise.all(appliedItems.map((item) => this.rollbackItemSchedule(item)));
    const failedCount = results.filter((result) => !result).length;

    if (failedCount > 0) {
      throw new FlashSaleOperationError(`${failedCount} sản phẩm không rollback được trên WooCommerce.`, 502);
    }
  }

  private async rollbackItemSchedule(item: FlashSaleItem) {
    try {
      const payload: WooProductUpdatePayload = {
        sale_price: moneyToPayload(item.originalSalePrice) ?? '',
        date_on_sale_from_gmt: item.originalDateOnSaleFrom ? toWooGmtDate(item.originalDateOnSaleFrom) : null,
        date_on_sale_to_gmt: item.originalDateOnSaleTo ? toWooGmtDate(item.originalDateOnSaleTo) : null,
      };

      if (item.wooVariationId) {
        const updatedVariation = await this.wooCommerce.updateProductVariation(item.wooProductId, item.wooVariationId, payload);
        const product = await this.prisma.product.findUnique({ where: { wooProductId: item.wooProductId }, select: { id: true } });

        if (product) {
          await upsertWooProductVariation(this.prisma, product.id, item.wooProductId, updatedVariation);
        }
      } else {
        const updatedProduct = await this.wooCommerce.updateProduct(item.wooProductId, payload);
        await upsertWooProduct(this.prisma, updatedProduct);
      }

      await this.prisma.flashSaleItem.update({
        where: { id: item.id },
        data: {
          applyStatus: APPLY_STATUSES.reverted,
          applyMessage: null,
          revertedAt: new Date(),
          lastSyncedAt: new Date(),
        },
      });

      return true;
    } catch (error) {
      await this.prisma.flashSaleItem.update({
        where: { id: item.id },
        data: {
          applyStatus: APPLY_STATUSES.rollbackFailed,
          applyMessage: readErrorMessage(error),
          lastSyncedAt: new Date(),
        },
      });

      return false;
    }
  }
}

function normalizeMoneyInput(value: unknown) {
  const numericValue = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, '').trim());

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return null;
  }

  return numericValue.toFixed(0);
}

function normalizeOptionalPositiveInt(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(value);
  return Number.isInteger(numericValue) && numericValue > 0 ? numericValue : null;
}

function hasOptionalValue(value: unknown) {
  return value !== null && value !== undefined && value !== '';
}

function moneyToPayload(value: Prisma.Decimal | string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(value.toString());
  return Number.isFinite(numericValue) ? numericValue.toFixed(0) : null;
}

function moneyToNumber(value: Prisma.Decimal | string | number | null | undefined) {
  const payload = moneyToPayload(value);
  return payload === null ? null : Number(payload);
}

function toWooGmtDate(value: Date) {
  return value.toISOString().replace(/\.\d{3}Z$/, '');
}

function buildTargetKey(wooProductId: number, wooVariationId: number | null) {
  return wooVariationId ? `variation:${wooProductId}:${wooVariationId}` : `product:${wooProductId}`;
}

function formatVariationName(attributes: Prisma.JsonValue) {
  const items = Array.isArray(attributes) ? attributes : [];
  const labels = items
    .map((attribute) => {
      if (!attribute || typeof attribute !== 'object' || Array.isArray(attribute)) {
        return null;
      }

      const record = attribute as Record<string, unknown>;
      const label = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : 'Phân loại';
      const option = typeof record.option === 'string' && record.option.trim() ? record.option.trim() : null;
      return option ? `${label}: ${option}` : label;
    })
    .filter((value): value is string => Boolean(value));

  return labels.length ? labels.join(' / ') : 'Biến thể';
}

function buildRawSnapshot(product: ProductWithVariations, variation: ProductWithVariations['variations'][number] | null) {
  return {
    product: product.raw,
    variation: variation?.raw ?? null,
  };
}

function isValidDate(value: Date) {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function readErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown WooCommerce sync error';
}
