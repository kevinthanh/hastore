import type { FastifyInstance, FastifyReply } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { ShopeeAuthService } from './shopee-auth.service.js';
import { ShopeeClient, ShopeeRequestError } from './shopee.client.js';
import { ShopeeFlashSaleService } from './shopee-flashsale.service.js';

async function resolveClient(app: FastifyInstance, authService: ShopeeAuthService): Promise<ShopeeClient | null> {
  if (app.config.shopeePartnerId && app.config.shopeePartnerKey) {
    return new ShopeeClient({
      partnerId: Number(app.config.shopeePartnerId),
      partnerKey: app.config.shopeePartnerKey,
      isSandbox: app.config.shopeeIsSandbox,
    });
  }
  const dbConfig = await authService.getPartnerConfig();
  if (!dbConfig) return null;
  return new ShopeeClient({
    partnerId: Number(dbConfig.partnerId),
    partnerKey: dbConfig.partnerKey,
    isSandbox: dbConfig.isSandbox,
  });
}

async function resolveServices(app: FastifyInstance): Promise<{ authService: ShopeeAuthService; flashSale: ShopeeFlashSaleService } | null> {
  const base = new ShopeeAuthService(app.prisma);
  const client = await resolveClient(app, base);
  if (!client) return null;
  const authService = new ShopeeAuthService(app.prisma, client);
  return { authService, flashSale: new ShopeeFlashSaleService(client, authService) };
}

