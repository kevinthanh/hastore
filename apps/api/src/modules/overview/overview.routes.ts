import type { FastifyInstance } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { OverviewService } from './overview.service.js';

export async function registerOverviewRoutes(app: FastifyInstance): Promise<void> {
  const service = new OverviewService(app.prisma);

  app.get('/api/overview', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async () => {
    return service.getOverview();
  });
}
