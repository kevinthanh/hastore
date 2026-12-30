import type { PrismaDb } from '../../database/prisma.js';

const KEY = 'shippingFee';

/**
 * Phí giao hàng của đơn web. null: chưa đặt mức phí, shop báo khi xác nhận đơn.
 * Khi quản trị chưa lưu lần nào thì dùng SHIPPING_FEE trong env.
 */
export async function readShippingFee(prisma: PrismaDb, fallback: number | null) {
  const setting = await prisma.setting.findUnique({ where: { key: KEY } });

  if (!setting) return fallback;
  return setting.value === '' ? null : Number(setting.value);
}

export async function saveShippingFee(prisma: PrismaDb, fee: number | null) {
  const value = fee === null ? '' : String(fee);
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}
