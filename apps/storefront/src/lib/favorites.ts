'use client';

import { isSameItem, type CartItem } from './cart';
import { createLocalStore } from './localStore';

// API báo giá nhận tối đa 30 dòng, giữ các món lưu gần nhất.
const MAX_FAVORITES = 30;
const store = createLocalStore<CartItem[]>('hastore-favorites', [], Array.isArray);

export const useFavorites = store.useValue;

export function addFavorites(items: CartItem[]) {
  const added = items.map(({ productId, variationId }) => ({ productId, variationId, quantity: 1 }));
  const rest = store.read().filter((current) => !added.some((item) => isSameItem(current, item)));
  store.write([...added, ...rest].slice(0, MAX_FAVORITES));
}

export function removeFavorite(item: CartItem) {
  store.write(store.read().filter((current) => !isSameItem(current, item)));
}
