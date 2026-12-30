import type { Metadata } from 'next';
import { ProductListing } from '@/components/ProductListing';

export const metadata: Metadata = { title: 'Ưu đãi' };

export default async function DealsPage({ searchParams }: PageProps<'/uu-dai'>) {
  return <ProductListing title="Đang giảm giá" searchParams={await searchParams} fixedParams={{ onSale: 'true' }} />;
}
