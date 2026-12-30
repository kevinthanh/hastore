import type { Voucher } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';

/** Đơn đã hủy hoặc trả hàng thì trả lại lượt dùng mã. */
const RELEASED_STATUSES = ['cancelled', 'returned'];

const money = (value: number) => `${value.toLocaleString('vi-VN')}đ`;

export class VouchersService {
  constructor(private readonly prisma: PrismaDb) {}

  countUsed(code: string, phone?: string) {
    return this.prisma.order.count({
      where: { voucherCode: code, status: { notIn: RELEASED_STATUSES }, customerPhone: phone },
    });
  }

  /** Các mã đang chạy và còn lượt, để khách chọn. */
  async listAvailable(now = new Date()) {
    const vouchers = await this.prisma.voucher.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ minOrderTotal: 'asc' }, { createdAt: 'desc' }],
    });
    const used = await Promise.all(vouchers.map((voucher) => this.countUsed(voucher.code)));

    return vouchers.filter((voucher, index) => voucher.usageLimit === null || used[index] < voucher.usageLimit);
  }

  /** Số tiền được giảm cho một đơn, hoặc lý do không dùng được mã. */
  async apply(code: string, subtotal: number, phone?: string) {
    const voucher = (await this.listAvailable()).find((item) => item.code === code.trim().toUpperCase());
    const fail = (error: string) => ({ voucher: null, discount: 0, error });

    if (!voucher) return fail('Mã giảm giá không tồn tại, đã hết hạn hoặc hết lượt.');

    if (subtotal < voucher.minOrderTotal) {
      return fail(`Mã ${voucher.code} cần đơn từ ${money(voucher.minOrderTotal)}.`);
    }

    if (
      phone &&
      voucher.perPhoneLimit !== null &&
      (await this.countUsed(voucher.code, phone)) >= voucher.perPhoneLimit
    ) {
      return fail(`Số điện thoại này đã dùng hết lượt của mã ${voucher.code}.`);
    }

    return { voucher, discount: readDiscount(voucher, subtotal), error: null };
  }
}

function readDiscount(voucher: Voucher, subtotal: number) {
  const raw = voucher.type === 'percent' ? Math.floor((subtotal * voucher.value) / 100) : voucher.value;
  return Math.min(raw, voucher.maxDiscount ?? raw, subtotal);
}
