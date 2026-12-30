import type { Metadata } from 'next';
import { LookupForm } from './LookupForm';

export const metadata: Metadata = { title: 'Tra cứu đơn hàng' };

export default function LookupPage() {
  return <LookupForm />;
}
