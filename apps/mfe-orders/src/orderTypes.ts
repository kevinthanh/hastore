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

export type WooLineItemMeta = {
  id?: number;
  key?: string;
  value?: string;
  display_key?: string;
  display_value?: string;
};

export type WooLineItemRaw = {
  id?: number;
  name?: string;
  sku?: string;
  quantity?: number;
  price?: number;
  subtotal?: string;
  total?: string;
  image?: {
    src?: string;
  };
  meta_data?: WooLineItemMeta[];
};

export type WooTotalLine = {
  id?: number;
  method_title?: string;
  name?: string;
  code?: string;
  discount?: string;
  total?: string;
};

export type OrderRaw = {
  billing?: WooAddress;
  shipping?: WooAddress;
  line_items?: WooLineItemRaw[];
  shipping_lines?: WooTotalLine[];
  fee_lines?: WooTotalLine[];
  coupon_lines?: WooTotalLine[];
  customer_note?: string;
  created_via?: string;
  payment_url?: string;
  shipping_total?: string;
  discount_total?: string;
  total_tax?: string;
  cart_tax?: string;
  date_created?: string;
  date_modified?: string;
  customer_ip_address?: string;
  transaction_id?: string;
  currency_symbol?: string;
  _links?: {
    self?: Array<{ href?: string }>;
  };
};

export type OrderItem = {
  id: string;
  wooLineItemId?: number | null;
  productId?: number | null;
  variationId?: number | null;
  name: string;
  sku: string | null;
  quantity: number;
  subtotal?: string;
  total: string;
};

export type OrderNote = {
  id: string;
  content: string;
  createdByName?: string | null;
  createdAt: string;
};

export type OrderHistory = {
  id: string;
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  message?: string | null;
  createdByName?: string | null;
  createdAt: string;
};

export type Order = {
  id: string;
  wooOrderId: number;
  number: string | null;
  status: string;
  currency: string | null;
  total: string;
  customerName: string | null;
  billingEmail: string | null;
  billingPhone: string | null;
  paymentMethodTitle: string | null;
  dateCreated: string | null;
  dateModified?: string | null;
  histories?: OrderHistory[];
  notes?: OrderNote[];
  raw?: OrderRaw | null;
  items?: OrderItem[];
};

export type OrderRealtimeNotification = {
  wooOrderId: number;
  number: string | null;
  status: string;
  customerName: string | null;
  total: string;
};

export type OrderReportSummary = {
  range: {
    from: string;
    to: string;
  };
  summary: {
    averageOrderValue: number;
    cancellationRate: number;
    cancelledCount: number;
    orderCount: number;
    revenue: number;
  };
  byStatus: Array<{
    status: string;
    count: number;
    total: number;
  }>;
  daily: Array<{
    date: string;
    orderCount: number;
    revenue: number;
  }>;
  topProducts: Array<{
    name: string;
    productId: number | null;
    quantity: number;
    total: number;
  }>;
};
