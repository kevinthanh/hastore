import type { FastifyInstance, FastifyReply } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import {
  ProductOperationError,
  ProductsService,
  type ListProductsInput,
  type ProductInput,
  type ProductVariationInput,
  type StockPriceInput,
  type VariationAttributeInput,
} from './products.service.js';

export async function registerProductRoutes(app: FastifyInstance): Promise<void> {
  const service = new ProductsService(app.prisma);
  const auth = (request: Parameters<typeof authenticateRequest>[1], reply: Parameters<typeof authenticateRequest>[2]) =>
    authenticateRequest(app, request, reply);

  app.get('/api/products', { preHandler: auth }, async (request) => {
    const query = toRecord(request.query);
    const input: ListProductsInput = {
      page: readOptionalPositiveInt(query.page, 1) ?? 1,
      limit: readOptionalPositiveInt(query.limit, 20) ?? 20,
      status: readOptionalString(query.status),
      stockStatus: readOptionalString(query.stockStatus),
      type: readOptionalString(query.type),
      category: readOptionalString(query.category),
      brand: readOptionalString(query.brand),
      createdFrom: readOptionalDate(query.createdFrom),
      createdTo: readOptionalDate(query.createdTo),
      sort: query.sort === 'oldest' ? 'oldest' : 'newest',
      search: readOptionalString(query.search),
    };

    return service.listProducts({
      ...input,
      limit: Math.min(input.limit, 100),
    });
  });

  app.get('/api/products/facets', { preHandler: auth }, async () => service.getFacets());

  app.post('/api/products', { preHandler: auth }, async (request, reply) => {
    try {
      const product = await service.createProduct(readProductInput(toRecord(request.body)));
      return reply.code(201).send(product);
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.get('/api/products/:productId', { preHandler: auth }, async (request, reply) => {
    const product = await service.getProduct(readParam(request.params, 'productId'));

    if (!product) {
      return reply.code(404).send({ message: 'Product not found.' });
    }

    return product;
  });

  app.patch('/api/products/:productId', { preHandler: auth }, async (request, reply) => {
    try {
      return await service.updateProduct(readParam(request.params, 'productId'), readProductInput(toRecord(request.body)));
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.delete('/api/products/:productId', { preHandler: auth }, async (request, reply) => {
    try {
      await service.deleteProduct(readParam(request.params, 'productId'));
      return reply.code(204).send();
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.post('/api/products/:productId/duplicate', { preHandler: auth }, async (request, reply) => {
    try {
      const copy = await service.duplicateProduct(readParam(request.params, 'productId'));
      return reply.code(201).send(copy);
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.post('/api/products/:productId/variations', { preHandler: auth }, async (request, reply) => {
    try {
      const product = await service.createVariation(readParam(request.params, 'productId'), readVariationInput(toRecord(request.body)));
      return reply.code(201).send(product);
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.patch('/api/products/:productId/variations/:variationId', { preHandler: auth }, async (request, reply) => {
    try {
      return await service.updateVariation(
        readParam(request.params, 'productId'),
        readParam(request.params, 'variationId'),
        readVariationInput(toRecord(request.body)),
      );
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });

  app.delete('/api/products/:productId/variations/:variationId', { preHandler: auth }, async (request, reply) => {
    try {
      return await service.deleteVariation(readParam(request.params, 'productId'), readParam(request.params, 'variationId'));
    } catch (error) {
      return handleProductOperationError(reply, error);
    }
  });
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readParam(params: unknown, name: string) {
  const value = (params as Record<string, string | undefined>)[name];
  return value?.trim() ?? '';
}

function readProductInput(body: Record<string, unknown>): ProductInput {
  return {
    ...readStockPriceInput(body),
    name: typeof body.name === 'string' ? body.name : undefined,
    category: readOptionalNullableString(body.category),
    brand: readOptionalNullableString(body.brand),
    unit: readOptionalNullableString(body.unit),
    weight: readOptionalNullableNumber(body.weight),
    weightUnit: readOptionalString(body.weightUnit),
    tags: Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === 'string') : undefined,
    images: Array.isArray(body.images) ? body.images.filter((image): image is string => typeof image === 'string') : undefined,
    slug: readOptionalNullableString(body.slug),
    type: readOptionalString(body.type),
    description: readOptionalNullableString(body.description),
    variations: Array.isArray(body.variations) ? body.variations.map((variation) => readVariationInput(toRecord(variation))) : undefined,
  };
}

function readVariationInput(body: Record<string, unknown>): ProductVariationInput {
  return {
    ...readStockPriceInput(body),
    id: readOptionalString(body.id),
    weight: readOptionalNullableNumber(body.weight),
    weightUnit: readOptionalString(body.weightUnit),
    attributes: readAttributes(body.attributes),
    sortOrder: readOptionalInt(body.sortOrder) ?? undefined,
  };
}

function readStockPriceInput(body: Record<string, unknown>): StockPriceInput {
  return {
    sku: readOptionalNullableString(body.sku),
    barcode: readOptionalNullableString(body.barcode),
    status: readOptionalString(body.status),
    regularPrice: readOptionalNullableNumber(body.regularPrice),
    wholesalePrice: readOptionalNullableNumber(body.wholesalePrice),
    costPrice: readOptionalNullableNumber(body.costPrice),
    salePrice: readOptionalNullableNumber(body.salePrice),
    dateOnSaleFrom: readOptionalNullableDate(body.dateOnSaleFrom),
    dateOnSaleTo: readOptionalNullableDate(body.dateOnSaleTo),
    manageStock: typeof body.manageStock === 'boolean' ? body.manageStock : undefined,
    stockQuantity: readOptionalInt(body.stockQuantity),
    stockStatus: readOptionalString(body.stockStatus),
    imageUrl: readOptionalNullableString(body.imageUrl),
  };
}

function readAttributes(value: unknown): VariationAttributeInput[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.map((attribute) => {
    const record = toRecord(attribute);
    return {
      name: typeof record.name === 'string' ? record.name : '',
      option: typeof record.option === 'string' ? record.option : '',
    };
  });
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readOptionalNullableString(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readOptionalDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function readOptionalNullableNumber(value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  return Number(value);
}

function readOptionalInt(value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  return Number(value);
}

function readOptionalNullableDate(value: unknown): Date | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : new Date(Number.NaN);

  if (Number.isNaN(date.getTime())) {
    throw new ProductOperationError('Ngày khuyến mãi không hợp lệ.', 400);
  }

  return date;
}

function readOptionalPositiveInt(value: unknown, fallback?: number): number | undefined {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0 ? numberValue : fallback;
}

function handleProductOperationError(reply: FastifyReply, error: unknown) {
  if (error instanceof ProductOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  throw error;
}
