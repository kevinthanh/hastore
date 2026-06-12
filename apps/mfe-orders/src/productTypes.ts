export type WooProductImage = {
  id?: number;
  src?: string;
  name?: string;
  alt?: string;
};

export type ProductCategory = {
  id?: number;
  name?: string;
  slug?: string;
};

export type ProductAttribute = {
  id?: number;
  name?: string;
  option?: string;
  options?: string[];
  slug?: string;
  variation?: boolean;
  visible?: boolean;
};

export type ProductRaw = {
  attributes?: ProductAttribute[];
  categories?: ProductCategory[];
  images?: WooProductImage[];
  variations?: number[];
  _links?: {
    self?: Array<{ href?: string }>;
  };
};

export type ProductVariation = {
  id: string;
  productId: string;
  wooProductId: number;
  wooVariationId: number;
  sku: string | null;
  price: string | null;
  regularPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom?: string | null;
  dateOnSaleTo?: string | null;
  stockQuantity: number | null;
  stockStatus: string | null;
  availableToSellQuantity?: number | null;
  reservedQuantity?: number;
  manageStock: boolean;
  attributes: ProductAttribute[];
  imageUrl: string | null;
  status: string | null;
  dateCreated: string | null;
  dateModified: string | null;
  raw?: {
    _links?: {
      self?: Array<{ href?: string }>;
    };
  } | null;
};

export type Product = {
  id: string;
  wooProductId: number;
  name: string;
  slug: string | null;
  sku: string | null;
  type: string | null;
  status: string;
  catalogVisibility: string | null;
  price: string | null;
  regularPrice: string | null;
  salePrice: string | null;
  dateOnSaleFrom?: string | null;
  dateOnSaleTo?: string | null;
  stockQuantity: number | null;
  stockStatus: string | null;
  availableToSellQuantity?: number | null;
  reservedQuantity?: number;
  manageStock: boolean;
  imageUrl: string | null;
  permalink: string | null;
  variationCount: number;
  dateCreated: string | null;
  dateModified: string | null;
  variations?: ProductVariation[];
  raw?: ProductRaw | null;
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
