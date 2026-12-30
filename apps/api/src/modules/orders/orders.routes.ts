import type { FastifyInstance, FastifyReply } from 'fastify';
import { AuthService } from '../auth/auth.service.js';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { createOrderStreamToken, ORDER_STREAM_TOKEN_TTL_SECONDS, verifyOrderStreamToken } from '../auth/tokens.js';
import {
  broadcaster,
  type OrderBroadcastPayload,
  type ReturnChangeBroadcastPayload,
} from '../../realtime/broadcaster.js';
import {
  OrderOperationError,
  OrdersService,
  type CreateOrderInput,
  type ListOrdersInput,
  type OrderActor,
  type OrderCustomerInput,
  type OrderItemInput,
  type OrderReportInput,
  type UpdateOrderInput,
} from './orders.service.js';

export async function registerOrderRoutes(app: FastifyInstance): Promise<void> {
  const service = new OrdersService(app.prisma);
  const auth = (request: Parameters<typeof authenticateRequest>[1], reply: Parameters<typeof authenticateRequest>[2]) =>
    authenticateRequest(app, request, reply);

  app.get('/api/orders', { preHandler: auth }, async (request) => {
    const query = toRecord(request.query);
    const input: ListOrdersInput = {
      page: readOptionalPositiveInt(query.page, 1) ?? 1,
      limit: readOptionalPositiveInt(query.limit, 20) ?? 20,
      status: readOptionalString(query.status),
      search: readOptionalString(query.search),
    };

    return service.listOrders({
      ...input,
      limit: Math.min(input.limit, 100),
    });
  });

  app.get('/api/orders/reports/summary', { preHandler: auth }, async (request, reply) => {
    const query = toRecord(request.query);
    const input: OrderReportInput = {
      from: readOptionalDate(query.from),
      to: readOptionalDate(query.to),
    };

    if ((query.from && !input.from) || (query.to && !input.to)) {
      return reply.code(400).send({ message: 'Khoảng thời gian báo cáo không hợp lệ.' });
    }

    return service.getOrderReport(input);
  });

  app.get('/api/orders/customers', { preHandler: auth }, async (request) => {
    const search = readOptionalString(toRecord(request.query).search);
    return search ? service.suggestCustomers(search) : [];
  });

  app.post('/api/orders', { preHandler: auth }, async (request, reply) => {
    const body = toRecord(request.body);
    const input: CreateOrderInput = {
      ...readCustomerInput(body),
      customerName: readOptionalString(body.customerName) ?? '',
      status: readOptionalString(body.status),
      items: readItems(body.items) ?? [],
    };

    try {
      const order = await service.createOrder(input, getRequestActor(request));
      broadcaster.broadcast({
        id: order.id,
        number: order.number,
        status: order.status,
        customerName: order.customerName,
        total: order.total.toString(),
      });
      return reply.code(201).send(order);
    } catch (error) {
      return handleOrderOperationError(reply, error);
    }
  });

  app.get('/api/orders/:id', { preHandler: auth }, async (request, reply) => {
    const order = await service.getOrder(readId(request.params));

    if (!order) {
      return reply.code(404).send({ message: 'Order not found.' });
    }

    return order;
  });

  app.patch('/api/orders/:id', { preHandler: auth }, async (request, reply) => {
    const body = toRecord(request.body);
    const input: UpdateOrderInput = {
      ...readCustomerInput(body),
      items: readItems(body.items),
    };

    try {
      return await service.updateOrder(readId(request.params), input, getRequestActor(request));
    } catch (error) {
      return handleOrderOperationError(reply, error);
    }
  });

  app.post('/api/orders/:id/status', { preHandler: auth }, async (request, reply) => {
    const status = readOptionalString(toRecord(request.body).status);

    if (!status) {
      return reply.code(400).send({ message: 'Missing order status.' });
    }

    try {
      return await service.updateOrderStatus(readId(request.params), status, getRequestActor(request));
    } catch (error) {
      return handleOrderOperationError(reply, error);
    }
  });

  app.post('/api/orders/:id/cancel', { preHandler: auth }, async (request, reply) => {
    try {
      return await service.cancelOrder(readId(request.params), getRequestActor(request));
    } catch (error) {
      return handleOrderOperationError(reply, error);
    }
  });

  app.post('/api/orders/:id/notes', { preHandler: auth }, async (request, reply) => {
    const content = readOptionalString(toRecord(request.body).content);

    if (!content) {
      return reply.code(400).send({ message: 'Nội dung ghi chú không được để trống.' });
    }

    try {
      return await service.addInternalNote(readId(request.params), content, getRequestActor(request));
    } catch (error) {
      return handleOrderOperationError(reply, error);
    }
  });

  app.post(
    '/api/orders/stream-token',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      if (!request.authUser || !request.authToken) {
        return reply.code(401).send({ message: 'Missing authenticated session.' });
      }

      const streamToken = await createOrderStreamToken(app.config, request.authUser, request.authToken.tokenId);

      return {
        streamToken,
        expiresInSeconds: ORDER_STREAM_TOKEN_TTL_SECONDS,
      };
    },
  );

  // EventSource cannot set headers, so the browser first requests a short-lived stream token.
  app.get('/api/orders/stream', async (request, reply) => {
    const query = toRecord(request.query);
    const token = readOptionalString(query.token);

    if (!token) {
      return reply.code(401).send({ message: 'Missing token.' });
    }

    try {
      const payload = await verifyOrderStreamToken(app.config, token);
      const authService = new AuthService(app.prisma);

      if (await authService.isAccessTokenRevoked(payload.parentTokenId)) {
        return reply.code(401).send({ message: 'Parent token revoked.' });
      }

      if (!(await authService.getActiveUserById(payload.id))) {
        return reply.code(401).send({ message: 'User not active.' });
      }
    } catch {
      return reply.code(401).send({ message: 'Invalid or expired token.' });
    }

    const requestOrigin = request.headers.origin ?? '';
    const allowedOrigins = app.config.corsOrigin === '*' ? ['*'] : app.config.corsOrigin.split(',').map((o) => o.trim());
    const responseOrigin = allowedOrigins.includes('*') ? '*' : (allowedOrigins.includes(requestOrigin) ? requestOrigin : '');

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': responseOrigin,
    });
    reply.raw.write('event: connected\ndata: {}\n\n');

    function onOrder(data: OrderBroadcastPayload) {
      if (!reply.raw.destroyed) {
        reply.raw.write(`event: new-order\ndata: ${JSON.stringify(data)}\n\n`);
      }
    }

    function onReturnChange(data: ReturnChangeBroadcastPayload) {
      if (!reply.raw.destroyed) {
        reply.raw.write(`event: return-change\ndata: ${JSON.stringify(data)}\n\n`);
      }
    }

    broadcaster.on('order', onOrder);
    broadcaster.on('return-change', onReturnChange);

    const heartbeat = setInterval(() => {
      if (!reply.raw.destroyed) {
        reply.raw.write(': ping\n\n');
      }
    }, 25_000);

    reply.raw.on('close', () => {
      broadcaster.off('order', onOrder);
      broadcaster.off('return-change', onReturnChange);
      clearInterval(heartbeat);
      if (!reply.raw.destroyed) {
        reply.raw.end();
      }
    });
  });
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readOptionalPositiveInt(value: unknown, fallback?: number): number | undefined {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0 ? numberValue : fallback;
}

function readOptionalDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function getRequestActor(request: { authUser?: { id: string; name: string; email: string } }): OrderActor {
  return {
    userId: request.authUser?.id,
    userName: request.authUser?.name || request.authUser?.email,
  };
}

function readId(params: unknown) {
  return (params as { id?: string }).id?.trim() ?? '';
}

function readCustomerInput(body: Record<string, unknown>): OrderCustomerInput {
  return {
    customerName: body.customerName === undefined ? undefined : readOptionalString(body.customerName) ?? '',
    customerPhone: readOptionalNullableString(body.customerPhone),
    customerEmail: readOptionalNullableString(body.customerEmail),
    shippingAddress: readOptionalNullableString(body.shippingAddress),
    customerNote: readOptionalNullableString(body.customerNote),
    paymentMethod: readOptionalNullableString(body.paymentMethod),
    shippingFee: readOptionalNumber(body.shippingFee),
    discount: readOptionalNumber(body.discount),
    paidAmount: readOptionalNumber(body.paidAmount),
    channel: readOptionalString(body.channel),
    deliveryMethod: readOptionalString(body.deliveryMethod),
    expectedDeliveryAt: readOptionalNullableDate(body.expectedDeliveryAt),
    tags: Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === 'string') : undefined,
  };
}

function readOptionalNullableDate(value: unknown): Date | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  return typeof value === 'string' || typeof value === 'number' ? new Date(value) : new Date(Number.NaN);
}

function readItems(value: unknown): OrderItemInput[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.map((item) => {
    const record = toRecord(item);

    return {
      productId: readOptionalString(record.productId),
      variationId: readOptionalString(record.variationId),
      name: readOptionalString(record.name),
      sku: readOptionalString(record.sku),
      quantity: Number(record.quantity),
      unitPrice: readOptionalNumber(record.unitPrice),
    };
  });
}

function readOptionalNullableString(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  return Number(value);
}

function handleOrderOperationError(reply: FastifyReply, error: unknown) {
  if (error instanceof OrderOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  throw error;
}
