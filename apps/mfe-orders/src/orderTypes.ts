export type OrderItem = {
  id: string;
  productId: string | null;
  variationId: string | null;
  name: string;
  variationName: string | null;
  sku: string | null;
  quantity: number;
  unitPrice: string;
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
  number: string;
  status: string;
  currency: string;
  subtotal: string;
  shippingFee: string;
  discount: string;
  total: string;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
  customerNote: string | null;
  paymentMethod: string | null;
  channel: string;
  deliveryMethod: string;
  expectedDeliveryAt: string | null;
  paidAmount: string;
  tags: string[];
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  histories?: OrderHistory[];
  notes?: OrderNote[];
  items?: OrderItem[];
};

export type OrderItemPayload = {
  productId?: string;
  variationId?: string;
  name?: string;
  sku?: string;
  quantity: number;
  unitPrice?: number;
};

export type OrderPayload = {
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  shippingAddress?: string | null;
  customerNote?: string | null;
  paymentMethod?: string | null;
  shippingFee?: number;
  discount?: number;
  paidAmount?: number;
  channel?: string;
  deliveryMethod?: string;
  expectedDeliveryAt?: string | null;
  tags?: string[];
  status?: string;
  items?: OrderItemPayload[];
};

export type OrderRealtimeNotification = {
  id: string;
  number: string;
  status: string;
  customerName: string;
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
    productId: string | null;
    quantity: number;
    total: number;
  }>;
};

export type CustomerSuggestion = {
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
};