export async function registerShopeeRoutes(app: FastifyInstance): Promise<void> {
  const auth = (req: Parameters<typeof authenticateRequest>[1], reply: Parameters<typeof authenticateRequest>[2]) =>
    authenticateRequest(app, req, reply);

  app.get('/api/shopee/auth/status', { preHandler: auth }, async () => {
    const base = new ShopeeAuthService(app.prisma);
    const client = await resolveClient(app, base);
    const svc = new ShopeeAuthService(app.prisma, client ?? undefined);
    return svc.getStatus();
  });

  app.get('/api/shopee/auth/url', { preHandler: auth }, async (_request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình. Vui lòng thêm SHOPEE_PARTNER_ID và SHOPEE_PARTNER_KEY vào file .env rồi restart server.' });

    const redirectUrl = app.config.shopeeRedirectUrl;
    if (!redirectUrl) return reply.code(503).send({ message: 'SHOPEE_REDIRECT_URL chưa được cấu hình trong .env.' });

    return { url: svcs.authService.getAuthUrl(redirectUrl) };
  });

  app.get('/api/shopee/auth/callback', async (request, reply) => {
    const query = request.query as Record<string, string>;
    const code = query.code;
    const shopId = Number(query.shop_id);

    if (!code || !shopId || !Number.isFinite(shopId)) {
      return reply.redirect(`${app.config.shopeeFrontendUrl}/shopee/connect?error=invalid_callback`);
    }

    const base = new ShopeeAuthService(app.prisma);
    const client = await resolveClient(app, base);
    if (!client) {
      return reply.redirect(`${app.config.shopeeFrontendUrl}/shopee/connect?error=not_configured`);
    }

    try {
      const svc = new ShopeeAuthService(app.prisma, client);
      await svc.handleCallback(code, shopId);
      return reply.redirect(`${app.config.shopeeFrontendUrl}/shopee/connect?connected=true`);
    } catch (error) {
      app.log.error({ err: error }, 'Shopee OAuth callback failed');
      return reply.redirect(`${app.config.shopeeFrontendUrl}/shopee/connect?error=callback_failed`);
    }
  });

  app.post('/api/shopee/config', { preHandler: auth }, async (request, reply) => {
    const body = request.body as { partnerId?: unknown; partnerKey?: unknown; isSandbox?: unknown };
    const partnerId = String(body?.partnerId ?? '').trim();
    const partnerKey = String(body?.partnerKey ?? '').trim();
    if (!partnerId || !partnerKey) {
      return reply.code(400).send({ message: 'partnerId và partnerKey không được để trống.' });
    }
    const svc = new ShopeeAuthService(app.prisma);
    await svc.savePartnerConfig(partnerId, partnerKey, Boolean(body?.isSandbox));
    return { success: true };
  });

  app.delete('/api/shopee/shops/:shopId', { preHandler: auth }, async (request, reply) => {
    const shopId = Number((request.params as { shopId?: string }).shopId);
    if (!Number.isInteger(shopId) || shopId <= 0) {
      return reply.code(400).send({ message: 'shopId không hợp lệ.' });
    }
    const svc = new ShopeeAuthService(app.prisma);
    await svc.disconnectShop(shopId);
    return { success: true };
  });

  app.get('/api/shopee/flash-sale/slots', { preHandler: auth }, async (request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình.' });
    const shopId = readOptionalShopId(request.query);
    try {
      return { slots: await svcs.flashSale.getTimeSlots(shopId) };
    } catch (error) {
      return handleShopeeError(reply, error);
    }
  });

  app.get('/api/shopee/flash-sale/slots/:timeslotId/items', { preHandler: auth }, async (request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình.' });
    const timeslotId = readTimeslotId(request.params, reply);
    if (!timeslotId) return;
    const query = request.query as Record<string, string>;
    const shopId = readOptionalShopId(query);
    try {
      return await svcs.flashSale.getSlotItems(timeslotId, shopId, Math.max(0, Number(query.pageNo ?? 0)), Math.min(100, Math.max(1, Number(query.pageSize ?? 20))));
    } catch (error) {
      return handleShopeeError(reply, error);
    }
  });

  app.post('/api/shopee/flash-sale/slots/:timeslotId/items', { preHandler: auth }, async (request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình.' });
    const timeslotId = readTimeslotId(request.params, reply);
    if (!timeslotId) return;
    const body = request.body as { items?: unknown[]; shopId?: number };
    if (!Array.isArray(body?.items) || body.items.length === 0) {
      return reply.code(400).send({ message: 'items phải là mảng không rỗng.' });
    }
    try {
      return await svcs.flashSale.addItems(timeslotId, body.items as Parameters<typeof svcs.flashSale.addItems>[1], body.shopId);
    } catch (error) {
      return handleShopeeError(reply, error);
    }
  });

  app.delete('/api/shopee/flash-sale/slots/:timeslotId/items', { preHandler: auth }, async (request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình.' });
    const timeslotId = readTimeslotId(request.params, reply);
    if (!timeslotId) return;
    const body = request.body as { item_ids?: unknown[]; shopId?: number };
    if (!Array.isArray(body?.item_ids) || body.item_ids.length === 0) {
      return reply.code(400).send({ message: 'item_ids phải là mảng không rỗng.' });
    }
    try {
      return await svcs.flashSale.deleteItems(timeslotId, body.item_ids as number[], body.shopId);
    } catch (error) {
      return handleShopeeError(reply, error);
    }
  });

  app.get('/api/shopee/products', { preHandler: auth }, async (request, reply) => {
    const svcs = await resolveServices(app);
    if (!svcs) return reply.code(503).send({ message: 'Shopee chưa được cấu hình.' });
    const query = request.query as Record<string, string>;
    const shopId = readOptionalShopId(query);
    try {
      return await svcs.flashSale.getShopItems(Math.max(0, Number(query.offset ?? 0)), Math.min(100, Math.max(1, Number(query.pageSize ?? 50))), shopId);
    } catch (error) {
      return handleShopeeError(reply, error);
    }
  });
}

function readOptionalShopId(query: unknown): number | undefined {
  const v = Number((query as Record<string, string>)?.shopId);
  return Number.isInteger(v) && v > 0 ? v : undefined;
}

function readTimeslotId(params: unknown, reply: FastifyReply): number | null {
  const id = Number((params as { timeslotId?: string }).timeslotId);
  if (!Number.isInteger(id) || id <= 0) {
    reply.code(400).send({ message: 'timeslot_id không hợp lệ.' });
    return null;
  }
  return id;
}

function handleShopeeError(reply: FastifyReply, error: unknown) {
  if (error instanceof ShopeeRequestError) {
    return reply.code(422).send({ message: error.message, code: error.code });
  }
  if (error instanceof Error) {
    return reply.code(503).send({ message: error.message });
  }
  throw error;
}
