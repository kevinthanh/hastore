'use client';

import { Button } from 'antd';
import { Children, useRef, type ReactNode } from 'react';
import { LeftOutlined, RightOutlined } from './icons';
import styles from './ProductCarousel.module.css';

type Props = {
  children: ReactNode;
  /** Số thẻ vừa một hàng trên máy tính. */
  perRow?: 5 | 6;
};

export function ProductCarousel({ children, perRow = 5 }: Props) {
  const trackRef = useRef<HTMLUListElement>(null);
  const items = Children.toArray(children);
  // Ít hơn một hàng thì không cần nút cuộn.
  const scrollable = items.length > perRow;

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
      <ul ref={trackRef} className={`${styles.track} ${perRow === 6 ? styles.six : ''}`}>
        {items.map((item, index) => (
          <li key={index} className={styles.item}>
            {item}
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
