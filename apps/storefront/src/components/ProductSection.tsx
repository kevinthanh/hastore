import Link from 'next/link';
import { RightOutlined } from './icons';
import { ProductCard, type ProductCardData } from './ProductCard';
import { ProductCarousel } from './ProductCarousel';
import styles from './ProductSection.module.css';

type Props = {
  title: string;
  products: (ProductCardData & { id: string })[];
  href?: string;
};

/** Một khối sản phẩm trượt ngang. Không hiện gì khi chưa có sản phẩm. */
export function ProductSection({ title, products, href }: Props) {
  if (!products.length) return null;

  return (
    <section className={`card ${styles.section}`}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {href ? (
          <Link href={href} className={styles.more}>
            Xem tất cả <RightOutlined />
          </Link>
        ) : null}
      </div>
      <ProductCarousel>
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ProductCarousel>
    </section>
  );
}
