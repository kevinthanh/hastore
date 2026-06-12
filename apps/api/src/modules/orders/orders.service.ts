import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { WooCommerceClient } from '../woocommerce/woocommerce.client.js';
import type { WooOrder } from '../woocommerce/woocommerce.types.js';
import { upsertWooOrder } from './orders.repository.js';

const MANAGED_ORDER_STATUSES = new Set(['pending', 'on-hold', 'processing', 'completed', 'cancelled', 'failed']);
const LOCKED_ORDER_STATUSES = new Set(['cancelled', 'completed', 'refunded']);
const REVENUE_STATUSES = new Set(['pending', 'on-hold', 'processing', 'completed']);

// Lùi mốc modified_after để bù lệch đồng hồ giữa API server và WooCommerce.
const SYNC_WATERMARK_OVERLAP_MS = 10 * 60 * 1000;
// Chặn trên số trang khi sync tăng dần để không kéo vô hạn nếu mốc thời gian sai.
const MAX_INCREMENTAL_SYNC_PAGES = 10;
const UPSERT_CONCURRENCY = 5;

export type SyncOrdersInput = {
  page?: number;
  perPage?: number;
  status?: string;
  after?: string;
  before?: string;
};

export type ListOrdersInput = {
  page: number;
  limit: number;
  status?: string;
  search?: string;
};

export type OrderActor = {
  userId?: string;
  userName?: string;
};

export type OrderReportInput = {
  from?: Date;
  to?: Date;
};

export class OrderOperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export class OrdersService {
  constructor(
    private readonly prisma: PrismaDb,
    private readonly wooCommerce: WooCommerceClient,
  ) {}

