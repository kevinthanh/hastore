import type { PrismaDb } from '../../database/prisma.js';
import { FlashSalesService } from '../flash-sales/flash-sales.service.js';
import { OrderOperationError, OrdersService } from '../orders/orders.service.js';
import { formatVariationName, getEffectivePrice, moneyToNumber } from '../products/product-pricing.js';
import { readShippingSettings } from '../settings/shipping-fee.js';
import { VouchersService } from '../vouchers/vouchers.service.js';

const MAX_CART_LINES = 30;
const MAX_QUANTITY = 99;
const PAYMENT_METHODS = new Set(['cod', 'bank_transfer']);
const WEB_ACTOR_NAME = 'Khách đặt trên web';

export type CartLineInput = { productId: string; variationId: string | null; quantity: number };

export type CheckoutInput = {
  items: CartLineInput[];
  customerName: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: string;
  /** Tổng tiền khách đã thấy. Giá đổi giữa chừng thì từ chối để khách xem lại. */
  expectedTotal: number;
  customerId: string | null;
  voucherCode: string;
};

/** Đưa số điện thoại Việt Nam về dạng 0xxxxxxxxx. Trả về null nếu không hợp lệ. */
export function normalizeVietnamPhone(value: string) {
  const digits = value.replace(/[\s.\-()]/g, '').replace(/^\+?84/, '0');
  return /^0\d{9}$/.test(digits) ? digits : null;
}

/** Giỏ hàng, đặt hàng và tra cứu đơn cho khách không đăng nhập. Giá luôn do server tính. */
export class CheckoutService {
  private readonly orders: OrdersService;
  private readonly flashSales: FlashSalesService;
  private readonly vouchers: VouchersService;
  // Đơn web được tạo lần lượt để hai khách không cùng lấy một suất Flash Sale.
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaDb,
    private readonly defaultShippingFee: number | null,
  ) {
    this.orders = new OrdersService(prisma);
    this.flashSales = new FlashSalesService(prisma);
    this.vouchers = new VouchersService(prisma);
  }

  async quote(input: CartLineInput[], phone?: string, voucherCode?: string) {
    const items = mergeLines(input);
    const products = await this.prisma.product.findMany({
      where: { id: { in: items.map((item) => item.productId) }, status: 'publish' },
      include: { variations: { where: { status: 'publish' } } },
    });
    const now = new Date();
    const flashLimits = await this.flashSales.getRunningLimits(phone);

    const lines = items.map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      const variation = product?.variations.find((candidate) => candidate.id === item.variationId);
      const needsVariation = product?.type === 'variable';
      const source = needsVariation ? variation : item.variationId ? undefined : product;

      if (!product || !source) {
        return { ...item, ...unavailableLine() };
      }

      const unitPrice = moneyToNumber(getEffectivePrice(source, now));
      let error: string | null = null;

      if (unitPrice === null || source.stockStatus === 'outofstock') {
        error = 'Sản phẩm đã hết hàng.';
      } else if (source.manageStock && item.quantity > (source.stockQuantity ?? 0)) {
        error = 'Không đủ hàng, bạn hãy giảm số lượng.';
      }

      const flash = flashLimits.find(
        (limit) => limit.productId === item.productId && limit.variationId === item.variationId,
      );
      error ??= flash ? readFlashSaleError(flash, item.quantity) : null;

      return {
        ...item,
        slug: product.slug,
        name: product.name,
        variationName: variation ? formatVariationName(variation.attributes) : null,
        options: needsVariation
          ? product.variations.map((option) => ({
              id: option.id,
              name: formatVariationName(option.attributes),
              inStock: option.stockStatus !== 'outofstock' && (!option.manageStock || (option.stockQuantity ?? 0) > 0),
            }))
          : [],
        imageUrl: variation?.imageUrl ?? product.imageUrl,
        unitPrice,
        // Giá niêm yết, để trang thanh toán hiện phần khách được giảm.
        regularPrice: Math.max(moneyToNumber(source.regularPrice) ?? 0, unitPrice ?? 0),
        lineTotal: (unitPrice ?? 0) * item.quantity,
        error,
      };
    });

    const subtotal = lines.reduce((total, line) => total + (line.error ? 0 : line.lineTotal), 0);

    const applied = voucherCode ? await this.vouchers.apply(voucherCode, subtotal, phone) : null;
    const discount = applied?.discount ?? 0;
    const shipping = await readShippingSettings(this.prisma, this.defaultShippingFee);
    // Xét theo tiền hàng trước khi trừ voucher.
    const shippingFee = shipping.freeFrom !== null && subtotal >= shipping.freeFrom ? 0 : shipping.fee;

    return {
      items: lines,
      subtotal,
      discount,
      voucherCode: applied?.voucher?.code ?? null,
      voucherError: applied?.error ?? null,
      // null: cửa hàng chưa cấu hình phí, sẽ báo khi xác nhận đơn.
      shippingFee,
      total: subtotal - discount + (shippingFee ?? 0),
    };
  }

  createOrder(input: CheckoutInput) {
    const order = this.queue.then(() => this.placeOrder(input));
    this.queue = order.catch(() => undefined);
    return order;
  }

  private async placeOrder(input: CheckoutInput) {
    const customerName = input.customerName.trim();
    const phone = normalizeVietnamPhone(input.phone);
    const address = input.address.trim();
    const note = input.note.trim();

    if (!customerName || customerName.length > 100) {
      throw new OrderOperationError('Bạn hãy nhập họ tên (tối đa 100 ký tự).', 400);
    }

    if (!phone) {
      throw new OrderOperationError('Số điện thoại không hợp lệ.', 400);
    }

    if (address.length < 10 || address.length > 300) {
      throw new OrderOperationError('Bạn hãy nhập địa chỉ nhận hàng đầy đủ.', 400);
    }

    if (note.length > 500) {
      throw new OrderOperationError('Ghi chú tối đa 500 ký tự.', 400);
    }

    if (!PAYMENT_METHODS.has(input.paymentMethod)) {
      throw new OrderOperationError('Hình thức thanh toán không hợp lệ.', 400);
    }

    const quote = await this.quote(input.items, phone, input.voucherCode);
    const invalid = quote.items.find((line) => line.error);

    if (invalid) {
      throw new OrderOperationError(`${invalid.name}: ${invalid.error}`, 409);
    }

    if (quote.voucherError) {
      throw new OrderOperationError(quote.voucherError, 409);
    }

    if (quote.total !== input.expectedTotal) {
      throw new OrderOperationError('Giá trong giỏ hàng vừa thay đổi, bạn hãy kiểm tra lại.', 409);
    }

    const order = await this.orders.createOrder(
      {
        // Không truyền unitPrice: dịch vụ đơn hàng tự lấy giá hiện hành và trừ kho.
        items: quote.items.map((line) => ({
          productId: line.productId,
          variationId: line.variationId ?? undefined,
          quantity: line.quantity,
        })),
        customerName,
        customerPhone: phone,
        shippingAddress: address,
        customerNote: note || null,
        paymentMethod: input.paymentMethod,
        shippingFee: quote.shippingFee ?? 0,
        discount: quote.discount,
        channel: 'web',
        deliveryMethod: 'carrier',
      },
      { userName: WEB_ACTOR_NAME },
    );

    if (input.customerId || quote.voucherCode) {
      await this.prisma.order.updateMany({
        where: { id: order.id },
        data: { customerId: input.customerId, voucherCode: quote.voucherCode },
      });
    }

    return order;
  }

  /** Cần đúng cả mã đơn và số điện thoại, vì mã đơn tăng dần nên đoán được. */
  async lookupOrder(number: string, phone: string) {
    const order = await this.prisma.order.findUnique({
      where: { number: number.trim().toUpperCase() },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    });
    const normalizedPhone = normalizeVietnamPhone(phone);

    if (!order || !normalizedPhone || normalizeVietnamPhone(order.customerPhone ?? '') !== normalizedPhone) {
      return null;
    }

    return {
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      paymentMethod: order.paymentMethod,
      subtotal: Number(order.subtotal),
      shippingFee: Number(order.shippingFee),
      discount: Number(order.discount),
      total: Number(order.total),
      items: order.items.map((item) => ({
        name: item.name,
        variationName: item.variationName,
        quantity: item.quantity,
        total: Number(item.total),
      })),
    };
  }
}

