import { CategoryList } from '@/components/CategoryList';
import { Countdown } from '@/components/Countdown';
import { ProductSection } from '@/components/ProductSection';
import { site } from '@/config/site';
import { getActiveFlashSales, getCategories, getProducts, type FlashSale } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import styles from './page.module.css';

const SECTION_SIZE = 10;
const FEATURED_CATEGORY_COUNT = 4;

export default async function HomePage() {
  const categories = await getCategories();
  const featuredCategories = categories.slice(0, FEATURED_CATEGORY_COUNT);
  const [flashSales, onSale, bestsellers, newest, ...featuredProducts] = await Promise.all([
    getActiveFlashSales(),
    readSection({ onSale: 'true' }),
    readSection({ sold: 'true', sort: 'bestselling' }),
    readSection({}),
    ...featuredCategories.map((category) => readSection({ category: category.slug })),
  ]);

  return (
    <div className={styles.layout}>
      <aside className={`card ${styles.sidebar}`} aria-label="Danh mục sản phẩm">
        <CategoryList categories={categories} />
      </aside>
      <div className={styles.sections}>
        <section className={styles.hero}>
          <h1>{site.name}</h1>
          <p>{site.description}</p>
        </section>
        {flashSales.map((flashSale) => (
          <ProductSection
            key={flashSale.id}
            title={flashSale.name}
            products={toFlashSaleCards(flashSale)}
            extra={<Countdown endsAt={flashSale.endsAt} />}
          />
        ))}
        <ProductSection title="Đang giảm giá" products={onSale} href="/uu-dai" />
        <ProductSection title="Bán chạy" products={bestsellers} href="/tim-kiem?sort=bestselling" />
        <ProductSection title="Hàng mới về" products={newest} href="/tim-kiem" />
        {featuredCategories.map((category, index) => (
          <ProductSection
            key={category.slug}
            title={category.name}
            products={featuredProducts[index]}
            href={categoryPath(category.slug)}
          />
        ))}
      </div>
    </div>
  );
}

async function readSection(params: Record<string, string>) {
  const result = await getProducts(new URLSearchParams({ limit: String(SECTION_SIZE), ...params }));
  return result?.items ?? [];
}

function toFlashSaleCards(flashSale: FlashSale) {
  return flashSale.items.map((item) => ({
    id: item.id,
    slug: item.productSlug,
    name: item.variationName ? `${item.productName} (${item.variationName})` : item.productName,
    imageUrl: item.imageUrl,
    price: Number(item.flashSalePrice),
    originalPrice: item.regularPrice === null ? null : Number(item.regularPrice),
    inStock: !item.isSoldOut,
  }));
}
