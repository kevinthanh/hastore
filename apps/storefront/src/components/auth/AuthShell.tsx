import type { ReactNode } from 'react';
import { BannerSlider } from '@/components/BannerSlider';
import { site } from '@/config/site';
import { getBanners } from '@/lib/api';
import styles from './Auth.module.css';

/** Nền hồng, bên trái là ảnh quảng cáo đặt từ quản trị, bên phải là biểu mẫu. */
export async function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const banners = (await getBanners()).filter((banner) => banner.position === 'auth_side');

  return (
    <div className={styles.shell}>
      <div className={styles.promo}>
        {banners.length ? (
          <BannerSlider banners={banners} shape="auth" />
        ) : (
          <div className={styles.brand}>
            <strong>hastore</strong>
            <span>{site.description}</span>
          </div>
        )}
      </div>
      <section className={`card ${styles.panel}`}>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </section>
    </div>
  );
}
