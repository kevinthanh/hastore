import Link from 'next/link';
import { Fragment } from 'react';
import { categoryPath } from '@/lib/paths';
import styles from './Breadcrumb.module.css';
import { RightOutlined } from './icons';

export function Breadcrumb({ categories, current }: { categories: { name: string; slug: string }[]; current: string }) {
  return (
    <nav className={styles.breadcrumb} aria-label="Đường dẫn">
      <Link href="/">Trang chủ</Link>
      {categories.map((category) => (
        <Fragment key={category.slug}>
          <RightOutlined className={styles.separator} />
          <Link href={categoryPath(category.slug)}>{category.name}</Link>
        </Fragment>
      ))}
      <RightOutlined className={styles.separator} />
      <span aria-current="page">{current}</span>
    </nav>
  );
}
