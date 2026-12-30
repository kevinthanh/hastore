'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import styles from './SiteHeader.module.css';

const PAGE_TITLES: Record<string, string> = {
  '/dang-nhap': 'Đăng nhập',
  '/dang-ky': 'Đăng ký',
  '/thanh-toan': 'Thanh toán',
};

/** Trang đăng nhập, đăng ký và thanh toán dùng đầu trang gọn: logo và tên trang. */
export function HeaderSwitch({ children }: { children: ReactNode }) {
  const title = PAGE_TITLES[usePathname()];

  if (!title) return children;

  return (
    <header className={styles.header}>
      <div className={`container ${styles.authHeader}`}>
        <Logo />
        <span className={styles.authTitle}>{title}</span>
      </div>
    </header>
  );
}
