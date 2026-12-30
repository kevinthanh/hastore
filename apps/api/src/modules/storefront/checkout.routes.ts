import type { FastifyInstance, FastifyReply } from 'fastify';
import { broadcaster } from '../../realtime/broadcaster.js';
import { InMemoryRateLimiter } from '../auth/rate-limit.js';
import { readCustomerId } from '../customers/customer-session.js';
import { OrderOperationError } from '../orders/orders.service.js';
import { CheckoutService, normalizeVietnamPhone, type CartLineInput } from './checkout.service.js';

const WINDOW_MS = 15 * 60 * 1000;
const REQUEST_ID_TTL_MS = 10 * 60 * 1000;

type OrderResult = { number: string; total: number };

export async function registerCheckoutRoutes(app: FastifyInstance): Promise<void> {
  const service = new CheckoutService(app.prisma, app.config.shippingFee);
  // Web gọi API qua máy chủ Next nên mọi khách có chung IP. Giới hạn theo số điện thoại, mã đơn và tổng số lượt.
  const orderPerPhone = new InMemoryRateLimiter({ maxAttempts: 5, windowMs: WINDOW_MS });
  const orderTotal = new InMemoryRateLimiter({ maxAttempts: 100, windowMs: WINDOW_MS });
  const lookupPerNumber = new InMemoryRateLimiter({ maxAttempts: 10, windowMs: WINDOW_MS });
  const lookupTotal = new InMemoryRateLimiter({ maxAttempts: 300, windowMs: WINDOW_MS });
  // Bấm đặt hàng hai lần hoặc gửi lại cùng một yêu cầu chỉ tạo một đơn.
  const recentOrders = new Map<string, Promise<OrderResult>>();

  app.post('/api/public/cart/quote', async (request, reply) => {
    try {
      const body = toRecord(request.body);
      return await service.quote(readItems(body.items), undefined, readString(body.voucherCode));
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.post('/api/public/orders', async (request, reply) => {
    const body = toRecord(request.body);
    const requestId = readString(body.requestId);

    try {
      let pending = requestId ? recentOrders.get(requestId) : undefined;

      if (!pending) {
        const phone = readString(body.phone);

        if (
          !orderPerPhone.consume(normalizeVietnamPhone(phone) ?? phone).allowed ||
          !orderTotal.consume('all').allowed
        ) {
          return reply.code(429).send({ message: 'Bạn đặt hàng quá nhiều lần. Hãy thử lại sau ít phút.' });
        }

        // Tài khoản lấy từ cookie, không tin mã khách gửi trong nội dung yêu cầu.
        pending = readCustomerId(app.config, app.prisma, request).then((customerId) => placeOrder(body, customerId));

        if (requestId) {
          recentOrders.set(requestId, pending);
          // Đơn lỗi thì cho gửi lại.
          pending.catch(() => recentOrders.delete(requestId));
          setTimeout(() => recentOrders.delete(requestId), REQUEST_ID_TTL_MS).unref();
        }
      }

      return reply.code(201).send(await pending);
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.post('/api/public/orders/lookup', async (request, reply) => {
    const body = toRecord(request.body);
    const number = readString(body.number).toUpperCase();

    if (!lookupPerNumber.consume(number).allowed || !lookupTotal.consume('all').allowed) {
      return reply.code(429).send({ message: 'Bạn tra cứu quá nhiều lần. Hãy thử lại sau ít phút.' });
    }

    const order = await service.lookupOrder(number, readString(body.phone));
    return order ?? reply.code(404).send({ message: 'Không tìm thấy đơn hàng khớp mã đơn và số điện thoại.' });
  });

  async function placeOrder(body: Record<string, unknown>, customerId: string | null): Promise<OrderResult> {
    const order = await service.createOrder({
      customerId,
      voucherCode: readString(body.voucherCode),
      items: readItems(body.items),
      customerName: readString(body.customerName),
      phone: readString(body.phone),
      address: readString(body.address),
      note: readString(body.note),
      paymentMethod: readString(body.paymentMethod),
      expectedTotal: Number(body.expectedTotal),
    });

    broadcaster.broadcast({
      id: order.id,
      number: order.number,
      status: order.status,
      customerName: order.customerName,
      total: order.total.toString(),
    });

    return { number: order.number, total: Number(order.total) };
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readItems(value: unknown): CartLineInput[] {
  return (Array.isArray(value) ? value.slice(0, 100) : []).map((item) => {
    const record = toRecord(item);
    return {
      productId: readString(record.productId),
      variationId: readString(record.variationId) || null,
      quantity: Number(record.quantity),
    };
  });
}

function handleError(reply: FastifyReply, error: unknown) {
  if (error instanceof OrderOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  throw error;
}
