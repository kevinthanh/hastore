'use client';

import { createLocalStore } from './localStore';

export type Address = {
  id: string;
  /** Số điện thoại tài khoản đã lưu địa chỉ, rỗng là khách chưa đăng nhập. */
  owner: string;
  name: string;
  phone: string;
  area: string;
  detail: string;
  kind: 'home' | 'office';
  isDefault: boolean;
};

const store = createLocalStore<Address[]>('hastore-addresses', [], Array.isArray);

export function useAddresses(owner: string) {
  return store.useValue().filter((address) => address.owner === owner);
}

export function saveAddress(address: Address) {
  const all = store.read();
  const mine = all.filter((item) => item.owner === address.owner);
  // Địa chỉ đầu tiên luôn là mặc định, và chỉ có một mặc định.
  const isDefault = address.isDefault || !mine.some((item) => item.isDefault && item.id !== address.id);
  const next = { ...address, isDefault };
  const rest = all.map((item) => (item.owner === address.owner && isDefault ? { ...item, isDefault: false } : item));

  store.write(
    rest.some((item) => item.id === next.id)
      ? rest.map((item) => (item.id === next.id ? next : item))
      : [...rest, next],
  );
}
