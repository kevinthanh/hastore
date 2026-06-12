import type { FastifyInstance, FastifyReply } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { WooCommerceClient, WooCommerceRequestError } from '../woocommerce/woocommerce.client.js';
import {
  ProductOperationError,
  ProductsService,
  type ListProductsInput,
  type SyncProductsInput,
  type UpdateProductInput,
  type UpdateProductVariationInput,
} from './products.service.js';

export async function registerProductRoutes(app: FastifyInstance): Promise<void> {
  const wooCommerce = new WooCommerceClient({
    baseUrl: app.config.woocommerceUrl,
    consumerKey: app.config.woocommerceConsumerKey,
    consumerSecret: app.config.woocommerceConsumerSecret,
  });

  const service = new ProductsService(app.prisma, wooCommerce);

  app.post('/api/products/sync', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
    const body = toRecord(request.body);
    const input: SyncProductsInput = {
      page: readOptionalPositiveInt(body.page),
      perPage: readOptionalPositiveInt(body.perPage ?? body.per_page, 50),
      status: readOptionalString(body.status),
      search: readOptionalString(body.search),
      sku: readOptionalString(body.sku),
    };

    return service.syncProducts(input);
  });

  app.get('/api/products', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
    const query = toRecord(request.query);
    const input: ListProductsInput = {
      page: readOptionalPositiveInt(query.page, 1) ?? 1,
      limit: readOptionalPositiveInt(query.limit, 20) ?? 20,
      status: readOptionalString(query.status),
      stockStatus: readOptionalString(query.stockStatus ?? query.stock_status),
      search: readOptionalString(query.search),
    };

    return service.listProducts({
      ...input,
      limit: Math.min(input.limit, 100),
    });
  });

  app.get('/api/products/:wooProductId', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request, reply) => {
    const wooProductId = readWooProductId(request.params, reply);

    if (!wooProductId) {
      return;
    }

    const product = await service.getProductByWooId(wooProductId);

    if (!product) {
      return reply.code(404).send({ message: 'Product not found.' });
    }

    return product;
  });

  app.post(
    '/api/products/:wooProductId/variations/sync',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const wooProductId = readWooProductId(request.params, reply);

      if (!wooProductId) {
        return;
      }

      try {
        return await service.syncProductVariations(wooProductId);
      } catch (error) {
        return handleProductOperationError(app, reply, error, 'WooCommerce product variation sync failed');
      }
    },
  );

  app.patch(
    '/api/products/:wooProductId',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const wooProductId = readWooProductId(request.params, reply);

      if (!wooProductId) {
        return;
      }

      try {
        return await service.updateProduct(wooProductId, readProductUpdateInput(toRecord(request.body)));
      } catch (error) {
        return handleProductOperationError(app, reply, error, 'WooCommerce product update failed');
      }
    },
  );

  app.patch(
    '/api/products/:wooProductId/variations/:wooVariationId',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      const params = request.params as { wooProductId?: string; wooVariationId?: string };
      const wooProductId = readWooProductId(params, reply);
      const wooVariationId = Number(params.wooVariationId);

      if (!wooProductId) {
        return;
      }

      if (!Number.isInteger(wooVariationId) || wooVariationId <= 0) {
        return reply.code(400).send({ message: 'Invalid WooCommerce variation id.' });
      }

      try {
        return await service.updateProductVariation(wooProductId, wooVariationId, readProductVariationUpdateInput(toRecord(request.body)));
      } catch (error) {
        return handleProductOperationError(app, reply, error, 'WooCommerce product variation update failed');
      }
    },
  );
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readWooProductId(params: unknown, reply: FastifyReply) {
  const value = (params as { wooProductId?: string }).wooProductId;
  const wooProductId = Number(value);

  if (!Number.isInteger(wooProductId) || wooProductId <= 0) {
    reply.code(400).send({ message: 'Invalid WooCommerce product id.' });
    return null;
  }

  return wooProductId;
}

function readProductUpdateInput(body: Record<string, unknown>): UpdateProductInput {
  return {
    sku: readOptionalNullableString(body.sku),
    status: readOptionalString(body.status),
    regularPrice: readOptionalNullableString(body.regularPrice ?? body.regular_price),
    salePrice: readOptionalNullableString(body.salePrice ?? body.sale_price),
    manageStock: readOptionalBoolean(body.manageStock ?? body.manage_stock),
    stockQuantity: readOptionalNullableInt(body.stockQuantity ?? body.stock_quantity),
    stockStatus: readOptionalString(body.stockStatus ?? body.stock_status),
  };
}

function readProductVariationUpdateInput(body: Record<string, unknown>): UpdateProductVariationInput {
  return readProductUpdateInput(body);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readOptionalNullableString(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return typeof value === 'string' ? value.trim() || null : undefined;
}

function readOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function readOptionalNullableInt(value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  const numberValue = Number(value);
  return Number.isInteger(numberValue) ? numberValue : undefined;
}

function readOptionalPositiveInt(value: unknown, fallback?: number): number | undefined {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0 ? numberValue : fallback;
}

function readWooCommerceErrorMessage(responseBody: string): string | undefined {
  try {
    const parsed = JSON.parse(responseBody) as { message?: unknown };
    return typeof parsed.message === 'string' && parsed.message.trim() ? parsed.message.trim() : undefined;
  } catch {
    return undefined;
  }
}

function handleProductOperationError(
  app: FastifyInstance,
  reply: FastifyReply,
  error: unknown,
  logMessage: string,
) {
  if (error instanceof ProductOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  if (error instanceof WooCommerceRequestError) {
    app.log.error({ err: error, responseBody: error.responseBody }, logMessage);

    const wooMessage = readWooCommerceErrorMessage(error.responseBody);
    return reply.code(error.statusCode >= 400 && error.statusCode < 500 ? 409 : 502).send({
      message: wooMessage ? `WooCommerce không cập nhật được sản phẩm: ${wooMessage}` : 'WooCommerce không cập nhật được sản phẩm.',
    });
  }

  throw error;
}
