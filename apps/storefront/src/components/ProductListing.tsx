import { Empty } from 'antd';
import { notFound } from 'next/navigation';
import { getProducts } from '@/lib/api';
import { ListingFilters } from './ListingFilters';
import { ListingPagination } from './ListingPagination';
import { ListingSort } from './ListingSort';
import { ProductCard } from './ProductCard';
import styles from './ProductListing.module.css';

export type ListingSearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 20;
// Các tham số trên URL được chuyển thẳng sang API.
const FILTER_KEYS = ['brand', 'minPrice', 'maxPrice', 'onSale', 'sort', 'page'];

type Props = {
  title: string;
  searchParams: ListingSearchParams;
  /** Điều kiện cố định của trang, ví dụ danh mục hoặc từ khóa. */
  fixedParams?: Record<string, string>;
};

export async function ProductListing({ title, searchParams, fixedParams = {} }: Props) {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });

  for (const key of FILTER_KEYS) {
    for (const value of [searchParams[key] ?? []].flat()) params.append(key, value);
  }

  for (const [key, value] of Object.entries(fixedParams)) params.set(key, value);

  const result = await getProducts(params);
  if (!result) notFound();

  return (
    <div className={styles.layout}>
      <ListingFilters brands={result.brands} showOnSale={!fixedParams.onSale} />
      <section className={`card ${styles.results}`}>
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>{title}</h1>
            <span className={styles.count}>{result.pagination.total} sản phẩm</span>
          </div>
          <ListingSort />
        </div>
        {result.items.length ? (
          <ul className={styles.grid}>
            {result.items.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty className={styles.empty} description="Không có sản phẩm phù hợp" />
        )}
        <ListingPagination {...result.pagination} />
      </section>
    </div>
  );
}
