import type { FastifyInstance, FastifyReply } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import {
  FlashSaleOperationError,
  FlashSalesService,
  type CreateFlashSaleCampaignInput,
  type ListFlashSaleCampaignsInput,
} from './flash-sales.service.js';

export async function registerFlashSaleRoutes(app: FastifyInstance): Promise<void> {
  const service = new FlashSalesService(app.prisma);
  const auth = (request: Parameters<typeof authenticateRequest>[1], reply: Parameters<typeof authenticateRequest>[2]) =>
    authenticateRequest(app, request, reply);

  app.get('/api/public/flash-sales/active', async () => service.getPublicActiveFlashSales());

  app.get('/api/flash-sales', { preHandler: auth }, async (request) => {
    const query = toRecord(request.query);
    const input: ListFlashSaleCampaignsInput = {
      page: readOptionalPositiveInt(query.page, 1) ?? 1,
      limit: readOptionalPositiveInt(query.limit, 20) ?? 20,
      status: readOptionalString(query.status),
    };

    return service.listCampaigns(input);
  });

  app.get('/api/flash-sales/:id', { preHandler: auth }, async (request, reply) => {
    const id = readId(request.params, reply);
    if (!id) return;

    const campaign = await service.getCampaign(id);
    if (!campaign) {
      return reply.code(404).send({ message: 'Không tìm thấy chiến dịch Flash Sale.' });
    }

    return campaign;
  });

  app.post('/api/flash-sales', { preHandler: auth }, async (request, reply) => {
    const body = toRecord(request.body);

    try {
      const input = readCreateCampaignInput(body, request.authUser);
      return await service.createCampaign(input);
    } catch (error) {
      return handleFlashSaleError(reply, error);
    }
  });

  app.post('/api/flash-sales/:id/publish', { preHandler: auth }, async (request, reply) => {
    const id = readId(request.params, reply);
    if (!id) return;

    try {
      return await service.publishCampaign(id);
    } catch (error) {
      return handleFlashSaleError(reply, error);
    }
  });

  app.post('/api/flash-sales/:id/cancel', { preHandler: auth }, async (request, reply) => {
    const id = readId(request.params, reply);
    if (!id) return;

    try {
      return await service.cancelCampaign(id);
    } catch (error) {
      return handleFlashSaleError(reply, error);
    }
  });

  app.post('/api/flash-sales/:id/sync', { preHandler: auth }, async (request, reply) => {
    const id = readId(request.params, reply);
    if (!id) return;

    try {
      return await service.syncCampaign(id);
    } catch (error) {
      return handleFlashSaleError(reply, error);
    }
  });
}

function readCreateCampaignInput(body: Record<string, unknown>, authUser?: { id: string; name: string }): CreateFlashSaleCampaignInput {
  return {
    name: readRequiredString(body.name),
    startsAt: readDate(body.startsAt ?? body.starts_at),
    endsAt: readDate(body.endsAt ?? body.ends_at),
    items: readItems(body.items),
    createdById: authUser?.id,
    createdByName: authUser?.name,
  };
}

function readItems(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    const record = toRecord(item);

    return {
      productId: readRequiredString(record.productId),
      variationId: readOptionalString(record.variationId) ?? null,
      flashSalePrice: String(record.flashSalePrice ?? record.flash_sale_price ?? ''),
      campaignStockQuantity: readOptionalNumber(record.campaignStockQuantity ?? record.campaign_stock_quantity),
      purchaseLimit: readOptionalNumber(record.purchaseLimit ?? record.purchase_limit),
    };
  });
}

function readRequiredString(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function readDate(value: unknown) {
  return typeof value === 'string' || typeof value === 'number' ? new Date(value) : new Date(Number.NaN);
}

function readOptionalNumber(value: unknown) {
  return value === null || value === undefined || value === '' ? null : Number(value);
}

function readId(params: unknown, reply: FastifyReply) {
  const id = (params as { id?: string }).id;

  if (!id?.trim()) {
    reply.code(400).send({ message: 'Flash Sale id không hợp lệ.' });
    return null;
  }

  return id;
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

function handleFlashSaleError(reply: FastifyReply, error: unknown) {
  if (error instanceof FlashSaleOperationError) {
    return reply.code(error.statusCode).send({ message: error.message });
  }

  throw error;
}
