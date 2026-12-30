import Link from 'next/link';
import { site } from '@/config/site';
import styles from './Logo.module.css';

export function Logo() {
  return (
    <Link href="/" className={styles.logo} aria-label={`${site.name}, về trang chủ`}>
      hastore
    </Link>
  );
}
