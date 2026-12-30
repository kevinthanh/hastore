import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { readShippingFee, saveShippingFee } from './shipping-fee.js';

const MAX_FEE = 10_000_000;

export async function registerSettingRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = (request: FastifyRequest, reply: FastifyReply) => authenticateRequest(app, request, reply);

  app.get('/api/settings/shipping', { preHandler }, async () => ({
    fee: await readShippingFee(app.prisma, app.config.shippingFee),
  }));

  app.put('/api/settings/shipping', { preHandler }, async (request, reply) => {
    const fee = (request.body as { fee?: unknown } | null)?.fee;

    if (fee !== null && !(Number.isInteger(fee) && (fee as number) >= 0 && (fee as number) <= MAX_FEE)) {
      return reply.code(400).send({ message: 'Phí giao hàng phải là số từ 0 đến 10.000.000đ.' });
    }

    await saveShippingFee(app.prisma, fee as number | null);
    return { fee };
  });
}
