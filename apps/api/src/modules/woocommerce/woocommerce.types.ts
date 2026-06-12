export type WooAddress = {
  first_name?: string;
  last_name?: string;
  company?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  email?: string;
  phone?: string;
};

export type WooLineItem = {
  id: number;
  name: string;
  product_id?: number;
  variation_id?: number;
  quantity?: number;
  sku?: string;
  subtotal?: string;
  total?: string;
};

export type WooOrder = {
  id: number;
  number?: string;
  status: string;
  currency?: string;
  total?: string;
  payment_method?: string;
  payment_method_title?: string;
  date_created?: string;
  date_modified?: string;
  billing?: WooAddress;
  shipping?: WooAddress;
  line_items?: WooLineItem[];
};

export type WooProductImage = {
  id?: number;
  src?: string;
  name?: string;
  alt?: string;
};

export type WooProductCategory = {
  id?: number;
  name?: string;
  slug?: string;
};

export type WooProductAttribute = {
  id?: number;
  name?: string;
  option?: string;
  options?: string[];
  slug?: string;
  variation?: boolean;
  visible?: boolean;
};

export type WooProduct = {
  id: number;
  name: string;
  slug?: string;
  permalink?: string;
  type?: string;
  status: string;
  catalog_visibility?: string;
  sku?: string;
  price?: string;
  regular_price?: string;
  sale_price?: string;
  date_on_sale_from?: string | null;
  date_on_sale_from_gmt?: string | null;
  date_on_sale_to?: string | null;
  date_on_sale_to_gmt?: string | null;
  manage_stock?: boolean;
  stock_quantity?: number | null;
  stock_status?: string;
  date_created?: string;
  date_modified?: string;
  attributes?: WooProductAttribute[];
  categories?: WooProductCategory[];
  images?: WooProductImage[];
  variations?: number[];
  _links?: {
    self?: Array<{ href?: string }>;
  };
};

export type WooProductVariationAttribute = {
  id?: number;
  name?: string;
  option?: string;
  slug?: string;
};

export type WooProductVariation = {
  id: number;
  date_created?: string;
  date_modified?: string;
  status?: string;
  sku?: string;
  price?: string;
  regular_price?: string;
  sale_price?: string;
  date_on_sale_from?: string | null;
  date_on_sale_from_gmt?: string | null;
  date_on_sale_to?: string | null;
  date_on_sale_to_gmt?: string | null;
  manage_stock?: boolean;
  stock_quantity?: number | null;
  stock_status?: string;
  image?: WooProductImage | null;
  attributes?: WooProductVariationAttribute[];
  _links?: {
    self?: Array<{ href?: string }>;
  };
};

export type WooProductUpdatePayload = Partial<{
  sku: string;
  status: string;
  regular_price: string;
  sale_price: string;
  date_on_sale_from_gmt: string | null;
  date_on_sale_to_gmt: string | null;
  manage_stock: boolean;
  stock_quantity: number | null;
  stock_status: string;
}>;

export type WooProductVariationUpdatePayload = WooProductUpdatePayload;
