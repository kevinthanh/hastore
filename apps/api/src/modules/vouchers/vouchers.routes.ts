import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { VouchersService } from './vouchers.service.js';

const MAX_MONEY = 1_000_000_000;

export async function registerVoucherRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = (request: FastifyRequest, reply: FastifyReply) => authenticateRequest(app, request, reply);
  const service = new VouchersService(app.prisma);

  app.get('/api/public/vouchers', async () => {
    const items = await service.listAvailable();

    return {
      items: items.map(({ code, name, type, value, maxDiscount, minOrderTotal, endsAt }) => ({
        code,
        name,
        type,
        value,
        maxDiscount,
        minOrderTotal,
        endsAt,
      })),
    };
  });

  app.get('/api/vouchers', { preHandler }, async () => {
    const vouchers = await app.prisma.voucher.findMany({ orderBy: { createdAt: 'desc' } });
    const used = await Promise.all(vouchers.map((voucher) => service.countUsed(voucher.code)));

    return { items: vouchers.map((voucher, index) => ({ ...voucher, usedCount: used[index] })) };
  });

  app.post('/api/vouchers', { preHandler }, async (request, reply) => {
    const body = toRecord(request.body);
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const data = readVoucher(body);

    if (!/^[A-Z0-9]{3,20}$/.test(code)) {
      return reply.code(400).send({ message: 'Mã gồm 3 đến 20 chữ không dấu hoặc số, viết liền.' });
    }

    if (typeof data === 'string') return reply.code(400).send({ message: data });

    if (await app.prisma.voucher.findUnique({ where: { code } })) {
      return reply.code(409).send({ message: 'Mã này đã tồn tại.' });
    }

    return reply.code(201).send(await app.prisma.voucher.create({ data: { ...data, code } }));
  });

  // Không đổi mã khi sửa, vì lượt dùng được đếm theo mã trên đơn hàng.
  app.put<{ Params: { id: string } }>('/api/vouchers/:id', { preHandler }, async (request, reply) => {
    const data = readVoucher(toRecord(request.body));

    if (typeof data === 'string') return reply.code(400).send({ message: data });

    const { count } = await app.prisma.voucher.updateMany({ where: { id: request.params.id }, data });
    return count ? { id: request.params.id } : reply.code(404).send({ message: 'Không tìm thấy voucher.' });
  });

  app.delete<{ Params: { id: string } }>('/api/vouchers/:id', { preHandler }, async (request, reply) => {
    const { count } = await app.prisma.voucher.deleteMany({ where: { id: request.params.id } });
    return count ? reply.code(204).send() : reply.code(404).send({ message: 'Không tìm thấy voucher.' });
  });
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

/** Trả về dữ liệu đã kiểm tra, hoặc chuỗi lỗi. */
function readVoucher(record: Record<string, unknown>) {
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const type = record.type === 'percent' ? 'percent' : record.type === 'amount' ? 'amount' : null;
  const value = readInt(record.value, 1, type === 'percent' ? 100 : MAX_MONEY);
  const maxDiscount = readOptionalInt(record.maxDiscount);
  const minOrderTotal = readInt(record.minOrderTotal ?? 0, 0, MAX_MONEY);
  const usageLimit = readOptionalInt(record.usageLimit);
  const perPhoneLimit = readOptionalInt(record.perPhoneLimit);
  const startsAt = readDate(record.startsAt);
  const endsAt = readDate(record.endsAt);

  if (!name || name.length > 150) return 'Nhập tên voucher (tối đa 150 ký tự).';
  if (!type) return 'Loại giảm giá không hợp lệ.';
  if (value === undefined) return type === 'percent' ? 'Phần trăm giảm từ 1 đến 100.' : 'Số tiền giảm không hợp lệ.';
  if (maxDiscount === undefined || minOrderTotal === undefined) return 'Số tiền không hợp lệ.';
  if (usageLimit === undefined || perPhoneLimit === undefined) return 'Số lượt phải là số nguyên dương.';
  if (startsAt === undefined || endsAt === undefined) return 'Thời gian áp dụng không hợp lệ.';
  if (startsAt && endsAt && endsAt <= startsAt) return 'Thời gian kết thúc phải sau thời gian bắt đầu.';

  return {
    name,
    type,
    value,
    maxDiscount: type === 'percent' ? maxDiscount : null,
    minOrderTotal,
    usageLimit,
    perPhoneLimit,
    isActive: record.isActive !== false,
    startsAt,
    endsAt,
  };
}

function readInt(value: unknown, min: number, max: number) {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : undefined;
}

/** null: không giới hạn. undefined: giá trị sai. */
function readOptionalInt(value: unknown) {
  return value === null || value === undefined ? null : readInt(value, 1, MAX_MONEY);
}

/** null: không giới hạn. undefined: giá trị sai. */
function readDate(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}
