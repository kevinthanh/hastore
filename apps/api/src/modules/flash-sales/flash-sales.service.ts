import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { formatVariationName, getEffectivePrice, moneyToNumber, moneyToString as moneyToPayload } from '../products/product-pricing.js';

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
const FLASH_SALE_QUOTA_ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'completed'];

type FlashSaleItemInput = {
  productId: string;
  variationId?: string | null;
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
            product: { status: 'publish' },
          },
          include: { product: { select: { slug: true } } },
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
            productId: item.productId,
            variationId: item.variationId,
            productSlug: item.product.slug,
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

  /** Suất còn lại và giới hạn mua của các sản phẩm đang Flash Sale. Có phone thì đếm cả số khách đó đã mua. */
  async getRunningLimits(phone?: string) {
    const now = new Date();
    const campaigns = await this.prisma.flashSaleCampaign.findMany({
      where: { status: { in: OPEN_CAMPAIGN_STATUSES }, startsAt: { lte: now }, endsAt: { gt: now } },
      include: { items: { where: { applyStatus: APPLY_STATUSES.applied } } },
    });
    const sold = await this.readSoldQuantityByCampaignItem(campaigns);
    const bought = phone ? await this.readSoldQuantityByCampaignItem(campaigns, phone) : null;

    return campaigns.flatMap((campaign) =>
      campaign.items.map((item) => ({
        productId: item.productId,
        variationId: item.variationId,
        remaining:
          item.campaignStockQuantity === null
            ? null
            : Math.max(item.campaignStockQuantity - (sold.get(item.id) ?? 0), 0),
        purchaseLimit: item.purchaseLimit,
        bought: bought?.get(item.id) ?? 0,
      })),
    );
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
      throw new FlashSaleOperationError('Hãy publish chiến dịch trước khi áp dụng giá.', 409);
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

  private async readSoldQuantityByCampaignItem(campaigns: CampaignWithItems[], customerPhone?: string) {
    const soldQuantityByItemId = new Map<string, number>();

    for (const campaign of campaigns) {
      const productIds = [...new Set(campaign.items.map((item) => item.productId))];
      if (!productIds.length) {
        continue;
      }

      const orderItems = await this.prisma.orderItem.findMany({
        where: {
          productId: { in: productIds },
          order: {
            customerPhone,
            status: { in: FLASH_SALE_QUOTA_ORDER_STATUSES },
            createdAt: {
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
          if (campaignItem.variationId) {
            return orderItem.variationId === campaignItem.variationId ? total + orderItem.quantity : total;
          }

          const isMatchingProduct = orderItem.productId === campaignItem.productId && !orderItem.variationId;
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
    if (!item.productId) {
      throw new FlashSaleOperationError('Mã sản phẩm không hợp lệ.', 400);
    }

    const flashSalePrice = normalizeMoneyInput(item.flashSalePrice);
    if (!flashSalePrice) {
      throw new FlashSaleOperationError('Giá Flash Sale phải lớn hơn 0.', 400);
    }

    const product = await this.prisma.product.findUnique({
      where: { id: item.productId },
      include: {
        variations: true,
      },
    });

    if (!product) {
      throw new FlashSaleOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    const variationId = item.variationId || null;
    const variation = (variationId ? product.variations.find((candidate) => candidate.id === variationId) : null) ?? null;

    if (variationId && !variation) {
      throw new FlashSaleOperationError('Không tìm thấy biến thể của sản phẩm.', 404);
    }

    if (!variation && product.type === 'variable') {
      throw new FlashSaleOperationError('Sản phẩm biến thể cần chọn từng biến thể để chạy Flash Sale.', 400);
    }

    const targetKey = buildTargetKey(product.id, variation?.id ?? null);
    await this.ensureNoOpenCampaignConflict(targetKey);

    const source = variation ?? product;
    const comparePrice = moneyToNumber(getEffectivePrice(source));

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
      product: { connect: { id: product.id } },
      variation: variation ? { connect: { id: variation.id } } : undefined,
      productName: product.name,
      variationName: variation ? formatVariationName(variation.attributes) : null,
      sku: source.sku,
      imageUrl: variation?.imageUrl ?? product.imageUrl,
      regularPrice: getEffectivePrice(source),
      originalSalePrice: source.salePrice,
      originalDateOnSaleFrom: source.dateOnSaleFrom,
      originalDateOnSaleTo: source.dateOnSaleTo,
      flashSalePrice,
      campaignStockQuantity,
      purchaseLimit,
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
      throw new FlashSaleOperationError(`${failedCount} sản phẩm không áp dụng được giá Flash Sale.`, 502);
    }
  }

  private async applyItemSchedule(campaign: CampaignWithItems, item: FlashSaleItem) {
    try {
      await this.writeItemSalePrice(item, {
        salePrice: item.flashSalePrice,
        dateOnSaleFrom: campaign.startsAt,
        dateOnSaleTo: campaign.endsAt,
      });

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
      throw new FlashSaleOperationError(`${failedCount} sản phẩm không khôi phục được giá cũ.`, 502);
    }
  }

  private async rollbackItemSchedule(item: FlashSaleItem) {
    try {
      await this.writeItemSalePrice(item, {
        salePrice: item.originalSalePrice,
        dateOnSaleFrom: item.originalDateOnSaleFrom,
        dateOnSaleTo: item.originalDateOnSaleTo,
      });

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
  /** Ghi giá khuyến mãi và khung thời gian lên sản phẩm hoặc biến thể của item. */
  private async writeItemSalePrice(
    item: FlashSaleItem,
    data: { salePrice: Prisma.Decimal | null; dateOnSaleFrom: Date | null; dateOnSaleTo: Date | null },
  ) {
    if (item.variationId) {
      await this.prisma.productVariation.update({ where: { id: item.variationId }, data });
    } else {
      await this.prisma.product.update({ where: { id: item.productId }, data });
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

function buildTargetKey(productId: string, variationId: string | null) {
  return variationId ? `variation:${productId}:${variationId}` : `product:${productId}`;
}

function isValidDate(value: Date) {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function readErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown Flash Sale error';
}
