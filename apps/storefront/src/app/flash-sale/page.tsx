import { Empty } from 'antd';
import type { Metadata } from 'next';
import { FlashSaleCard } from '@/components/FlashSaleCard';
import styles from '@/components/FlashSale.module.css';
import { FlashSaleHeader } from '@/components/FlashSaleSection';
import { getActiveFlashSales } from '@/lib/api';

export const metadata: Metadata = { title: 'Flash Sale' };

export default async function FlashSalePage() {
  const flashSales = await getActiveFlashSales();

  if (!flashSales.length) {
    return (
      <div className={`card ${styles.section}`}>
        <Empty description="Hiện chưa có chương trình Flash Sale nào" />
      </div>
    );
  }

  return flashSales.map((flashSale) => (
    <section key={flashSale.id} className={`card ${styles.section}`}>
      <FlashSaleHeader flashSale={flashSale} />
      <ul className={styles.grid}>
        {flashSale.items.map((item) => (
          <li key={item.id}>
            <FlashSaleCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  ));
}
