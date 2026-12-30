import type { Metadata } from 'next';
import { getCustomer } from '@/lib/customer';
import { CartView } from './CartView';

export const metadata: Metadata = { title: 'Giỏ hàng' };

export default async function CartPage() {
  const customer = await getCustomer().catch(() => null);

  return <CartView customer={customer ?? undefined} />;
}
