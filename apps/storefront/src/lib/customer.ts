import { cookies } from 'next/headers';
import { cache } from 'react';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export type Customer = { name: string; phone: string };

export type CustomerOrder = {
  number: string;
  status: string;
  total: number;
  createdAt: string;
  items: { name: string; variationName: string | null; quantity: number }[];
};

/** Gọi API kèm cookie đăng nhập của khách đang xem. */
async function getWithSession<T>(path: string): Promise<T | null> {
  const cookie = (await cookies()).toString();
  const response = await fetch(`${API_URL}/api/public/auth${path}`, { headers: { cookie }, cache: 'no-store' });

  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${path} trả về lỗi ${response.status}`);
  return response.json() as Promise<T>;
}

export const getCustomer = cache(async () => (await getWithSession<{ customer: Customer | null }>('/me'))?.customer);

export async function getCustomerOrders() {
  return (await getWithSession<{ items: CustomerOrder[] }>('/orders'))?.items ?? [];
}

/** Chỉ nhận đường dẫn trong web, tránh bị dẫn sang trang khác sau khi đăng nhập. */
export function readNextPath(value: string | string[] | undefined) {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : '/tai-khoan';
}
