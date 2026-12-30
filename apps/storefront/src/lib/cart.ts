'use client';

import { useSyncExternalStore } from 'react';

export type CartItem = {
  productId: string;
  variationId: string | null;
  quantity: number;
  /** Đã tick để thanh toán. */
  selected?: boolean;
};

const STORAGE_KEY = 'hastore-cart';
const CHANGE_EVENT = 'hastore-cart-change';
export const MAX_QUANTITY = 99;
const EMPTY: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems = EMPTY;

export const isSameItem = (a: CartItem, b: CartItem) => a.productId === b.productId && a.variationId === b.variationId;

function readCart() {
  const raw = localStorage.getItem(STORAGE_KEY);

  // useSyncExternalStore cần cùng một mảng khi dữ liệu không đổi.
  if (raw !== cachedRaw) {
    cachedRaw = raw;

    try {
      const parsed: unknown = JSON.parse(raw ?? '[]');
      cachedItems = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY;
    } catch {
      cachedItems = EMPTY;
    }
  }

  return cachedItems;
}

function writeCart(items: CartItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  // Đồng bộ giữa các tab.
  window.addEventListener('storage', onChange);

  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Phía server luôn là giỏ rỗng, trình duyệt đọc từ localStorage sau khi tải. */
export function useCart() {
  return useSyncExternalStore(subscribe, readCart, () => EMPTY);
}

export function addToCart(item: CartItem) {
  const items = readCart();
  const current = items.find((candidate) => isSameItem(candidate, item));

  if (!current) {
    writeCart([...items, item]);
    return;
  }

  writeCart(
    items.map((candidate) =>
      candidate === current
        ? {
            ...current,
            quantity: Math.min(current.quantity + item.quantity, MAX_QUANTITY),
            selected: item.selected || current.selected,
          }
        : candidate,
    ),
  );
}

export function setQuantity(item: CartItem, quantity: number) {
  const next = Math.min(Math.max(quantity, 1), MAX_QUANTITY);
  writeCart(
    readCart().map((candidate) => (isSameItem(candidate, item) ? { ...candidate, quantity: next } : candidate)),
  );
}

export function removeFromCart(items: CartItem[]) {
  writeCart(readCart().filter((candidate) => !items.some((item) => isSameItem(candidate, item))));
}

export function setSelected(items: CartItem[], selected: boolean) {
  writeCart(
    readCart().map((candidate) =>
      items.some((item) => isSameItem(candidate, item)) ? { ...candidate, selected } : candidate,
    ),
  );
}

/** Đổi phân loại. Phân loại mới đã có trong giỏ thì gộp số lượng vào dòng đó. */
export function changeVariation(item: CartItem, variationId: string) {
  const items = readCart();
  const target = { ...item, variationId };
  const existing = items.find((candidate) => isSameItem(candidate, target));

  if (!existing) {
    writeCart(items.map((candidate) => (isSameItem(candidate, item) ? { ...candidate, variationId } : candidate)));
    return;
  }

  if (isSameItem(existing, item)) return;

  writeCart(
    items
      .filter((candidate) => !isSameItem(candidate, item))
      .map((candidate) =>
        candidate === existing
          ? { ...candidate, quantity: Math.min(candidate.quantity + item.quantity, MAX_QUANTITY) }
          : candidate,
      ),
  );
}
