import type { WooLineItem, WooOrder } from '../woocommerce/woocommerce.types.js';

export type MappedOrder = {
  wooOrderId: number;
  number: string | null;
  status: string;
  currency: string | null;
  total: string;
  customerName: string | null;
  billingEmail: string | null;
  billingPhone: string | null;
  paymentMethod: string | null;
  paymentMethodTitle: string | null;
  dateCreated: Date | null;
  dateModified: Date | null;
};

export type MappedOrderItem = {
  wooLineItemId: number | null;
  productId: number | null;
  variationId: number | null;
  name: string;
  sku: string | null;
  quantity: number;
  subtotal: string;
  total: string;
};

export function mapWooOrder(order: WooOrder): MappedOrder {
  return {
    wooOrderId: order.id,
    number: order.number ?? null,
    status: order.status,
    currency: order.currency ?? null,
    total: order.total ?? '0',
    customerName: getCustomerName(order),
    billingEmail: order.billing?.email ?? null,
    billingPhone: order.billing?.phone ?? null,
    paymentMethod: order.payment_method ?? null,
    paymentMethodTitle: order.payment_method_title ?? null,
    dateCreated: parseDate(order.date_created),
    dateModified: parseDate(order.date_modified),
  };
}

export function mapWooOrderItems(order: WooOrder): MappedOrderItem[] {
  return (order.line_items ?? []).map(mapWooOrderItem);
}

function mapWooOrderItem(item: WooLineItem): MappedOrderItem {
  return {
    wooLineItemId: item.id ?? null,
    productId: item.product_id ?? null,
    variationId: item.variation_id ?? null,
    name: item.name,
    sku: item.sku || null,
    quantity: Number(item.quantity ?? 0),
    subtotal: item.subtotal ?? '0',
    total: item.total ?? '0',
  };
}

function getCustomerName(order: WooOrder): string | null {
  const billing = order.billing;

  if (!billing) {
    return null;
  }

  const fullName = [billing.first_name, billing.last_name].filter(Boolean).join(' ').trim();
  return fullName || billing.company || null;
}

function parseDate(value?: string): Date | null {
  return value ? new Date(value) : null;
}

