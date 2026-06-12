import type { FastifyInstance, FastifyReply } from 'fastify';
import { AuthService } from '../auth/auth.service.js';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { createOrderStreamToken, ORDER_STREAM_TOKEN_TTL_SECONDS, verifyOrderStreamToken } from '../auth/tokens.js';
import { WooCommerceClient, WooCommerceRequestError } from '../woocommerce/woocommerce.client.js';
import { broadcaster, type OrderBroadcastPayload } from '../../realtime/broadcaster.js';
import {
  OrderOperationError,
  OrdersService,
  type ListOrdersInput,
  type OrderActor,
  type OrderReportInput,
  type SyncOrdersInput,
} from './orders.service.js';

export async function registerOrderRoutes(app: FastifyInstance): Promise<void> {
  const wooCommerce = new WooCommerceClient({
    baseUrl: app.config.woocommerceUrl,
    consumerKey: app.config.woocommerceConsumerKey,
    consumerSecret: app.config.woocommerceConsumerSecret,
  });

  const service = new OrdersService(app.prisma, wooCommerce);

  app.post('/api/orders/sync', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
    const body = toRecord(request.body);
    const input: SyncOrdersInput = {
      page: readOptionalPositiveInt(body.page),
      perPage: readOptionalPositiveInt(body.perPage ?? body.per_page, 50),
      status: readOptionalString(body.status),
      after: readOptionalString(body.after),
      before: readOptionalString(body.before),
    };

    return service.syncOrders(input);
  });

  app.get('/api/orders', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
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

  app.get(
    '/api/orders/reports/summary',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const query = toRecord(request.query);
      const input: OrderReportInput = {
        from: readOptionalDate(query.from),
        to: readOptionalDate(query.to),
      };

      if ((query.from && !input.from) || (query.to && !input.to)) {
        return reply.code(400).send({ message: 'Khoảng thời gian báo cáo không hợp lệ.' });
      }

      return service.getOrderReport(input);
    },
  );

  app.get('/api/orders/:wooOrderId', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request, reply) => {
    const params = request.params as { wooOrderId?: string };
    const wooOrderId = Number(params.wooOrderId);

    if (!Number.isInteger(wooOrderId) || wooOrderId <= 0) {
      return reply.code(400).send({ message: 'Invalid WooCommerce order id.' });
    }

    const order = await service.getOrderByWooId(wooOrderId);

    if (!order) {
      return reply.code(404).send({ message: 'Order not found.' });
    }

    return order;
  });

  app.post(
    '/api/orders/:wooOrderId/status',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const params = request.params as { wooOrderId?: string };
      const body = toRecord(request.body);
      const wooOrderId = Number(params.wooOrderId);
      const status = readOptionalString(body.status);

      if (!Number.isInteger(wooOrderId) || wooOrderId <= 0) {
        return reply.code(400).send({ message: 'Invalid WooCommerce order id.' });
      }

      if (!status) {
        return reply.code(400).send({ message: 'Missing order status.' });
      }

      try {
        const order = await service.updateOrderStatus(wooOrderId, status, getRequestActor(request));

        if (!order) {
          return reply.code(404).send({ message: 'Order not found.' });
        }

        return order;
      } catch (error) {
        return handleOrderOperationError(app, reply, error, 'WooCommerce order status update failed');
      }
    },
  );

  app.post(
    '/api/orders/:wooOrderId/cancel',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const params = request.params as { wooOrderId?: string };
      const wooOrderId = Number(params.wooOrderId);

      if (!Number.isInteger(wooOrderId) || wooOrderId <= 0) {
        return reply.code(400).send({ message: 'Invalid WooCommerce order id.' });
      }

      try {
        const order = await service.cancelOrder(wooOrderId, getRequestActor(request));

        if (!order) {
          return reply.code(404).send({ message: 'Order not found.' });
        }

        return order;
      } catch (error) {
        return handleOrderOperationError(app, reply, error, 'WooCommerce order cancellation failed');
      }
    },
  );

  app.post(
    '/api/orders/:wooOrderId/notes',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const params = request.params as { wooOrderId?: string };
      const body = toRecord(request.body);
      const wooOrderId = Number(params.wooOrderId);
      const content = readOptionalString(body.content);

      if (!Number.isInteger(wooOrderId) || wooOrderId <= 0) {
        return reply.code(400).send({ message: 'Invalid WooCommerce order id.' });
      }

      if (!content) {
        return reply.code(400).send({ message: 'Nội dung ghi chú không được để trống.' });
      }

      try {
        const order = await service.addInternalNote(wooOrderId, content, getRequestActor(request));

        if (!order) {
          return reply.code(404).send({ message: 'Order not found.' });
        }

        return order;
      } catch (error) {
        if (error instanceof OrderOperationError) {
          return reply.code(error.statusCode).send({ message: error.message });
        }

        throw error;
      }
    },
  );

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

    broadcaster.on('order', onOrder);

    const heartbeat = setInterval(() => {
      if (!reply.raw.destroyed) {
        reply.raw.write(': ping\n\n');
      }
    }, 25_000);

    reply.raw.on('close', () => {
      broadcaster.off('order', onOrder);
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

function readWooCommerceErrorMessage(responseBody: string): string | undefined {
  try {
    const parsed = JSON.parse(responseBody) as { message?: unknown };
    return typeof parsed.message === 'string' && parsed.message.trim() ? parsed.message.trim() : undefined;
  } catch {
    return undefined;
  }
}

function getRequestActor(request: { authUser?: { id: string; name: string; email: string } }): OrderActor {
  return {
    userId: request.authUser?.id,
    userName: request.authUser?.name || request.authUser?.email,
  };
}

function handleOrderOperationError(
  app: FastifyInstance,
  reply: FastifyReply,
  error: unknown,
  logMessage: string,
) {
  if (error instanceof OrderOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  if (error instanceof WooCommerceRequestError) {
    app.log.error({ err: error, responseBody: error.responseBody }, logMessage);

    const wooMessage = readWooCommerceErrorMessage(error.responseBody);
    return reply.code(error.statusCode >= 400 && error.statusCode < 500 ? 409 : 502).send({
      message: wooMessage ? `WooCommerce không cập nhật được đơn: ${wooMessage}` : 'WooCommerce không cập nhật được đơn.',
    });
  }

  throw error;
}
