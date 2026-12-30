import { BannerSlider } from '@/components/BannerSlider';
import { CategoryList } from '@/components/CategoryList';
import { Countdown } from '@/components/Countdown';
import { FloatingBanner } from '@/components/FloatingBanner';
import { ProductSection } from '@/components/ProductSection';
import { site } from '@/config/site';
import { getActiveFlashSales, getBanners, getCategories, getProducts, type Banner, type FlashSale } from '@/lib/api';
import { categoryPath } from '@/lib/paths';
import styles from './page.module.css';

const SECTION_SIZE = 10;
const FEATURED_CATEGORY_COUNT = 4;

export default async function HomePage() {
  const categories = await getCategories();
  const featuredCategories = categories.slice(0, FEATURED_CATEGORY_COUNT);
  const [banners, flashSales, onSale, bestsellers, newest, ...featuredProducts] = await Promise.all([
    getBanners(),
    getActiveFlashSales(),
    readSection({ onSale: 'true' }),
    readSection({ sold: 'true', sort: 'bestselling' }),
    readSection({}),
    ...featuredCategories.map((category) => readSection({ category: category.slug })),
  ]);

  const bannersAt = (position: Banner['position']) => banners.filter((banner) => banner.position === position);
  const topBanners = bannersAt('home_top');
  const floatingBanner = bannersAt('floating')[0];

  return (
    <div className={styles.layout}>
      <div className={styles.side}>
        <aside className={`card ${styles.categories}`} aria-label="Danh mục sản phẩm">
          <CategoryList categories={categories} />
        </aside>
        <BannerSlider banners={bannersAt('home_sidebar')} shape="tall" />
      </div>
      <div className={styles.sections}>
        {topBanners.length ? (
          <>
            <h1 className={styles.srOnly}>{site.name}</h1>
            <BannerSlider banners={topBanners} shape="wide" />
          </>
        ) : (
          <section className={styles.hero}>
            <h1>{site.name}</h1>
            <p>{site.description}</p>
          </section>
        )}
        <BannerSlider banners={bannersAt('home_middle')} shape="wide" />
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
      {floatingBanner ? <FloatingBanner banner={floatingBanner} /> : null}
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
