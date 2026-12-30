const numberFormat = new Intl.NumberFormat('vi-VN');

export function formatPrice(price: number | null) {
  return price === null ? 'Liên hệ' : `${numberFormat.format(price)}đ`;
}

export function getDiscountPercent({ price, originalPrice }: { price: number | null; originalPrice: number | null }) {
  return price === null || originalPrice === null ? 0 : Math.round((1 - price / originalPrice) * 100);
}
