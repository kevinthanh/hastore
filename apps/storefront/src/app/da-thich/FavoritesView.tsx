'use client';

import { Alert, Button, Empty, message, Spin } from 'antd';
import Link from 'next/link';
import { addToCart } from '@/lib/cart';
import { removeFavorite, useFavorites } from '@/lib/favorites';
import { formatPrice } from '@/lib/format';
import { productPath } from '@/lib/paths';
import { useQuote } from '@/lib/useQuote';
import styles from './page.module.css';

export function FavoritesView() {
  const favorites = useFavorites();
  const { quote, lines, error, refresh } = useQuote(favorites);
  const [messageApi, messageHolder] = message.useMessage();

  return (
    <section className={`card ${styles.panel}`}>
      {messageHolder}
      <h1 className={styles.title}>Sản phẩm đã thích</h1>
      {!favorites.length ? (
        <Empty description="Bạn chưa lưu sản phẩm nào">
          <Button type="primary" href="/tim-kiem">
            Xem sản phẩm
          </Button>
        </Empty>
      ) : !quote ? (
        error ? (
          <Alert type="error" showIcon title={error} action={<Button onClick={refresh}>Thử lại</Button>} />
        ) : (
          <Spin />
        )
      ) : (
        <ul className={styles.list}>
          {lines.map((line) => (
            <li key={`${line.productId}:${line.variationId}`} className={styles.item}>
              <div className={styles.thumb}>{line.imageUrl ? <img src={line.imageUrl} alt="" /> : null}</div>
              <div className={styles.info}>
                {line.slug ? <Link href={productPath(line.slug)}>{line.name}</Link> : <span>{line.name}</span>}
                {line.variationName ? <span className={styles.muted}>{line.variationName}</span> : null}
                <span className={styles.price}>{formatPrice(line.unitPrice)}</span>
              </div>
              <div className={styles.actions}>
                <Button
                  type="primary"
                  disabled={Boolean(line.error)}
                  onClick={() => {
                    addToCart({ productId: line.productId, variationId: line.variationId, quantity: 1 });
                    void messageApi.success('Đã thêm vào giỏ hàng');
                  }}
                >
                  {line.error ? 'Chưa mua được' : 'Thêm vào giỏ'}
                </Button>
                <Button type="text" onClick={() => removeFavorite(line)}>
                  Bỏ thích
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
