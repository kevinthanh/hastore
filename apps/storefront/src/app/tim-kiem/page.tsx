import type { Metadata } from 'next';
import { ProductListing } from '@/components/ProductListing';

export const metadata: Metadata = { title: 'Tìm kiếm' };

export default async function SearchPage({ searchParams }: PageProps<'/tim-kiem'>) {
  const params = await searchParams;
  const keyword = [params.q].flat()[0]?.trim();

  return (
    <ProductListing
      title={keyword ? `Kết quả cho "${keyword}"` : 'Tất cả sản phẩm'}
      searchParams={params}
      fixedParams={keyword ? { search: keyword } : undefined}
    />
  );
}
