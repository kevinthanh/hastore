import type { Metadata } from 'next';
import { getCustomer } from '@/lib/customer';
import { CheckoutView } from './CheckoutView';

export const metadata: Metadata = { title: 'Thanh toán' };

export default async function CheckoutPage() {
  const customer = await getCustomer().catch(() => null);

  return <CheckoutView customer={customer ?? undefined} />;
}
