import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type AppConfig } from './config/env.js';
import { createPrisma, type PrismaDb } from './database/prisma.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerFlashSaleRoutes } from './modules/flash-sales/flash-sales.routes.js';
import { startFlashSaleScheduler } from './modules/flash-sales/flash-sales.scheduler.js';
import type { AccessTokenPayload, AuthUser } from './modules/auth/auth.types.js';
import { registerOrderRoutes } from './modules/orders/orders.routes.js';
import { registerOverviewRoutes } from './modules/overview/overview.routes.js';
import { registerProductRoutes } from './modules/products/products.routes.js';
import { registerShopeeRoutes } from './modules/shopee/shopee.routes.js';
import { registerWebhookRoutes } from './modules/webhooks/webhook.routes.js';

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
  await registerFlashSaleRoutes(app);
  await registerShopeeRoutes(app);
  await registerWebhookRoutes(app);

  const flashSaleScheduler = startFlashSaleScheduler(app);

  app.addHook('onClose', async () => {
    clearInterval(flashSaleScheduler);
    await prisma.$disconnect();
  });

  return app;
}
