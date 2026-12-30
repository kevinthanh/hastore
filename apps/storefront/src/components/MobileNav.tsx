'use client';

import { AppstoreOutlined, GiftOutlined, HomeOutlined, ShoppingCartOutlined, UserOutlined } from './icons';
import { Drawer } from 'antd';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { Category } from '@/lib/api';
import { CartBadge } from './CartBadge';
import { CategoryList } from './CategoryList';
import styles from './MobileNav.module.css';

export function MobileNav({ categories }: { categories: Category[] }) {
  const pathname = usePathname();
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  function renderLink(href: string, label: string, icon: ReactNode) {
    const active = pathname === href;
    return (
      <Link
        href={href}
        className={`${styles.item} ${active ? styles.active : ''}`}
        aria-current={active ? 'page' : undefined}
      >
        <span className={styles.icon}>{icon}</span>
        {label}
      </Link>
    );
  }

  return (
    <>
      <nav className={styles.nav} aria-label="Điều hướng chính">
        {renderLink('/', 'Trang chủ', <HomeOutlined />)}
        <button
          type="button"
          className={styles.item}
          aria-expanded={categoriesOpen}
          onClick={() => setCategoriesOpen(true)}
        >
          <span className={styles.icon}>
            <AppstoreOutlined />
          </span>
          Danh mục
        </button>
        {renderLink('/uu-dai', 'Ưu đãi', <GiftOutlined />)}
        {renderLink(
          '/gio-hang',
          'Giỏ hàng',
          <CartBadge>
            <ShoppingCartOutlined className={styles.icon} />
          </CartBadge>,
        )}
        {renderLink('/tai-khoan', 'Tài khoản', <UserOutlined />)}
      </nav>
      <Drawer
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
        placement="left"
        size={300}
        styles={{ body: { padding: 0 } }}
        title="Danh mục sản phẩm"
      >
        <CategoryList categories={categories} onNavigate={() => setCategoriesOpen(false)} />
      </Drawer>
    </>
  );
}
