import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/Breadcrumb';
import { ProductSection } from '@/components/ProductSection';
import { getProduct, getProducts } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import { ProductOverview } from './ProductOverview';
import styles from './page.module.css';

type Props = PageProps<'/san-pham/[slug]'>;

const RELATED_COUNT = 10;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  return product ? { title: product.name, description: product.description?.slice(0, 160) } : {};
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const rootCategory = product.breadcrumb[0];
  const related = rootCategory
    ? await getProducts(new URLSearchParams({ category: rootCategory.slug, limit: String(RELATED_COUNT + 1) }))
    : null;
  const relatedProducts = (related?.items ?? []).filter((item) => item.id !== product.id).slice(0, RELATED_COUNT);

  return (
    <>
      <Breadcrumb categories={product.breadcrumb} current={product.name} />
      <div className={styles.sections}>
        <ProductOverview product={product} />
        {product.description ? (
          <section className={`card ${styles.description}`}>
            <h2>Chi tiết sản phẩm</h2>
            <p>{product.description}</p>
          </section>
        ) : null}
        <div id="tuong-tu">
          <ProductSection
            title="Sản phẩm tương tự"
            products={relatedProducts}
            href={rootCategory ? categoryPath(rootCategory.slug) : undefined}
          />
        </div>
      </div>
    </>
  );
}
