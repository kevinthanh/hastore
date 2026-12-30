import Link from 'next/link';
import { footerGroups, site } from '@/config/site';
import type { Category } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import { Logo } from './Logo';
import styles from './SiteFooter.module.css';

export function SiteFooter({ categories }: { categories: Category[] }) {
  const categoryLinks = categories.slice(0, 5).map(({ name, slug }) => ({ label: name, href: categoryPath(slug) }));
  const groups = [
    ...(categoryLinks.length ? [{ title: 'Danh mục nổi bật', links: categoryLinks }] : []),
    ...footerGroups,
  ];

  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div>
          <Logo />
          <p className={styles.about}>{site.description}</p>
          {site.hotline ? <p>Hotline: {site.hotline}</p> : null}
          {site.email ? <p>Email: {site.email}</p> : null}
          {site.address ? <p>Địa chỉ: {site.address}</p> : null}
        </div>
        {groups.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h2 className={styles.title}>{group.title}</h2>
            <ul className={styles.links}>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={styles.bottom}>
        <div className="container">© {site.name}</div>
      </div>
    </footer>
  );
}
