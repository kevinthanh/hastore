import Link from 'next/link';
import type { ProductSummary } from '@/lib/api';
import { formatPrice, getDiscountPercent } from '@/lib/format';
import { productPath } from '@/lib/paths';
import styles from './ProductCard.module.css';

export type ProductCardData = Omit<ProductSummary, 'id' | 'brand'>;

export function ProductCard({ product }: { product: ProductCardData }) {
  const discount = getDiscountPercent(product);

  return (
    <Link href={productPath(product.slug)} className={styles.card}>
      <div className={styles.imageBox}>
        {product.imageUrl ? <img src={product.imageUrl} alt="" loading="lazy" className={styles.image} /> : null}
        {product.inStock ? null : <span className={styles.soldOut}>Hết hàng</span>}
      </div>
      <h3 className={styles.name}>{product.name}</h3>
      <div className={styles.prices}>
        <span className={styles.price}>{formatPrice(product.price)}</span>
        {discount > 0 ? <span className={styles.discount}>-{discount}%</span> : null}
      </div>
      {product.originalPrice === null ? null : (
        <del className={styles.originalPrice}>{formatPrice(product.originalPrice)}</del>
      )}
    </Link>
  );
}
