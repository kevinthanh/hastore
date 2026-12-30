'use client';

import { Button } from 'antd';
import { useRef } from 'react';
import { LeftOutlined, RightOutlined } from './icons';
import { ProductCard, type ProductCardData } from './ProductCard';
import styles from './ProductCarousel.module.css';

// Số thẻ vừa một hàng trên máy tính, ít hơn thì không cần nút cuộn.
const VISIBLE_COUNT = 5;

export function ProductCarousel({ products }: { products: (ProductCardData & { id: string })[] }) {
  const trackRef = useRef<HTMLUListElement>(null);

  const scrollable = products.length > VISIBLE_COUNT;

  function scroll(direction: 1 | -1) {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' });
  }

  return (
    <div className={styles.carousel}>
      {scrollable ? (
        <Button
          aria-label="Xem sản phẩm trước"
          className={styles.previous}
          icon={<LeftOutlined />}
          onClick={() => scroll(-1)}
          shape="circle"
        />
      ) : null}
      <ul ref={trackRef} className={styles.track}>
        {products.map((product) => (
          <li key={product.id} className={styles.item}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      {scrollable ? (
        <Button
          aria-label="Xem sản phẩm tiếp theo"
          className={styles.next}
          icon={<RightOutlined />}
          onClick={() => scroll(1)}
          shape="circle"
        />
      ) : null}
    </div>
  );
}
