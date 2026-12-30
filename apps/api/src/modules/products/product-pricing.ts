import type { Prisma } from '@prisma/client';

type Money = Prisma.Decimal | string | number | null | undefined;

export type PricedStockItem = {
  regularPrice: Prisma.Decimal | null;
  salePrice: Prisma.Decimal | null;
  dateOnSaleFrom: Date | null;
  dateOnSaleTo: Date | null;
};

export const STOCK_STATUSES = new Set(['instock', 'outofstock', 'onbackorder']);

/** Giá đang bán: giá khuyến mãi nếu còn trong khung thời gian, ngược lại là giá gốc. */
export function getEffectivePrice(item: PricedStockItem, now = new Date()): Prisma.Decimal | null {
  if (item.salePrice !== null && isSaleActive(item, now)) {
    return item.salePrice;
  }

  return item.regularPrice;
}

export function isSaleActive(item: Pick<PricedStockItem, 'dateOnSaleFrom' | 'dateOnSaleTo'>, now = new Date()) {
  if (item.dateOnSaleFrom && item.dateOnSaleFrom > now) {
    return false;
  }

  return !(item.dateOnSaleTo && item.dateOnSaleTo <= now);
}

/** Khi quản lý tồn kho, trạng thái tồn kho suy ra từ số lượng. */
export function deriveStockStatus(manageStock: boolean, stockQuantity: number | null, fallback: string) {
  if (!manageStock) {
    return fallback;
  }

  return (stockQuantity ?? 0) > 0 ? 'instock' : 'outofstock';
}

export function moneyToNumber(value: Money): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(value.toString());
  return Number.isFinite(numericValue) ? numericValue : null;
}

export function moneyToString(value: Money): string | null {
  const numericValue = moneyToNumber(value);
  return numericValue === null ? null : numericValue.toFixed(0);
}

export function formatVariationName(attributes: Prisma.JsonValue) {
  const items = Array.isArray(attributes) ? attributes : [];
  const labels = items
    .map((attribute) => {
      if (!attribute || typeof attribute !== 'object' || Array.isArray(attribute)) {
        return null;
      }

      const record = attribute as Record<string, unknown>;
      const label = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : 'Phân loại';
      const option = typeof record.option === 'string' && record.option.trim() ? record.option.trim() : null;
      return option ? `${label}: ${option}` : label;
    })
    .filter((value): value is string => Boolean(value));

  return labels.length ? labels.join(' / ') : 'Biến thể';
}

/** Chuẩn hóa để tìm kiếm không phân biệt hoa thường và dấu tiếng Việt. */
export function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