  async syncOrders(input: SyncOrdersInput = {}) {
    // Chỉ sync tăng dần khi caller không chỉ định phạm vi cụ thể (page/status/after/before).
    const useIncremental =
      input.page === undefined && input.status === undefined && input.after === undefined && input.before === undefined;
    const modifiedAfter = useIncremental ? await this.getIncrementalWatermark() : undefined;

    const syncLog = await this.prisma.syncLog.create({
      data: {
        source: 'woocommerce',
        status: 'running',
      },
    });

    try {
      const orders = modifiedAfter
        ? await this.fetchModifiedOrders(modifiedAfter, input.perPage ?? 50)
        : await this.wooCommerce.listOrders({
            page: input.page,
            perPage: input.perPage,
            status: input.status,
            after: input.after,
            before: input.before,
          });

      const changedOrders = await this.filterChangedOrders(orders);
      await runWithConcurrency(changedOrders, UPSERT_CONCURRENCY, (order) => upsertWooOrder(this.prisma, order));

      await this.prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'success',
          fetchedCount: orders.length,
          savedCount: changedOrders.length,
          finishedAt: new Date(),
        },
      });

      return { fetchedCount: orders.length, savedCount: changedOrders.length };
    } catch (error) {
      await this.prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'failed',
          message: error instanceof Error ? error.message : 'Unknown sync error',
          finishedAt: new Date(),
        },
      });

      throw error;
    }
  }

  /** Mốc modified_after lấy theo startedAt của lần sync thành công gần nhất, lùi thêm khoảng bù. */
  private async getIncrementalWatermark(): Promise<string | undefined> {
    const lastSuccess = await this.prisma.syncLog.findFirst({
      where: { source: 'woocommerce', status: 'success' },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });

    if (!lastSuccess) {
      return undefined;
    }

    return toUtcIsoSeconds(new Date(lastSuccess.startedAt.getTime() - SYNC_WATERMARK_OVERLAP_MS));
  }

  private async fetchModifiedOrders(modifiedAfter: string, perPage: number): Promise<WooOrder[]> {
    const collected = new Map<number, WooOrder>();

    for (let page = 1; page <= MAX_INCREMENTAL_SYNC_PAGES; page += 1) {
      const batch = await this.wooCommerce.listOrders({ page, perPage, modifiedAfter });

      for (const order of batch) {
        collected.set(order.id, order);
      }

      if (batch.length < perPage) {
        break;
      }
    }

    return [...collected.values()];
  }

  /** Bỏ qua các đơn đã có trong DB với dateModified không đổi để không ghi lại vô ích. */
  private async filterChangedOrders(orders: WooOrder[]): Promise<WooOrder[]> {
    if (orders.length === 0) {
      return [];
    }

    const existingOrders = await this.prisma.order.findMany({
      where: { wooOrderId: { in: orders.map((order) => order.id) } },
      select: { wooOrderId: true, dateModified: true },
    });
    const existingModifiedAt = new Map(existingOrders.map((row) => [row.wooOrderId, row.dateModified?.getTime() ?? null]));

    return orders.filter((order) => {
      if (!existingModifiedAt.has(order.id)) {
        return true;
      }

      const incomingModifiedAt = order.date_modified ? new Date(order.date_modified).getTime() : null;
      return incomingModifiedAt === null || incomingModifiedAt !== existingModifiedAt.get(order.id);
    });
  }

  async listOrders(input: ListOrdersInput) {
    const where = buildOrderWhere(input);
    const skip = (input.page - 1) * input.limit;

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { dateCreated: 'desc' },
        skip,
        take: input.limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.ceil(total / input.limit),
      },
    };
  }

  async getOrderByWooId(wooOrderId: number) {
    return this.prisma.order.findUnique({
      where: { wooOrderId },
      include: {
        histories: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        items: true,
        notes: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });
  }

  async updateOrderStatus(wooOrderId: number, status: string, actor: OrderActor = {}) {
    if (!MANAGED_ORDER_STATUSES.has(status)) {
      throw new OrderOperationError('Trạng thái đơn hàng không hợp lệ.', 400);
    }

    const currentOrder = await this.prisma.order.findUnique({
      where: { wooOrderId },
      select: { id: true, status: true },
    });

    if (!currentOrder) {
      throw new OrderOperationError('Không tìm thấy đơn hàng trong hệ thống.', 404);
    }

    if (currentOrder.status === status) {
      return this.getOrderByWooId(wooOrderId);
    }

    if (LOCKED_ORDER_STATUSES.has(currentOrder.status)) {
      throw new OrderOperationError('Đơn hàng đã khóa trạng thái nên không thể cập nhật.', 409);
    }

    const updatedOrder = await this.wooCommerce.updateOrder(wooOrderId, {
      status,
    });

    await upsertWooOrder(this.prisma, updatedOrder);
    await this.recordHistory(currentOrder.id, {
      action: status === 'cancelled' ? 'cancel_order' : 'update_status',
      actor,
      fromStatus: currentOrder.status,
      message: `Cập nhật trạng thái từ ${currentOrder.status} sang ${status}`,
      toStatus: status,
    });

    return this.getOrderByWooId(wooOrderId);
  }

  async cancelOrder(wooOrderId: number, actor: OrderActor = {}) {
    const currentOrder = await this.prisma.order.findUnique({
      where: { wooOrderId },
      select: { id: true, status: true },
    });

    if (!currentOrder) {
      throw new OrderOperationError('Không tìm thấy đơn hàng trong hệ thống.', 404);
    }

    if (currentOrder.status === 'cancelled') {
      return this.getOrderByWooId(wooOrderId);
    }

    if (['completed', 'refunded'].includes(currentOrder.status)) {
      throw new OrderOperationError('Đơn hàng đã hoàn thành hoặc hoàn tiền nên không thể hủy.', 409);
    }

    return this.updateOrderStatus(wooOrderId, 'cancelled', actor);
  }

  async addInternalNote(wooOrderId: number, content: string, actor: OrderActor = {}) {
    const trimmedContent = content.trim();

    if (!trimmedContent) {
      throw new OrderOperationError('Nội dung ghi chú không được để trống.', 400);
    }

    if (trimmedContent.length > 1000) {
      throw new OrderOperationError('Ghi chú chỉ được tối đa 1000 ký tự.', 400);
    }

    const order = await this.prisma.order.findUnique({
      where: { wooOrderId },
      select: { id: true },
    });

    if (!order) {
      throw new OrderOperationError('Không tìm thấy đơn hàng trong hệ thống.', 404);
    }

    await this.prisma.$transaction([
      this.prisma.orderNote.create({
        data: {
          orderId: order.id,
          content: trimmedContent,
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      }),
      this.prisma.orderHistory.create({
        data: {
          orderId: order.id,
          action: 'add_note',
          message: trimmedContent,
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      }),
    ]);

    return this.getOrderByWooId(wooOrderId);
  }

  async getOrderReport(input: OrderReportInput = {}) {
    const to = input.to ?? new Date();
    const from = input.from ?? addDays(to, -30);

    const orders = await this.prisma.order.findMany({
      where: {
        dateCreated: {
          gte: from,
          lte: to,
        },
      },
      include: { items: true },
      orderBy: { dateCreated: 'asc' },
    });

    const byStatus = new Map<string, { count: number; total: number }>();
    const daily = new Map<string, { orderCount: number; revenue: number }>();
    const topProducts = new Map<string, { name: string; productId: number | null; quantity: number; total: number }>();
    let revenue = 0;
    let revenueOrderCount = 0;
    let cancelledCount = 0;

    for (const order of orders) {
      const orderTotal = Number(order.total);
      const statusRow = byStatus.get(order.status) ?? { count: 0, total: 0 };
      statusRow.count += 1;
      statusRow.total += orderTotal;
      byStatus.set(order.status, statusRow);

      if (order.status === 'cancelled') {
        cancelledCount += 1;
      }

      const isRevenueOrder = REVENUE_STATUSES.has(order.status);
      const dateKey = toDateKey(order.dateCreated);
      const dailyRow = daily.get(dateKey) ?? { orderCount: 0, revenue: 0 };
      dailyRow.orderCount += 1;

      if (isRevenueOrder) {
        dailyRow.revenue += orderTotal;
        revenue += orderTotal;
        revenueOrderCount += 1;

        for (const item of order.items) {
          const productKey = String(item.productId ?? item.name);
          const productRow = topProducts.get(productKey) ?? {
            name: item.name,
            productId: item.productId,
            quantity: 0,
            total: 0,
          };
          productRow.quantity += item.quantity;
          productRow.total += Number(item.total);
          topProducts.set(productKey, productRow);
        }
      }

      daily.set(dateKey, dailyRow);
    }

    return {
      range: {
        from: from.toISOString(),
        to: to.toISOString(),
      },
      summary: {
        averageOrderValue: revenueOrderCount > 0 ? roundMoney(revenue / revenueOrderCount) : 0,
        cancellationRate: orders.length > 0 ? roundRate(cancelledCount / orders.length) : 0,
        cancelledCount,
        orderCount: orders.length,
        revenue: roundMoney(revenue),
      },
      byStatus: [...byStatus.entries()].map(([status, row]) => ({
        status,
        count: row.count,
        total: roundMoney(row.total),
      })),
      daily: [...daily.entries()].map(([date, row]) => ({
        date,
        orderCount: row.orderCount,
        revenue: roundMoney(row.revenue),
      })),
      topProducts: [...topProducts.values()]
        .sort((first, second) => second.quantity - first.quantity)
        .slice(0, 10)
        .map((product) => ({
          ...product,
          total: roundMoney(product.total),
        })),
    };
  }

  private async recordHistory(
    orderId: string,
    input: {
      action: string;
      actor: OrderActor;
      fromStatus?: string;
      message?: string;
      toStatus?: string;
    },
  ) {
    await this.prisma.orderHistory.create({
      data: {
        orderId,
        action: input.action,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        message: input.message,
        createdById: input.actor.userId,
        createdByName: input.actor.userName,
      },
    });
  }
}

function buildOrderWhere(input: ListOrdersInput): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};

  if (input.status) {
    where.status = input.status;
  }

  if (input.search) {
    where.OR = [
      { number: { contains: input.search, mode: 'insensitive' } },
      { customerName: { contains: input.search, mode: 'insensitive' } },
      { billingEmail: { contains: input.search, mode: 'insensitive' } },
      { billingPhone: { contains: input.search, mode: 'insensitive' } },
    ];
  }

  return where;
}

function addDays(date: Date, days: number) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function roundRate(value: number) {
  return Math.round(value * 10000) / 100;
}

function toDateKey(value: Date | null) {
  return (value ?? new Date()).toISOString().slice(0, 10);
}

function toUtcIsoSeconds(date: Date) {
  return `${date.toISOString().slice(0, 19)}Z`;
}

async function runWithConcurrency<T>(items: T[], limit: number, task: (item: T) => Promise<unknown>): Promise<void> {
  let nextIndex = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      await task(items[currentIndex]);
    }
  });

  await Promise.all(workers);
}
