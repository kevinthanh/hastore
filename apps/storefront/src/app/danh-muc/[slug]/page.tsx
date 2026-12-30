import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/Breadcrumb';
import { ProductListing } from '@/components/ProductListing';
import { findCategory, getCategories } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import styles from './page.module.css';

type Props = PageProps<'/danh-muc/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await findCategory(slug);
  return category ? { title: category.name, description: `Mua ${category.name} tại Hastore.` } : {};
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = await findCategory(slug);
  if (!category) notFound();

  const parents = (await getCategories()).filter((root) => root.children.some((child) => child.slug === slug));

  return (
    <>
      <Breadcrumb categories={parents} current={category.name} />
      {category.children.length ? (
        <nav className={styles.children} aria-label="Danh mục con">
          {category.children.map((child) => (
            <Link key={child.slug} href={categoryPath(child.slug)} className={styles.child}>
              {child.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <ProductListing title={category.name} searchParams={await searchParams} fixedParams={{ category: slug }} />
    </>
  );
}
