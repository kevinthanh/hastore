import { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { deriveStockStatus, formatVariationName, getEffectivePrice, moneyToNumber } from '../products/product-pricing.js';

export const ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'completed', 'cancelled', 'returned'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// Trạng thái đích hợp lệ từ mỗi trạng thái hiện tại.
const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'shipping', 'completed', 'cancelled'],
  confirmed: ['pending', 'shipping', 'completed', 'cancelled'],
  shipping: ['completed', 'cancelled', 'returned'],
  completed: ['returned'],
  cancelled: [],
  returned: [],
};
// Đơn ở các trạng thái này đã trả hàng về kho.
const STOCK_RELEASED_STATUSES = new Set<string>(['cancelled', 'returned']);
const REVENUE_STATUSES = new Set<string>(['pending', 'confirmed', 'shipping', 'completed']);
const DELIVERY_METHODS = new Set(['carrier', 'external', 'store_pickup', 'deliver_later']);
const ORDER_CHANNELS = new Set(['manual', 'web', 'facebook', 'zalo', 'tiktok', 'shopee', 'other']);
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;
const ORDER_NUMBER_PREFIX = 'HS';
const ORDER_COUNTER_KEY = 'order_number';
const MAX_ITEMS_PER_ORDER = 100;
const MAX_NOTE_LENGTH = 1000;

const ORDER_DETAIL_INCLUDE = {
  histories: {
    orderBy: { createdAt: 'desc' },
    take: 50,
  },
  items: {
    orderBy: { createdAt: 'asc' },
  },
  notes: {
    orderBy: { createdAt: 'desc' },
    take: 50,
  },
} satisfies Prisma.OrderInclude;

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

export type OrderItemInput = {
  productId?: string;
  variationId?: string;
  name?: string;
  sku?: string;
  quantity: number;
  unitPrice?: number;
};

export type OrderCustomerInput = {
  customerName?: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  shippingAddress?: string | null;
  customerNote?: string | null;
  paymentMethod?: string | null;
  shippingFee?: number;
  discount?: number;
  channel?: string;
  deliveryMethod?: string;
  expectedDeliveryAt?: Date | null;
  paidAmount?: number;
  tags?: string[];
};

export type CreateOrderInput = OrderCustomerInput & {
  customerName: string;
  status?: string;
  items: OrderItemInput[];
};

export type UpdateOrderInput = OrderCustomerInput & {
  items?: OrderItemInput[];
};

type PreparedOrderItem = {
  productId: string | null;
  variationId: string | null;
  name: string;
  variationName: string | null;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
};

export class OrderOperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export class OrdersService {
  constructor(private readonly prisma: PrismaDb) {}

