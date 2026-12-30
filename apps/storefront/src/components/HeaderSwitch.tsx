'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import styles from './SiteHeader.module.css';

const AUTH_TITLES: Record<string, string> = { '/dang-nhap': 'Đăng nhập', '/dang-ky': 'Đăng ký' };

/** Trang đăng nhập và đăng ký dùng đầu trang gọn: logo và tên trang. */
export function HeaderSwitch({ children }: { children: ReactNode }) {
  const title = AUTH_TITLES[usePathname()];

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
