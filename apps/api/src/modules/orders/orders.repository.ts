import type { Prisma } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import type { WooOrder } from '../woocommerce/woocommerce.types.js';
import { mapWooOrder, mapWooOrderItems } from './order-mapper.js';

export type UpsertWooOrderResult = {
  created: boolean;
  wooOrderId: number;
};

export async function upsertWooOrder(prisma: PrismaDb, wooOrder: WooOrder): Promise<UpsertWooOrderResult> {
  const mappedOrder = mapWooOrder(wooOrder);
  const mappedItems = mapWooOrderItems(wooOrder);

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existingOrder = await tx.order.findUnique({
      where: {
        wooOrderId: mappedOrder.wooOrderId,
      },
      select: {
        id: true,
      },
    });

    const order = await tx.order.upsert({
      where: {
        wooOrderId: mappedOrder.wooOrderId,
      },
      update: {
        number: mappedOrder.number,
        status: mappedOrder.status,
        currency: mappedOrder.currency,
        total: mappedOrder.total,
        customerName: mappedOrder.customerName,
        billingEmail: mappedOrder.billingEmail,
        billingPhone: mappedOrder.billingPhone,
        paymentMethod: mappedOrder.paymentMethod,
        paymentMethodTitle: mappedOrder.paymentMethodTitle,
        dateCreated: mappedOrder.dateCreated,
        dateModified: mappedOrder.dateModified,
        raw: wooOrder as unknown as object,
      },
      create: {
        wooOrderId: mappedOrder.wooOrderId,
        number: mappedOrder.number,
        status: mappedOrder.status,
        currency: mappedOrder.currency,
        total: mappedOrder.total,
        customerName: mappedOrder.customerName,
        billingEmail: mappedOrder.billingEmail,
        billingPhone: mappedOrder.billingPhone,
        paymentMethod: mappedOrder.paymentMethod,
        paymentMethodTitle: mappedOrder.paymentMethodTitle,
        dateCreated: mappedOrder.dateCreated,
        dateModified: mappedOrder.dateModified,
        raw: wooOrder as unknown as object,
      },
    });

    await tx.orderItem.deleteMany({
      where: { orderId: order.id },
    });

    if (mappedItems.length > 0) {
      await tx.orderItem.createMany({
        data: mappedItems.map((item) => ({
          orderId: order.id,
          wooLineItemId: item.wooLineItemId,
          productId: item.productId,
          variationId: item.variationId,
          name: item.name,
          sku: item.sku,
          quantity: item.quantity,
          subtotal: item.subtotal,
          total: item.total,
          raw: item as unknown as object,
        })),
      });
    }

    return {
      created: !existingOrder,
      wooOrderId: mappedOrder.wooOrderId,
    };
  });

  return result;
}