  async listOrders(input: ListOrdersInput) {
    const where = buildOrderWhere(input);
    const skip = (input.page - 1) * input.limit;

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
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

  async getOrder(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: ORDER_DETAIL_INCLUDE,
    });
  }

  async createOrder(input: CreateOrderInput, actor: OrderActor = {}) {
    const customerName = input.customerName.trim();
    const status = input.status ?? 'pending';

    if (!customerName) {
      throw new OrderOperationError('Tên khách hàng không được để trống.', 400);
    }

    if (!isOrderStatus(status) || STOCK_RELEASED_STATUSES.has(status)) {
      throw new OrderOperationError('Trạng thái đơn hàng khi tạo không hợp lệ.', 400);
    }

    validateItemCount(input.items);
    const shippingFee = normalizeMoneyAmount(input.shippingFee, 'Phí vận chuyển');
    const discount = normalizeMoneyAmount(input.discount, 'Giảm giá');
    const paidAmount = normalizeMoneyAmount(input.paidAmount, 'Số tiền khách đã trả');
    const extras = normalizeOrderExtras(input);

    const order = await this.prisma.$transaction(async (tx) => {
      const items = await prepareOrderItems(tx, input.items);
      await reserveStock(tx, items);

      const subtotal = sumItems(items);
      const total = calculateTotal(subtotal, shippingFee, discount);
      ensurePaidWithinTotal(paidAmount, total);
      const number = await nextOrderNumber(tx);

      return tx.order.create({
        data: {
          ...extras,
          number,
          status,
          subtotal,
          shippingFee,
          discount,
          paidAmount,
          total,
          customerName,
          customerPhone: input.customerPhone ?? null,
          customerEmail: input.customerEmail ?? null,
          shippingAddress: input.shippingAddress ?? null,
          customerNote: input.customerNote ?? null,
          paymentMethod: input.paymentMethod ?? null,
          createdById: actor.userId,
          createdByName: actor.userName,
          items: {
            create: items,
          },
          histories: {
            create: {
              action: 'create_order',
              toStatus: status,
              message: `Tạo đơn ${number}`,
              createdById: actor.userId,
              createdByName: actor.userName,
            },
          },
        },
        include: ORDER_DETAIL_INCLUDE,
      });
    });

    return order;
  }

  async updateOrder(id: string, input: UpdateOrderInput, actor: OrderActor = {}) {
    const currentOrder = await this.requireOrder(id);

    if (STOCK_RELEASED_STATUSES.has(currentOrder.status) || currentOrder.status === 'completed') {
      throw new OrderOperationError('Đơn hàng đã khóa nên không thể chỉnh sửa.', 409);
    }

    if (input.items && !['pending', 'confirmed'].includes(currentOrder.status)) {
      throw new OrderOperationError('Chỉ sửa được sản phẩm khi đơn đang chờ xác nhận hoặc đã xác nhận.', 409);
    }

    if (input.customerName !== undefined && !input.customerName.trim()) {
      throw new OrderOperationError('Tên khách hàng không được để trống.', 400);
    }

    const shippingFee =
      input.shippingFee === undefined ? Number(currentOrder.shippingFee) : normalizeMoneyAmount(input.shippingFee, 'Phí vận chuyển');
    const discount = input.discount === undefined ? Number(currentOrder.discount) : normalizeMoneyAmount(input.discount, 'Giảm giá');
    const paidAmount =
      input.paidAmount === undefined ? Number(currentOrder.paidAmount) : normalizeMoneyAmount(input.paidAmount, 'Số tiền khách đã trả');
    const extras = normalizeOrderExtras(input);

    await this.prisma.$transaction(async (tx) => {
      let subtotal = Number(currentOrder.subtotal);

      if (input.items) {
        validateItemCount(input.items);
        await releaseStock(tx, currentOrder.items);
        await tx.orderItem.deleteMany({ where: { orderId: id } });

        const items = await prepareOrderItems(tx, input.items);
        await reserveStock(tx, items);
        await tx.orderItem.createMany({
          data: items.map((item) => ({ ...item, orderId: id })),
        });
        subtotal = sumItems(items);
      }

      const total = calculateTotal(subtotal, shippingFee, discount);
      ensurePaidWithinTotal(paidAmount, total);

      await tx.order.update({
        where: { id },
        data: {
          ...extras,
          customerName: input.customerName?.trim(),
          customerPhone: input.customerPhone,
          customerEmail: input.customerEmail,
          shippingAddress: input.shippingAddress,
          customerNote: input.customerNote,
          paymentMethod: input.paymentMethod,
          subtotal,
          shippingFee,
          discount,
          paidAmount,
          total,
        },
      });

      await tx.orderHistory.create({
        data: {
          orderId: id,
          action: 'update_order',
          message: input.items ? 'Cập nhật thông tin và sản phẩm của đơn' : 'Cập nhật thông tin đơn',
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      });
    });

    return this.getOrder(id);
  }

  async updateOrderStatus(id: string, status: string, actor: OrderActor = {}) {
    if (!isOrderStatus(status)) {
      throw new OrderOperationError('Trạng thái đơn hàng không hợp lệ.', 400);
    }

    const currentOrder = await this.requireOrder(id);

    if (currentOrder.status === status) {
      return this.getOrder(id);
    }

    const allowedStatuses = isOrderStatus(currentOrder.status) ? ORDER_STATUS_TRANSITIONS[currentOrder.status] : [];

    if (!allowedStatuses.includes(status)) {
      throw new OrderOperationError(`Không thể chuyển đơn từ ${currentOrder.status} sang ${status}.`, 409);
    }

    await this.prisma.$transaction(async (tx) => {
      if (STOCK_RELEASED_STATUSES.has(status)) {
        await releaseStock(tx, currentOrder.items);
      }

      await tx.order.update({
        where: { id },
        data: { status },
      });

      await tx.orderHistory.create({
        data: {
          orderId: id,
          action: status === 'cancelled' ? 'cancel_order' : 'update_status',
          fromStatus: currentOrder.status,
          toStatus: status,
          message: `Cập nhật trạng thái từ ${currentOrder.status} sang ${status}`,
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      });
    });

    return this.getOrder(id);
  }

  async cancelOrder(id: string, actor: OrderActor = {}) {
    return this.updateOrderStatus(id, 'cancelled', actor);
  }

  async addInternalNote(id: string, content: string, actor: OrderActor = {}) {
    const trimmedContent = content.trim();

    if (!trimmedContent) {
      throw new OrderOperationError('Nội dung ghi chú không được để trống.', 400);
    }

    if (trimmedContent.length > MAX_NOTE_LENGTH) {
      throw new OrderOperationError(`Ghi chú chỉ được tối đa ${MAX_NOTE_LENGTH} ký tự.`, 400);
    }

    await this.requireOrder(id);

    await this.prisma.$transaction([
      this.prisma.orderNote.create({
        data: {
          orderId: id,
          content: trimmedContent,
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      }),
      this.prisma.orderHistory.create({
        data: {
          orderId: id,
          action: 'add_note',
          message: trimmedContent,
          createdById: actor.userId,
          createdByName: actor.userName,
        },
      }),
    ]);

    return this.getOrder(id);
  }

  /** Gợi ý khách hàng từ các đơn cũ (chưa có bảng khách hàng riêng), lấy thông tin ở đơn gần nhất của mỗi khách. */
  async suggestCustomers(search: string, limit = 10) {
    const orders = await this.prisma.order.findMany({
      where: {
        OR: [
          { customerName: { contains: search, mode: 'insensitive' } },
          { customerPhone: { contains: search, mode: 'insensitive' } },
          { customerEmail: { contains: search, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { customerName: true, customerPhone: true, customerEmail: true, shippingAddress: true },
    });

    const customers = new Map<string, (typeof orders)[number]>();

    for (const order of orders) {
      const key = order.customerPhone || `${order.customerName.toLowerCase()}|${order.customerEmail ?? ''}`;

      if (!customers.has(key)) {
        customers.set(key, order);
      }

      if (customers.size >= limit) {
        break;
      }
    }

    return [...customers.values()];
  }

  async getOrderReport(input: OrderReportInput = {}) {
    const to = input.to ?? new Date();
    const from = input.from ?? addDays(to, -30);

    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: {
          gte: from,
          lte: to,
        },
      },
      include: { items: true },
      orderBy: { createdAt: 'asc' },
    });

    const byStatus = new Map<string, { count: number; total: number }>();
    const daily = new Map<string, { orderCount: number; revenue: number }>();
    const topProducts = new Map<string, { name: string; productId: string | null; quantity: number; total: number }>();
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

      const dateKey = toDateKey(order.createdAt);
      const dailyRow = daily.get(dateKey) ?? { orderCount: 0, revenue: 0 };
      dailyRow.orderCount += 1;

      if (REVENUE_STATUSES.has(order.status)) {
        dailyRow.revenue += orderTotal;
        revenue += orderTotal;
        revenueOrderCount += 1;

        for (const item of order.items) {
          const productKey = item.productId ?? item.name;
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

  private async requireOrder(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      throw new OrderOperationError('Không tìm thấy đơn hàng trong hệ thống.', 404);
    }

    return order;
  }
}

async function prepareOrderItems(tx: Prisma.TransactionClient, inputs: OrderItemInput[]): Promise<PreparedOrderItem[]> {
  const now = new Date();
  const items: PreparedOrderItem[] = [];

  for (const input of inputs) {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new OrderOperationError('Số lượng sản phẩm phải là số nguyên lớn hơn 0.', 400);
    }

    if (input.unitPrice !== undefined && (!Number.isFinite(input.unitPrice) || input.unitPrice < 0)) {
      throw new OrderOperationError('Đơn giá sản phẩm không hợp lệ.', 400);
    }

    if (!input.productId) {
      // Dòng tự nhập, không gắn với sản phẩm trong kho.
      const name = input.name?.trim();

      if (!name || input.unitPrice === undefined) {
        throw new OrderOperationError('Dòng hàng tự nhập cần có tên và đơn giá.', 400);
      }

      items.push(buildItem({ productId: null, variationId: null, name, variationName: null, sku: input.sku?.trim() || null }, input.quantity, input.unitPrice));
      continue;
    }

    const product = await tx.product.findUnique({
      where: { id: input.productId },
      include: { variations: true },
    });

    if (!product) {
      throw new OrderOperationError('Không tìm thấy sản phẩm trong hệ thống.', 404);
    }

    if (product.type === 'variable' && !input.variationId) {
      throw new OrderOperationError(`Sản phẩm "${product.name}" cần chọn biến thể.`, 400);
    }

    const variation = input.variationId ? product.variations.find((candidate) => candidate.id === input.variationId) : null;

    if (input.variationId && !variation) {
      throw new OrderOperationError(`Biến thể của "${product.name}" không tồn tại.`, 404);
    }

    const source = variation ?? product;
    const price = input.unitPrice ?? moneyToNumber(getEffectivePrice(source, now));

    if (price === null) {
      throw new OrderOperationError(`Sản phẩm "${product.name}" chưa có giá bán.`, 400);
    }

    items.push(
      buildItem(
        {
          productId: product.id,
          variationId: variation?.id ?? null,
          name: product.name,
          variationName: variation ? formatVariationName(variation.attributes) : null,
          sku: source.sku,
        },
        input.quantity,
        price,
      ),
    );
  }

  return items;
}

function buildItem(
  base: Pick<PreparedOrderItem, 'productId' | 'variationId' | 'name' | 'variationName' | 'sku'>,
  quantity: number,
  unitPrice: number,
): PreparedOrderItem {
  return {
    ...base,
    quantity,
    unitPrice,
    total: roundMoney(unitPrice * quantity),
  };
}

/** Trừ tồn kho cho các dòng hàng gắn sản phẩm có quản lý tồn. Báo lỗi khi không đủ hàng. */
async function reserveStock(tx: Prisma.TransactionClient, items: PreparedOrderItem[]) {
  for (const item of items) {
    if (item.variationId) {
      const variation = await tx.productVariation.findUnique({ where: { id: item.variationId } });

      if (!variation?.manageStock) {
        continue;
      }

      const result = await tx.productVariation.updateMany({
        where: { id: item.variationId, stockQuantity: { gte: item.quantity } },
        data: { stockQuantity: { decrement: item.quantity } },
      });

      if (result.count === 0) {
        throw new OrderOperationError(`Không đủ tồn kho cho "${item.name}${item.variationName ? ` - ${item.variationName}` : ''}".`, 409);
      }

      await syncVariationStockStatus(tx, item.variationId);
    } else if (item.productId) {
      const product = await tx.product.findUnique({ where: { id: item.productId } });

      if (!product?.manageStock) {
        continue;
      }

      const result = await tx.product.updateMany({
        where: { id: item.productId, stockQuantity: { gte: item.quantity } },
        data: { stockQuantity: { decrement: item.quantity } },
      });

      if (result.count === 0) {
        throw new OrderOperationError(`Không đủ tồn kho cho "${item.name}".`, 409);
      }

      await syncProductStockStatus(tx, item.productId);
    }
  }
}

/** Hoàn lại tồn kho của các dòng hàng (khi hủy, hoàn trả hoặc sửa đơn). */
async function releaseStock(
  tx: Prisma.TransactionClient,
  items: Array<{ productId: string | null; variationId: string | null; quantity: number }>,
) {
  for (const item of items) {
    if (item.variationId) {
      const result = await tx.productVariation.updateMany({
        where: { id: item.variationId, manageStock: true },
        data: { stockQuantity: { increment: item.quantity } },
      });

      if (result.count > 0) {
        await syncVariationStockStatus(tx, item.variationId);
      }
    } else if (item.productId) {
      const result = await tx.product.updateMany({
        where: { id: item.productId, manageStock: true },
        data: { stockQuantity: { increment: item.quantity } },
      });

      if (result.count > 0) {
        await syncProductStockStatus(tx, item.productId);
      }
    }
  }
}

async function syncVariationStockStatus(tx: Prisma.TransactionClient, id: string) {
  const variation = await tx.productVariation.findUnique({ where: { id } });

  if (variation) {
    await tx.productVariation.update({
      where: { id },
      data: { stockStatus: deriveStockStatus(variation.manageStock, variation.stockQuantity, variation.stockStatus) },
    });
  }
}

async function syncProductStockStatus(tx: Prisma.TransactionClient, id: string) {
  const product = await tx.product.findUnique({ where: { id } });

  if (product) {
    await tx.product.update({
      where: { id },
      data: { stockStatus: deriveStockStatus(product.manageStock, product.stockQuantity, product.stockStatus) },
    });
  }
}

async function nextOrderNumber(tx: Prisma.TransactionClient) {
  const counter = await tx.counter.upsert({
    where: { key: ORDER_COUNTER_KEY },
    create: { key: ORDER_COUNTER_KEY, value: 1 },
    update: { value: { increment: 1 } },
  });

  return `${ORDER_NUMBER_PREFIX}${String(counter.value).padStart(6, '0')}`;
}

/** Kiểm tra và chuẩn hóa các trường bổ sung. Trường không gửi lên (undefined) được giữ nguyên khi cập nhật. */
function normalizeOrderExtras(input: OrderCustomerInput) {
  if (input.channel !== undefined && !ORDER_CHANNELS.has(input.channel)) {
    throw new OrderOperationError('Nguồn đơn hàng không hợp lệ.', 400);
  }

  if (input.deliveryMethod !== undefined && !DELIVERY_METHODS.has(input.deliveryMethod)) {
    throw new OrderOperationError('Hình thức giao hàng không hợp lệ.', 400);
  }

  if (input.expectedDeliveryAt && Number.isNaN(input.expectedDeliveryAt.getTime())) {
    throw new OrderOperationError('Ngày hẹn giao không hợp lệ.', 400);
  }

  let tags: string[] | undefined;

  if (input.tags !== undefined) {
    tags = [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))];

    if (tags.length > MAX_TAGS || tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
      throw new OrderOperationError(`Tối đa ${MAX_TAGS} tag, mỗi tag không quá ${MAX_TAG_LENGTH} ký tự.`, 400);
    }
  }

  return {
    channel: input.channel,
    deliveryMethod: input.deliveryMethod,
    expectedDeliveryAt: input.expectedDeliveryAt,
    tags,
  };
}

function ensurePaidWithinTotal(paidAmount: number, total: number) {
  if (paidAmount > total) {
    throw new OrderOperationError('Số tiền khách đã trả không được lớn hơn tổng tiền đơn.', 400);
  }
}

function validateItemCount(items: OrderItemInput[]) {
  if (!items.length) {
    throw new OrderOperationError('Đơn hàng cần ít nhất một sản phẩm.', 400);
  }

  if (items.length > MAX_ITEMS_PER_ORDER) {
    throw new OrderOperationError(`Mỗi đơn chỉ được tối đa ${MAX_ITEMS_PER_ORDER} dòng hàng.`, 400);
  }
}

function normalizeMoneyAmount(value: number | undefined, label: string) {
  if (value === undefined) {
    return 0;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new OrderOperationError(`${label} không hợp lệ.`, 400);
  }

  return roundMoney(value);
}

function sumItems(items: PreparedOrderItem[]) {
  return roundMoney(items.reduce((total, item) => total + item.total, 0));
}

function calculateTotal(subtotal: number, shippingFee: number, discount: number) {
  return Math.max(roundMoney(subtotal + shippingFee - discount), 0);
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
      { customerEmail: { contains: input.search, mode: 'insensitive' } },
      { customerPhone: { contains: input.search, mode: 'insensitive' } },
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

// Theo giờ địa phương của máy chạy API để đơn sau 0h giờ VN không bị tính vào ngày hôm trước.
function toDateKey(value: Date) {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}