function readFlashSaleError(
  limit: { remaining: number | null; purchaseLimit: number | null; bought: number },
  quantity: number,
) {
  if (limit.remaining === 0) return 'Đã hết suất Flash Sale.';
  if (limit.remaining !== null && quantity > limit.remaining) return `Flash Sale chỉ còn ${limit.remaining} suất.`;

  if (limit.purchaseLimit !== null && limit.bought + quantity > limit.purchaseLimit) {
    return limit.bought
      ? `Số điện thoại này đã mua ${limit.bought}/${limit.purchaseLimit} suất Flash Sale.`
      : `Flash Sale: mỗi khách mua tối đa ${limit.purchaseLimit}.`;
  }

  return null;
}

function mergeLines(items: CartLineInput[]) {
  const merged = new Map<string, CartLineInput>();

  for (const item of items) {
    const key = `${item.productId}:${item.variationId ?? ''}`;
    const quantity = (merged.get(key)?.quantity ?? 0) + item.quantity;

    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity < 1 || quantity > MAX_QUANTITY) {
      throw new OrderOperationError(`Số lượng mỗi sản phẩm phải từ 1 đến ${MAX_QUANTITY}.`, 400);
    }

    merged.set(key, { ...item, quantity });
  }

  if (!merged.size || merged.size > MAX_CART_LINES) {
    throw new OrderOperationError(`Giỏ hàng cần có từ 1 đến ${MAX_CART_LINES} dòng sản phẩm.`, 400);
  }

  return [...merged.values()];
}

function unavailableLine() {
  return {
    slug: null,
    name: 'Sản phẩm không còn bán',
    variationName: null,
    options: [],
    imageUrl: null,
    unitPrice: null,
    regularPrice: 0,
    lineTotal: 0,
    error: 'Bạn hãy xóa sản phẩm này khỏi giỏ.',
  };
}
