import { randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { InMemoryRateLimiter } from '../auth/rate-limit.js';
import { normalizeVietnamPhone } from '../storefront/checkout.service.js';
import { endCustomerSession, readCustomerId, startCustomerSession } from './customer-session.js';

const WINDOW_MS = 15 * 60 * 1000;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72;
const PAGE_SIZE = 20;
// Bỏ các ký tự dễ nhầm khi đọc qua điện thoại: 0 O 1 l I.
const TEMP_PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export async function registerCustomerRoutes(app: FastifyInstance): Promise<void> {
  // Web gọi qua máy chủ Next nên mọi khách chung IP, vì vậy giới hạn theo số điện thoại và tổng số lượt.
  const perPhone = new InMemoryRateLimiter({ maxAttempts: 8, windowMs: WINDOW_MS });
  const total = new InMemoryRateLimiter({ maxAttempts: 300, windowMs: WINDOW_MS });
  // Số điện thoại không tồn tại vẫn phải tốn thời gian kiểm tra như có tồn tại.
  const dummyHash = await hashPassword('khong-co-tai-khoan');
  const tooMany = { message: 'Bạn thử quá nhiều lần. Hãy thử lại sau ít phút.' };

  app.post('/api/public/auth/register', async (request, reply) => {
    const body = toRecord(request.body);
    const phone = normalizeVietnamPhone(readString(body.phone));
    const name = readString(body.name).trim();
    const password = readString(body.password);

    if (!phone) return reply.code(400).send({ message: 'Số điện thoại không hợp lệ.' });
    if (!name || name.length > 100) return reply.code(400).send({ message: 'Bạn hãy nhập họ tên (tối đa 100 ký tự).' });
    if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
      return reply.code(400).send({ message: `Mật khẩu cần từ ${MIN_PASSWORD} đến ${MAX_PASSWORD} ký tự.` });
    }
    if (!perPhone.consume(`register:${phone}`).allowed || !total.consume('register').allowed) {
      return reply.code(429).send(tooMany);
    }

    const passwordHash = await hashPassword(password);
    // skipDuplicates để hai lần đăng ký cùng lúc không gây lỗi máy chủ.
    const { count } = await app.prisma.customer.createMany({
      data: [{ phone, name, passwordHash }],
      skipDuplicates: true,
    });

    if (!count) {
      return reply.code(409).send({ message: 'Số điện thoại này đã đăng ký. Bạn hãy đăng nhập.' });
    }

    const customer = await app.prisma.customer.findUniqueOrThrow({ where: { phone } });
    await startCustomerSession(app.config, reply, customer, body.remember !== false);
    return reply.code(201).send({ name: customer.name, phone });
  });

  app.post('/api/public/auth/login', async (request, reply) => {
    const body = toRecord(request.body);
    const phone = normalizeVietnamPhone(readString(body.phone));

    if (!phone) return reply.code(400).send({ message: 'Số điện thoại không hợp lệ.' });
    if (!perPhone.consume(`login:${phone}`).allowed || !total.consume('login').allowed) {
      return reply.code(429).send(tooMany);
    }

    const customer = await app.prisma.customer.findUnique({ where: { phone } });
    const password = readString(body.password).slice(0, MAX_PASSWORD);
    const valid = await verifyPassword(password, customer?.passwordHash ?? dummyHash);

    if (!customer || !valid) {
      return reply.code(401).send({ message: 'Số điện thoại hoặc mật khẩu không đúng.' });
    }

    await startCustomerSession(app.config, reply, customer, body.remember !== false);
    return { name: customer.name, phone };
  });

  app.post('/api/public/auth/logout', async (_request, reply) => {
    endCustomerSession(reply);
    return reply.code(204).send();
  });

  app.get('/api/public/auth/me', async (request) => {
    const id = await readCustomerId(app.config, app.prisma, request);
    const customer = id
      ? await app.prisma.customer.findUnique({ where: { id }, select: { name: true, phone: true } })
      : null;
    return { customer };
  });

  const preHandler = (request: FastifyRequest, reply: FastifyReply) => authenticateRequest(app, request, reply);

  app.get('/api/customers', { preHandler }, async (request) => {
    const query = toRecord(request.query);
    const search = readString(query.search).trim();
    const page = Math.max(Math.trunc(Number(query.page)) || 1, 1);
    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: normalizeVietnamPhone(search) ?? search } },
          ],
        }
      : {};
    const [customers, total] = await Promise.all([
      app.prisma.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, name: true, phone: true, createdAt: true, _count: { select: { orders: true } } },
      }),
      app.prisma.customer.count({ where }),
    ]);

    return {
      items: customers.map(({ _count, ...customer }) => ({ ...customer, orderCount: _count.orders })),
      total,
      pageSize: PAGE_SIZE,
    };
  });

  /** Mật khẩu tạm chỉ trả về đúng một lần, database chỉ lưu chuỗi băm. */
  app.post<{ Params: { id: string } }>('/api/customers/:id/reset-password', { preHandler }, async (request, reply) => {
    const password = Array.from({ length: 10 }, () => TEMP_PASSWORD_CHARS[randomInt(TEMP_PASSWORD_CHARS.length)]).join(
      '',
    );
    const { count } = await app.prisma.customer.updateMany({
      where: { id: request.params.id },
      data: { passwordHash: await hashPassword(password) },
    });

    if (!count) return reply.code(404).send({ message: 'Không tìm thấy khách hàng.' });

    request.log.info({ customerId: request.params.id, adminId: request.authUser?.id }, 'Customer password reset');
    return reply.header('Cache-Control', 'no-store').send({ password });
  });

  /** Chỉ đơn đặt khi đã đăng nhập. Không ghép theo số điện thoại vì số chưa được xác minh. */
  app.get('/api/public/auth/orders', async (request, reply) => {
    const customerId = await readCustomerId(app.config, app.prisma, request);

    if (!customerId) return reply.code(401).send({ message: 'Bạn cần đăng nhập.' });

    const orders = await app.prisma.order.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        number: true,
        status: true,
        total: true,
        createdAt: true,
        items: { select: { name: true, variationName: true, quantity: true } },
      },
    });

    return { items: orders.map((order) => ({ ...order, total: Number(order.total) })) };
  });
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
