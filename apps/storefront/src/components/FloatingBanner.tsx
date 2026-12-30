'use client';

import { useState } from 'react';
import type { Banner } from '@/lib/api';
import { BannerImage } from './BannerImage';
import styles from './Banner.module.css';
import { CloseOutlined } from './icons';

export function FloatingBanner({ banner }: { banner: Banner }) {
  const [closed, setClosed] = useState(false);

  if (closed) return null;

  return (
    <div className={styles.floating}>
      <button type="button" className={styles.close} aria-label="Đóng quảng cáo" onClick={() => setClosed(true)}>
        <CloseOutlined />
      </button>
      <BannerImage banner={banner} className={styles.floatingImage} />
    </div>
  );
}
