import type { PrismaDb } from '../../database/prisma.js';

const FEE_KEY = 'shippingFee';
const FREE_FROM_KEY = 'freeShippingFrom';

export type ShippingSettings = {
  /** Phí mỗi đơn. null: chưa đặt mức phí, shop báo khi xác nhận đơn. */
  fee: number | null;
  /** Tiền hàng từ mức này được miễn phí giao. null: không áp dụng. */
  freeFrom: number | null;
};

/** Khi quản trị chưa lưu phí lần nào thì dùng SHIPPING_FEE trong env. */
export async function readShippingSettings(prisma: PrismaDb, defaultFee: number | null): Promise<ShippingSettings> {
  const rows = await prisma.setting.findMany({ where: { key: { in: [FEE_KEY, FREE_FROM_KEY] } } });
  const read = (key: string, fallback: number | null) => {
    const row = rows.find((item) => item.key === key);
    if (!row) return fallback;
    return row.value === '' ? null : Number(row.value);
  };

  return { fee: read(FEE_KEY, defaultFee), freeFrom: read(FREE_FROM_KEY, null) };
}

export async function saveShippingSettings(prisma: PrismaDb, { fee, freeFrom }: ShippingSettings) {
  const save = (key: string, amount: number | null) => {
    const value = amount === null ? '' : String(amount);
    return prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  };

  await prisma.$transaction([save(FEE_KEY, fee), save(FREE_FROM_KEY, freeFrom)]);
}
