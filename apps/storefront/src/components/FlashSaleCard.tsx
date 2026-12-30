import Link from 'next/link';
import type { FlashSale } from '@/lib/api';
import { formatPrice, getDiscountPercent } from '@/lib/format';
import { productPath } from '@/lib/paths';
import styles from './FlashSale.module.css';

export function FlashSaleCard({ item }: { item: FlashSale['items'][number] }) {
  const price = Number(item.flashSalePrice);
  const discount = getDiscountPercent({
    price,
    originalPrice: item.regularPrice === null ? null : Number(item.regularPrice),
  });
  const soldRatio = item.campaignStockQuantity ? Math.min(item.soldQuantity / item.campaignStockQuantity, 1) : 0;
  const name = item.variationName ? `${item.productName} (${item.variationName})` : item.productName;

  return (
    <Link href={productPath(item.productSlug)} className={styles.card} title={name}>
      <div className={styles.imageBox}>
        {item.imageUrl ? <img src={item.imageUrl} alt={name} loading="lazy" className={styles.image} /> : null}
        {discount > 0 ? <span className={styles.discount}>-{discount}%</span> : null}
      </div>
      <div className={styles.price}>{formatPrice(price)}</div>
      <div className={styles.progress}>
        <span className={styles.fill} style={{ width: `${item.isSoldOut ? 100 : Math.max(soldRatio * 100, 6)}%` }} />
        <span className={styles.progressText}>{readProgressText(item, soldRatio)}</span>
      </div>
    </Link>
  );
}

function readProgressText(item: FlashSale['items'][number], soldRatio: number) {
  if (item.isSoldOut) return 'Đã bán hết';
  if (soldRatio >= 0.5) return 'Đang bán chạy';
  return item.soldQuantity ? `Đã bán ${item.soldQuantity}` : 'Vừa mở bán';
}
