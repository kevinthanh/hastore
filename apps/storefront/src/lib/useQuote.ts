'use client';

import { useEffect, useState } from 'react';
import { isSameItem, type CartItem } from './cart';
import { postPublic } from './publicApi';

export type QuoteLine = CartItem & {
  slug: string | null;
  name: string;
  variationName: string | null;
  /** Các phân loại đang bán của sản phẩm, rỗng nếu sản phẩm không có phân loại. */
  options: { id: string; name: string; inStock: boolean }[];
  imageUrl: string | null;
  unitPrice: number | null;
  regularPrice: number;
  lineTotal: number;
  error: string | null;
};

export type Quote = {
  items: QuoteLine[];
  subtotal: number;
  discount: number;
  voucherError: string | null;
  shippingFee: number | null;
  total: number;
};

/** Hỏi server giá và tồn kho của các dòng hàng, hỏi lại mỗi khi dòng hàng đổi. */
export function useQuote(cart: CartItem[], voucherCode = '') {
  // Tick chọn không làm đổi giá nên không đưa vào khóa.
  const key = JSON.stringify({
    items: cart.map(({ productId, variationId, quantity }) => ({ productId, variationId, quantity })),
    voucherCode,
  });
  const [state, setState] = useState<{ key: string; quote?: Quote; error?: string }>({ key: '' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const body = JSON.parse(key) as { items: CartItem[] };
    if (!body.items.length) return;

    let active = true;
    postPublic<Quote>('/cart/quote', body)
      .then((quote) => active && setState({ key, quote }))
      .catch((error: Error) => active && setState({ key, error: error.message }));

    return () => {
      active = false;
    };
  }, [key, version]);

  // Vẽ theo giỏ hiện tại, lấy giá từ lần tính gần nhất. Dòng vừa đổi phân loại tạm mượn dòng cũ.
  const lines = cart.flatMap((item) => {
    const line =
      state.quote?.items.find((candidate) => isSameItem(candidate, item)) ??
      state.quote?.items.find((candidate) => candidate.productId === item.productId);
    return line ? [{ ...line, ...item }] : [];
  });

  return {
    quote: state.quote,
    lines,
    stale: state.key !== key,
    error: state.error,
    refresh: () => setVersion((value) => value + 1),
  };
}
