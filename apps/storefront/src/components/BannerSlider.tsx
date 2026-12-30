'use client';

import { Carousel } from 'antd';
import type { Banner } from '@/lib/api';
import { BannerImage } from './BannerImage';
import styles from './Banner.module.css';

type BannerSliderProps = { banners: Banner[]; shape: 'wide' | 'tall' | 'auth' };

export function BannerSlider({ banners, shape }: BannerSliderProps) {
  if (!banners.length) return null;

  const imageClass = `${styles.image} ${styles[shape]}`;

  return (
    <div className={styles.slider}>
      {banners.length === 1 ? (
        <BannerImage banner={banners[0]} className={imageClass} />
      ) : (
        <Carousel autoplay={{ dotDuration: false }} autoplaySpeed={4000} draggable>
          {banners.map((banner) => (
            <div key={banner.id}>
              <BannerImage banner={banner} className={imageClass} />
            </div>
          ))}
        </Carousel>
      )}
    </div>
  );
}
