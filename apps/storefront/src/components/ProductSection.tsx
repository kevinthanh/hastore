import Link from 'next/link';
import type { ReactNode } from 'react';
import { RightOutlined } from './icons';
import type { ProductCardData } from './ProductCard';
import { ProductCarousel } from './ProductCarousel';
import styles from './ProductSection.module.css';

type Props = {
  title: string;
  products: (ProductCardData & { id: string })[];
  href?: string;
  extra?: ReactNode;
};

/** Một khối sản phẩm trượt ngang. Không hiện gì khi chưa có sản phẩm. */
export function ProductSection({ title, products, href, extra }: Props) {
  if (!products.length) return null;

  return (
    <section className={`card ${styles.section}`}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {extra}
        {href ? (
          <Link href={href} className={styles.more}>
            Xem tất cả <RightOutlined />
          </Link>
        ) : null}
      </div>
      <ProductCarousel products={products} />
    </section>
  );
}
