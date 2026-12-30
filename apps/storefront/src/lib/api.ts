import { connection } from 'next/server';
import { cache } from 'react';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

type CategoryLink = { name: string; slug: string };
export type Category = CategoryLink & { children: Category[] };

export type Offer = {
  price: number | null;
  /** Chỉ có giá trị khi đang giảm giá. */
  originalPrice: number | null;
  inStock: boolean;
};

export type ProductSummary = Offer & {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
};

export type Variation = Offer & {
  id: string;
  attributes: { name: string; option: string }[];
  imageUrl: string | null;
};

export type ProductDetail = ProductSummary & {
  description: string | null;
  unit: string | null;
  images: string[];
  breadcrumb: CategoryLink[];
  variations: Variation[];
};

export type ProductList = {
  brands: string[];
  items: ProductSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type FlashSale = {
  id: string;
  name: string;
  endsAt: string;
  items: {
    id: string;
    productSlug: string;
    productName: string;
    variationName: string | null;
    imageUrl: string | null;
    regularPrice: string | null;
    flashSalePrice: string;
    campaignStockQuantity: number | null;
    soldQuantity: number;
    isSoldOut: boolean;
  }[];
};

/** Gọi API công khai. Trả về null khi API báo 404. */
async function getJson<T>(path: string): Promise<T | null> {
  // Giá và tồn kho thay đổi liên tục nên luôn lấy mới theo từng lượt xem, không dựng sẵn lúc build.
  await connection();
  const response = await fetch(`${API_URL}/api/public${path}`, { cache: 'no-store' });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${path} trả về lỗi ${response.status}`);
  return response.json() as Promise<T>;
}

export type Banner = {
  id: string;
  position: 'home_top' | 'home_sidebar' | 'home_middle' | 'floating' | 'auth_side';
  title: string;
  imageUrl: string;
  linkUrl: string | null;
};

export async function getBanners() {
  const result = await getJson<{ items: Banner[] }>('/banners');
  return result?.items ?? [];
}

export const getCategories = cache(async () => {
  const result = await getJson<{ items: Category[] }>('/categories');
  return result?.items ?? [];
});

export async function findCategory(slug: string) {
  const search = (categories: Category[]): Category | undefined => {
    for (const category of categories) {
      const found = category.slug === slug ? category : search(category.children);
      if (found) return found;
    }
  };

  return search(await getCategories());
}

export function getProducts(params: URLSearchParams) {
  return getJson<ProductList>(`/products?${params}`);
}

export const getProduct = cache((slug: string) => getJson<ProductDetail>(`/products/${encodeURIComponent(slug)}`));

export async function getActiveFlashSales() {
  const result = await getJson<{ campaigns: FlashSale[] }>('/flash-sales/active');
  return result?.campaigns ?? [];
}
