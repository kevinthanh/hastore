export type ProductAttribute = {
  name: string;
  option: string;
};

export type ProductVariation = {
  id: string;
  productId: string;
  sku: string | null;
  attributes: ProductAttribute[];
  barcode: string | null;
  weight: string | null;
  weightUnit: string;
  price: string | null;
  regularPrice: string | null;
  wholesalePrice: string | null;
  costPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom: string | null;
  dateOnSaleTo: string | null;
  manageStock: boolean;
  stockQuantity: number | null;
  stockStatus: string;
  imageUrl: string | null;
  status: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Product = {
  id: string;
  name: string;
  slug: string | null;
  sku: string | null;
  type: string;
  status: string;
  description: string | null;
  category: string | null;
  brand: string | null;
  barcode: string | null;
  unit: string | null;
  weight: string | null;
  weightUnit: string;
  tags: string[];
  price: string | null;
  regularPrice: string | null;
  wholesalePrice: string | null;
  costPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom: string | null;
  dateOnSaleTo: string | null;
  manageStock: boolean;
  stockQuantity: number | null;
  totalStockQuantity: number | null;
  stockStatus: string;
  imageUrl: string | null;
  images: string[];
  createdAt: string;
  updatedAt: string;
  variations: ProductVariation[];
  /** Chỉ có ở API chi tiết: số lượng trong đơn đang xử lý theo id sản phẩm hoặc biến thể. */
  stockActivity?: Record<string, { committed: number; shipping: number }>;
};

/** Trường giá và tồn kho gửi lên API, dùng chung cho sản phẩm và biến thể. */
export type StockPricePayload = {
  sku?: string | null;
  barcode?: string | null;
  status?: string;
  regularPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
  salePrice?: number | null;
  dateOnSaleFrom?: string | null;
  dateOnSaleTo?: string | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
  imageUrl?: string | null;
};

export type ProductVariationPayload = StockPricePayload & {
  /** Có khi sửa sản phẩm và biến thể đã tồn tại. */
  id?: string;
  weight?: number | null;
  weightUnit?: string;
  attributes?: ProductAttribute[];
  sortOrder?: number;
};

export type ProductPayload = StockPricePayload & {
  name?: string;
  category?: string | null;
  brand?: string | null;
  unit?: string | null;
  weight?: number | null;
  weightUnit?: string;
  tags?: string[];
  images?: string[];
  slug?: string | null;
  type?: string;
  description?: string | null;
  variations?: ProductVariationPayload[];
};

export type ProductsResponse = {
  items: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type ProductFacets = {
  categories: string[];
  brands: string[];
};
