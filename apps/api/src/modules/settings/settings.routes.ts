import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { readShippingSettings, saveShippingSettings } from './shipping-fee.js';

const MAX_FEE = 10_000_000;
const MAX_FREE_FROM = 1_000_000_000;

export async function registerSettingRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = (request: FastifyRequest, reply: FastifyReply) => authenticateRequest(app, request, reply);

  app.get('/api/settings/shipping', { preHandler }, () => readShippingSettings(app.prisma, app.config.shippingFee));

  app.put('/api/settings/shipping', { preHandler }, async (request, reply) => {
    const { fee, freeFrom } = (request.body ?? {}) as { fee?: unknown; freeFrom?: unknown };
    const isAmount = (value: unknown, min: number, max: number) =>
      value === null || (Number.isInteger(value) && (value as number) >= min && (value as number) <= max);

    if (!isAmount(fee, 0, MAX_FEE)) {
      return reply.code(400).send({ message: 'Phí giao hàng phải là số từ 0 đến 10.000.000đ.' });
    }

    if (!isAmount(freeFrom, 1, MAX_FREE_FROM)) {
      return reply.code(400).send({ message: 'Mức miễn phí giao hàng phải là số lớn hơn 0.' });
    }

    const settings = { fee: fee as number | null, freeFrom: freeFrom as number | null };
    await saveShippingSettings(app.prisma, settings);
    return settings;
  });
}
