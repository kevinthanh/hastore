import Link from 'next/link';
import type { Category } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import styles from './CategoryList.module.css';
import { RightOutlined } from './icons';

type Props = { categories: Category[]; onNavigate?: () => void };

export function CategoryList({ categories, onNavigate }: Props) {
  return (
    <ul className={styles.list}>
      {categories.map((category) => (
        <li key={category.slug}>
          <Link href={categoryPath(category.slug)} className={styles.link} onClick={onNavigate}>
            {category.name}
            <RightOutlined className={styles.arrow} />
          </Link>
          {category.children.length ? (
            <ul className={styles.children}>
              {category.children.map((child) => (
                <li key={child.slug}>
                  <Link href={categoryPath(child.slug)} className={styles.link} onClick={onNavigate}>
                    {child.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
