import Link from 'next/link';
import type { FlashSale } from '@/lib/api';
import { Countdown } from './Countdown';
import { FlashSaleCard } from './FlashSaleCard';
import styles from './FlashSale.module.css';
import { ClockCircleFilled, RightOutlined } from './icons';
import { ProductCarousel } from './ProductCarousel';

export function FlashSaleHeader({ flashSale, showAll = false }: { flashSale: FlashSale; showAll?: boolean }) {
  return (
    <div className={styles.header}>
      <h2 className={styles.title}>
        <ClockCircleFilled /> <em>FLASH</em> SALE
      </h2>
      <Countdown endsAt={flashSale.endsAt} />
      {showAll ? (
        <Link href="/flash-sale" className={styles.more}>
          Xem tất cả <RightOutlined />
        </Link>
      ) : null}
    </div>
  );
}

export function FlashSaleSection({ flashSale }: { flashSale: FlashSale }) {
  return (
    <section className={`card ${styles.section}`} aria-label={flashSale.name}>
      <FlashSaleHeader flashSale={flashSale} showAll />
      <ProductCarousel perRow={6}>
        {flashSale.items.map((item) => (
          <FlashSaleCard key={item.id} item={item} />
        ))}
      </ProductCarousel>
    </section>
  );
}
