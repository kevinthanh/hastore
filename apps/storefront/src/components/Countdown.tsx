'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from './FlashSale.module.css';

/** Đồng hồ đếm ngược dạng ô giờ, phút, giây. Hết giờ thì tải lại dữ liệu trang. */
export function Countdown({ endsAt }: { endsAt: string }) {
  const router = useRouter();
  // null cho tới khi chạy trong trình duyệt, để HTML từ server và lúc đầu ở client giống nhau.
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const left = Math.max(Math.ceil((Date.parse(endsAt) - Date.now()) / 1000), 0);
      setSeconds(left);

      if (left > 0) {
        timer = setTimeout(tick, 1000);
      } else {
        router.refresh();
      }
    };

    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [endsAt, router]);

  const parts =
    seconds === null ? [null, null, null] : [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];

  return (
    <div className={styles.countdown} role="timer" aria-label="Thời gian còn lại">
      {parts.map((part, index) => (
        <span key={index} className={styles.digits}>
          {part === null ? '--' : String(part).padStart(2, '0')}
        </span>
      ))}
    </div>
  );
}
