import type { PrismaDb } from '../../database/prisma.js';
import { getEffectivePrice, type PricedStockItem } from '../products/product-pricing.js';

const REVENUE_STATUSES = new Set(['pending', 'confirmed', 'shipping', 'completed']);

type OverviewOrder = {
  createdAt: Date;
  status: string;
  total: unknown;
  items: Array<{
    productId: string | null;
    name: string;
    sku: string | null;
    quantity: number;
    total: unknown;
  }>;
};

type InventoryItem = PricedStockItem & {
  manageStock: boolean;
  stockQuantity: number | null;
  stockStatus: string;
};

type InventoryProduct = InventoryItem & {
  type: string;
  variations: InventoryItem[];
};

export class OverviewService {
  constructor(private readonly prisma: PrismaDb) {}

  async getOverview() {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrowStart = addDays(todayStart, 1);
    const sevenDaysAgo = addDays(todayStart, -6);
    const fourteenDaysAgo = addDays(todayStart, -13);

    const [todayOrders, waitingStatusRows, recentOrders, products] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          createdAt: {
            gte: todayStart,
            lt: tomorrowStart,
          },
        },
        include: { items: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: {
          status: {
            in: ['pending', 'confirmed', 'shipping', 'cancelled'],
          },
        },
      }),
      this.prisma.order.findMany({
        where: {
          createdAt: {
            gte: fourteenDaysAgo,
            lt: tomorrowStart,
          },
        },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.product.findMany({
        include: { variations: true },
      }),
    ]);

    const todayRevenue = todayOrders
      .filter((order) => REVENUE_STATUSES.has(order.status))
      .reduce((sum, order) => sum + Number(order.total), 0);
    const todayReturnOrders = todayOrders.filter((order) => order.status === 'returned').length;
    const todayCancelledOrders = todayOrders.filter((order) => order.status === 'cancelled').length;
    const topProducts = buildTopProducts(recentOrders.filter((order) => order.createdAt >= sevenDaysAgo));

    return {
      generatedAt: now.toISOString(),
      businessToday: {
        revenue: roundMoney(todayRevenue),
        newOrders: todayOrders.length,
        returnOrders: todayReturnOrders,
        cancelledOrders: todayCancelledOrders,
      },
      waitingOrders: buildWaitingOrders(waitingStatusRows),
      revenueSeries: buildRevenueSeries(recentOrders, fourteenDaysAgo, 14),
      topProducts,
      inventory: buildInventorySummary(products),
    };
  }
}

function buildWaitingOrders(rows: Array<{ status: string; _count: { _all: number } }>) {
  const counts = new Map(rows.map((row) => [row.status, row._count._all]));

  return [
    { key: 'pending', label: 'Chờ xác nhận', count: counts.get('pending') ?? 0 },
    { key: 'confirmed', label: 'Đã xác nhận', count: counts.get('confirmed') ?? 0 },
    { key: 'shipping', label: 'Đang giao', count: counts.get('shipping') ?? 0 },
    { key: 'cancelled', label: 'Đã hủy', count: counts.get('cancelled') ?? 0 },
  ];
}

function buildRevenueSeries(orders: OverviewOrder[], startDate: Date, days: number) {
  const rows = new Map<string, { date: string; orderCount: number; revenue: number }>();

  for (let index = 0; index < days; index += 1) {
    const date = addDays(startDate, index);
    const dateKey = toDateKey(date);
    rows.set(dateKey, {
      date: dateKey,
      orderCount: 0,
      revenue: 0,
    });
  }

  for (const order of orders) {
    const dateKey = toDateKey(order.createdAt);
    const row = rows.get(dateKey);

    if (!row) {
      continue;
    }

    row.orderCount += 1;

    if (REVENUE_STATUSES.has(order.status)) {
      row.revenue += Number(order.total);
    }
  }

  return [...rows.values()].map((row) => ({
    ...row,
    revenue: roundMoney(row.revenue),
  }));
}

function buildTopProducts(orders: OverviewOrder[]) {
  const rows = new Map<string, { name: string; sku: string | null; quantity: number; total: number }>();

  for (const order of orders) {
    if (!REVENUE_STATUSES.has(order.status)) {
      continue;
    }

    for (const item of order.items) {
      const key = String(item.productId ?? item.name);
      const row = rows.get(key) ?? {
        name: item.name,
        sku: item.sku,
        quantity: 0,
        total: 0,
      };

      row.quantity += item.quantity;
      row.total += Number(item.total);
      rows.set(key, row);
    }
  }

  return [...rows.values()]
    .sort((first, second) => second.quantity - first.quantity)
    .slice(0, 5)
    .map((row) => ({
      ...row,
      total: roundMoney(row.total),
    }));
}

function buildInventorySummary(products: InventoryProduct[]) {
  let totalStockQuantity = 0;
  let inventoryValue = 0;
  let lowStockCount = 0;

  // Sản phẩm có biến thể tính tồn kho theo từng biến thể.
  const items = products.flatMap((product) => (product.type === 'variable' && product.variations.length ? product.variations : [product]));

  for (const product of items) {
    const quantity = product.stockQuantity ?? 0;
    const price = Number(getEffectivePrice(product) ?? 0);

    if (product.manageStock) {
      totalStockQuantity += quantity;
      inventoryValue += quantity * price;

      if (quantity <= 5 || product.stockStatus === 'outofstock') {
        lowStockCount += 1;
      }
    } else if (product.stockStatus === 'outofstock') {
      lowStockCount += 1;
    }
  }

  return {
    lowStockCount,
    totalStockQuantity,
    inventoryValue: roundMoney(inventoryValue),
  };
}

function startOfDay(date: Date) {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function addDays(date: Date, days: number) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

// Theo giờ địa phương của máy chạy API, khớp với startOfDay (dùng setHours).
function toDateKey(value: Date) {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
