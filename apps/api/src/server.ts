import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type AppConfig } from './config/env.js';
import { createPrisma, type PrismaDb } from './database/prisma.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerInventoryRoutes } from './modules/inventory/inventory.routes.js';
import { registerFlashSaleRoutes } from './modules/flash-sales/flash-sales.routes.js';
import { startFlashSaleScheduler } from './modules/flash-sales/flash-sales.scheduler.js';
import type { AccessTokenPayload, AuthUser } from './modules/auth/auth.types.js';
import { registerOrderRoutes } from './modules/orders/orders.routes.js';
import { registerOverviewRoutes } from './modules/overview/overview.routes.js';
import { registerProductRoutes } from './modules/products/products.routes.js';
import { registerReturnRoutes } from './modules/returns/returns.routes.js';
import { startReturnSheetScheduler } from './modules/returns/returns.scheduler.js';
import { registerBannerRoutes } from './modules/banners/banners.routes.js';
import { registerCustomerRoutes } from './modules/customers/customers.routes.js';
import { registerSettingRoutes } from './modules/settings/settings.routes.js';
import { registerVoucherRoutes } from './modules/vouchers/vouchers.routes.js';
import { registerCheckoutRoutes } from './modules/storefront/checkout.routes.js';
import { registerStorefrontRoutes } from './modules/storefront/storefront.routes.js';
import { registerUploadRoutes } from './modules/uploads/uploads.routes.js';

declare module 'fastify' {
  interface FastifyInstance {
    config: AppConfig;
    prisma: PrismaDb;
  }

  interface FastifyRequest {
    authUser?: AuthUser;
    authToken?: AccessTokenPayload;
  }
}

export async function buildServer(): Promise<FastifyInstance> {
  const config = loadConfig();
  const prisma = createPrisma();
  const app = Fastify({ logger: true });

  app.decorate('config', config);
  app.decorate('prisma', prisma);
  app.decorateRequest('authUser', undefined);
  app.decorateRequest('authToken', undefined);

  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((origin) => origin.trim()),
    // Mặc định @fastify/cors chỉ cho GET, HEAD, POST nên trình duyệt chặn các request sửa và xóa.
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'hastore-api',
    time: new Date().toISOString(),
  }));

  await registerAuthRoutes(app);
  await registerOverviewRoutes(app);
  await registerOrderRoutes(app);
  await registerProductRoutes(app);
  await registerInventoryRoutes(app);
  await registerFlashSaleRoutes(app);
  await registerReturnRoutes(app);
  await registerStorefrontRoutes(app);
  await registerCheckoutRoutes(app);
  await registerCustomerRoutes(app);
  await registerVoucherRoutes(app);
  await registerSettingRoutes(app);
  await registerBannerRoutes(app);
  await registerUploadRoutes(app);

  const flashSaleScheduler = startFlashSaleScheduler(app);
  const returnSheetScheduler = startReturnSheetScheduler(app);

  app.addHook('onClose', async () => {
    clearInterval(flashSaleScheduler);

    if (returnSheetScheduler) {
      clearInterval(returnSheetScheduler);
    }

    await prisma.$disconnect();
  });

  return app;
}
